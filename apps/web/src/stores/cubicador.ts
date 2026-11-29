import {
  calculateAnalyticalTotal,
  mirrorBlock as mirrored,
  type Axis,
  type BlockDims,
  type BlockPlacement,
  type CsgIssue,
  type FigureType,
  type Operation,
  type Vec3,
} from '@gpsm/cubicador'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { i18n } from '@/i18n'
import { canRedo as historyCanRedo, canUndo as historyCanUndo, newHistory, pushSnapshot, stepHistory } from '@/logic/cubicadorHistory'
import { duplicate, newBlock, normalizeBlock } from '@/logic/cubicadorBlocks'
import type { Hold, HoldBlock, HoldDimension, HoldInput, Vessel, VesselInput } from '@/repositories/cubicador'
import { compositeKey, computeComposite, type CsgResult } from '@/services/csgClient'
import { cubicadorChanged, cubicadorImported, saveCopy } from '@/services/cubicadorBackup'
import { unsavedWrites } from '@/services/unsavedWrites'
import { useCubicadorPrefsStore } from './cubicadorPrefs'
import { useDatabaseStore } from './database'
import { useToastStore } from './toast'

/** Factor de captura inicial de un buque nuevo (kg/m³). */
export const DEFAULT_CAPTURE_FACTOR = 800

const SAVE_MS = 300
const VOLUME_MS = 150
/** Las ediciones continuas se agrupan en un solo paso de deshacer al quedar quietas este tiempo. */
const HISTORY_MS = 600

export type ViewMode = 'solido' | 'rayosX' | 'alambrico'
/** `edicion`: piezas sueltas; `solidoFinal`: el sólido combinado ("Vista previa"). */
export type ModelMode = 'edicion' | 'solidoFinal'
export type TransformMode = 'translate' | 'rotate' | 'stretch'

type NumericField = keyof BlockDims | keyof BlockPlacement

/**
 * Estado del Cubicador (portado de `editorStore` de la app original): buque y pozo elegidos, piezas, deshacer/rehacer,
 * guardado diferido y volumen del sólido. Las confirmaciones y formularios son de la interfaz.
 */
export const useCubicadorStore = defineStore('cubicador', () => {
  const database = useDatabaseStore()
  const toast = useToastStore()
  const { prefs } = useCubicadorPrefsStore()
  const repo = async () => (await database.ready()).cubicador
  const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params)

  const loaded = ref(false)
  const vessels = ref<Vessel[]>([])
  const vesselId = ref<string | null>(null)
  const holds = ref<Hold[]>([])
  const holdId = ref<string | null>(null)
  const blocks = ref<HoldBlock[]>([])
  const blockId = ref<string | null>(null)
  /** Piezas ocultas en el visor: solo visual, no se guarda ni cambia el volumen. */
  const hiddenIds = ref<string[]>([])
  const dimensions = ref<HoldDimension[]>([])
  const measureMode = ref(false)
  const measureAxis = ref<Axis | ''>('')

  const viewMode = ref<ViewMode>('solido')
  const modelMode = ref<ModelMode>('edicion')
  const transformMode = ref<TransformMode>('translate')
  const showGrid = ref(true)
  const snapToGrid = ref(true)
  const gridStep = ref(0.25)

  /** Volumen del sólido booleano; `null` = no hay un cálculo 3D confiable (ver `csgErrors`). */
  const meshVolume = ref<number | null>(null)
  const csgErrors = ref<CsgIssue[] | null>(null)
  const csgPending = ref(false)

  const history = ref(newHistory('[]'))
  /** Hay una edición continua todavía sin registrar en el historial. */
  const historyPending = ref(false)

  const vessel = computed(() => vessels.value.find((v) => v.id === vesselId.value) ?? null)
  const hold = computed(() => holds.value.find((h) => h.id === holdId.value) ?? null)
  const block = computed(() => blocks.value.find((b) => b.id === blockId.value) ?? null)
  const volumeIsReal = computed(() => meshVolume.value !== null)
  /** Volumen del sólido 3D (puede ser 0 de forma legítima); si no es confiable, el de las fórmulas. */
  const volume = computed(() => meshVolume.value ?? calculateAnalyticalTotal(blocks.value))
  const captureFactor = computed(() => vessel.value?.captureFactor || DEFAULT_CAPTURE_FACTOR)
  const captureKg = computed(() => volume.value * captureFactor.value)
  const captureTons = computed(() => captureKg.value / 1000)
  const canUndo = computed(() => historyCanUndo(history.value))
  const canRedo = computed(() => historyCanRedo(history.value))

  // --- Guardado ---

  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let volumeTimer: ReturnType<typeof setTimeout> | undefined
  let historyTimer: ReturnType<typeof setTimeout> | undefined
  let writes: Promise<void> = Promise.resolve()
  let writing = 0

  const updateUnsaved = () => {
    unsavedWrites.value = saveTimer !== undefined || writing > 0
  }

  /** Las escrituras van en fila, en el orden en que se pidieron. `derived`: se puede volver a calcular si se pierde. */
  function enqueue(task: () => Promise<unknown>, derived = false): Promise<void> {
    const weight = derived ? 0 : 1
    writing += weight
    updateUnsaved()
    writes = writes
      .then(task)
      .then(() => undefined)
      .catch((err: unknown) => {
        console.error('Cubicador: no se pudo guardar', err)
        toast.push(t('cubicador.saveFailed'), { tone: 'warning', timeoutMs: 8000 })
      })
      .finally(() => {
        writing -= weight
        updateUnsaved()
      })
    return writes
  }

  function save(): Promise<void> {
    clearTimeout(saveTimer)
    saveTimer = undefined
    const id = holdId.value
    if (!id) {
      updateUnsaved()
      return writes
    }
    // Todo cambio de piezas pasa por aquí: se recalcula el volumen (si la forma no cambió, sale de la caché)
    void updateVolume()
    // La foto se toma ya: la escritura es asíncrona y mientras tanto se puede cambiar de pozo
    const snapshot = blocks.value.map((b) => ({ ...b }))
    return enqueue(async () => (await repo()).saveBlocks(id, snapshot))
  }

  function saveSoon() {
    clearTimeout(volumeTimer)
    volumeTimer = setTimeout(() => void updateVolume(), VOLUME_MS)
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void save(), SAVE_MS)
    updateUnsaved()
  }

  /** Guarda ya lo pendiente (antes de cambiar de pozo, exportar o al ocultar la app). */
  function flush(): Promise<void> {
    return saveTimer === undefined ? writes : save()
  }

  if (typeof document !== 'undefined') {
    // En el teléfono, ocultarse suele ser el último aviso antes de que el sistema cierre la app
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush())
    window.addEventListener('pagehide', () => void flush())
  }

  // --- Volumen ---

  let volumeRequest = ''

  async function updateVolume() {
    clearTimeout(volumeTimer)
    const id = holdId.value
    const key = compositeKey(blocks.value)
    volumeRequest = key
    csgPending.value = true
    let result: Pick<CsgResult, 'volume' | 'errors' | 'superseded'>
    try {
      result = await computeComposite(blocks.value)
    } catch (err) {
      result = { volume: 0, errors: [{ code: 'failed', detail: err instanceof Error ? err.message : String(err) }] }
    }
    // Llegó un pedido más nuevo (otra edición u otro pozo): el resultado viejo se descarta
    if (result.superseded || volumeRequest !== key || holdId.value !== id) return
    csgPending.value = false
    csgErrors.value = result.errors
    // Con errores, nunca dejar el valor de un cálculo anterior (podría ser de otro pozo)
    meshVolume.value = result.errors ? null : result.volume

    const current = hold.value
    if (id && current) {
      const value = volume.value
      current.volumeM3 = value
      await enqueue(async () => (await repo()).setHoldVolume(id, value), true)
    }
  }

  // --- Historial ---

  const snapshot = () => JSON.stringify(blocks.value)

  function resetHistory() {
    clearTimeout(historyTimer)
    historyTimer = undefined
    historyPending.value = false
    history.value = newHistory(snapshot())
  }

  function pushHistory() {
    clearTimeout(historyTimer)
    historyTimer = undefined
    historyPending.value = false
    history.value = pushSnapshot(history.value, snapshot())
  }

  function pushHistorySoon() {
    clearTimeout(historyTimer)
    historyPending.value = true
    historyTimer = setTimeout(pushHistory, HISTORY_MS)
  }

  /** Si quedó una edición sin registrar, la registra ya. */
  function flushHistory() {
    if (historyPending.value) pushHistory()
  }

  function step(direction: -1 | 1) {
    flushHistory()
    const next = stepHistory(history.value, direction)
    if (!next) return
    history.value = next
    blocks.value = JSON.parse(next.entries[next.index]!) as HoldBlock[]
    ensureSelection()
    void save()
  }
  const undo = () => step(-1)
  const redo = () => step(1)

  // --- Carga y selección ---

  let loading: Promise<void> | null = null
  /** Cada cambio de buque o pozo invalida las lecturas anteriores que todavía no llegaron. */
  let selection = 0

  /** Carga los datos la primera vez que se abre el módulo. */
  function init(): Promise<void> {
    loading ??= reload().catch((err: unknown) => {
      loading = null
      throw err
    })
    return loading
  }

  async function reload() {
    await flush()
    hiddenIds.value = []
    vessels.value = await (await repo()).vessels()
    await selectVessel(vessels.value[0]?.id ?? null)
    loaded.value = true
  }

  async function selectVessel(id: string | null, preferredHold?: string) {
    await flush()
    const turn = ++selection
    const list = id ? await (await repo()).holds(id) : []
    if (turn !== selection) return
    vesselId.value = id
    holds.value = list
    await selectHold(preferredHold ?? list[0]?.id ?? null)
  }

  /** Carga las piezas de un pozo y lo deja elegido. Pozo y piezas se asignan juntos, después de leer. */
  async function selectHold(id: string | null) {
    await flush()
    const turn = ++selection
    const r = await repo()
    const [pieces, marks] = id ? await Promise.all([r.blocks(id), r.dimensions(id)]) : [[], []]
    if (turn !== selection) return
    holdId.value = id
    blocks.value = pieces.map(normalizeBlock)
    dimensions.value = marks
    ensureSelection()
    resetHistory()
    // El volumen del pozo anterior no vale para este
    meshVolume.value = null
    csgErrors.value = null
    void updateVolume()
  }

  function ensureSelection() {
    if (!blocks.value.some((b) => b.id === blockId.value)) blockId.value = blocks.value[0]?.id ?? null
  }

  // Se importaron o restauraron datos (también desde Ubicaciones): volver a leerlos
  watch(cubicadorImported, () => {
    if (loaded.value) void reload()
  })

  // --- Piezas ---

  const find = (id: string) => blocks.value.find((b) => b.id === id)

  const shortName = (figure: FigureType) => t(`cubicador.figureShort.${figure}`)

  function addBlock(figure: FigureType, operation: Operation = 'UNION') {
    if (!holdId.value) return
    const count = blocks.value.length
    const piece = newBlock(figure, operation, count, `${shortName(figure)} ${count + 1}`)
    blocks.value.push(piece)
    blockId.value = piece.id
    pushHistory()
    void save()
  }

  /** Cambia una medida, posición o giro. Los valores no numéricos y las piezas fijadas se ignoran. */
  function setValue(id: string, field: NumericField, value: number) {
    const b = find(id)
    if (!b || b.fijada || !Number.isFinite(value) || b[field] === value) return
    b[field] = value
    saveSoon()
    pushHistorySoon()
  }

  /** Cambia varios valores como un solo paso de deshacer (giros rápidos). */
  function setValues(id: string, values: Partial<Record<NumericField, number>>) {
    const b = find(id)
    if (!b || b.fijada) return
    const changed = (Object.entries(values) as [NumericField, number][]).filter(([field, v]) => Number.isFinite(v) && b[field] !== v)
    if (changed.length) commit(() => Object.assign(b, Object.fromEntries(changed)))
  }

  /** El nombre se puede cambiar aun con la pieza fijada. */
  function rename(id: string, name: string) {
    const b = find(id)
    if (!b || b.nombre === name) return
    b.nombre = name
    saveSoon()
    pushHistorySoon()
  }

  /** Cambio puntual: una edición anterior queda como paso aparte y este se registra y guarda enseguida. */
  function commit(change: () => void) {
    flushHistory()
    change()
    pushHistory()
    void save()
  }

  function removeBlock(id: string) {
    const index = blocks.value.findIndex((b) => b.id === id)
    if (index < 0) return
    commit(() => {
      blocks.value.splice(index, 1)
      if (blockId.value === id) blockId.value = blocks.value[0]?.id ?? null
    })
  }

  function duplicateBlock(id: string) {
    const b = find(id)
    if (!b) return
    commit(() => {
      const copy = duplicate(b, t('cubicador.copyName', { name: b.nombre }))
      blocks.value.push(copy)
      blockId.value = copy.id
    })
  }

  function setOperation(id: string, operation: Operation) {
    const b = find(id)
    if (b && b.operacion !== operation) commit(() => (b.operacion = operation))
  }

  function toggleLock(id: string) {
    const b = find(id)
    if (b) commit(() => (b.fijada = !b.fijada))
  }

  /** Espeja la pieza sobre un eje de la bodega, en su lugar. */
  function mirrorBlock(id: string, axis: Axis) {
    const b = find(id)
    if (b && !b.fijada) commit(() => Object.assign(b, mirrored({ ...b }, axis)))
  }

  // Arrastre de un tirador ("Estirar"): todo el arrastre es un solo paso de deshacer
  const beginStretch = () => flushHistory()

  function stretchBlock(id: string, values: Partial<Record<NumericField, number>>) {
    const b = find(id)
    if (!b || b.fijada) return
    let changed = false
    for (const [field, value] of Object.entries(values) as [NumericField, number][]) {
      if (Number.isFinite(value) && b[field] !== value) {
        b[field] = value
        changed = true
      }
    }
    if (changed) saveSoon()
  }

  function endStretch() {
    pushHistory()
    void save()
  }

  /** Quita todas las piezas y deja una caja base. Se puede deshacer. */
  function resetHold() {
    flushHistory()
    blocks.value = []
    blockId.value = null
    addBlock('caja')
  }

  // Visibilidad en el visor

  function toggleHidden(id: string) {
    hiddenIds.value = hiddenIds.value.includes(id) ? hiddenIds.value.filter((x) => x !== id) : [...hiddenIds.value, id]
  }
  const showAll = () => {
    const here = new Set(blocks.value.map((b) => b.id))
    hiddenIds.value = hiddenIds.value.filter((id) => !here.has(id))
  }
  const hideAll = () => {
    hiddenIds.value = [...new Set([...hiddenIds.value, ...blocks.value.map((b) => b.id)])]
  }

  // --- Cotas y Medir ---

  function setShowDimensions(visible: boolean) {
    prefs.showDimensions = visible
    if (!visible) measureMode.value = false
  }

  function toggleMeasureMode() {
    measureMode.value = !measureMode.value
    // Medir con las cotas ocultas no tendría sentido
    if (measureMode.value) prefs.showDimensions = true
  }

  async function addDimension(a: Vec3, b: Vec3, axis: Axis | '' = '') {
    const id = holdId.value
    if (!id) return
    await enqueue(async () => {
      const added = await (await repo()).addDimension(id, { a, b, axis })
      if (holdId.value === id) dimensions.value.push(added)
    })
  }

  function removeDimension(dimensionId: string) {
    const id = holdId.value
    if (!id) return writes
    dimensions.value = dimensions.value.filter((d) => d.id !== dimensionId)
    return enqueue(async () => (await repo()).removeDimension(id, dimensionId))
  }

  function clearDimensions() {
    const id = holdId.value
    if (!id) return writes
    dimensions.value = []
    return enqueue(async () => (await repo()).clearDimensions(id))
  }

  // --- Buques y pozos ---

  /** Crea o actualiza según `id`. Un buque nuevo nace con su primer pozo. */
  async function saveVessel(id: string | null, input: VesselInput) {
    await flush()
    const r = await repo()
    const data = { name: input.name.trim(), captureFactor: input.captureFactor }
    if (id) {
      await r.updateVessel(id, data)
      vessels.value = await r.vessels()
      return
    }
    const created = await r.createVessel(data)
    vessels.value = await r.vessels()
    cubicadorChanged.value++
    await selectVessel(created.id)
    await saveHold(null, { name: t('cubicador.defaultHoldName', { n: 1 }), notes: '' })
  }

  async function saveHold(id: string | null, input: HoldInput) {
    await flush()
    const r = await repo()
    const owner = vesselId.value
    if (!owner) return
    const data = { name: input.name.trim(), notes: input.notes.trim() }
    if (id) {
      await r.updateHold(id, data)
      holds.value = await r.holds(owner)
      return
    }
    const created = await r.createHold(owner, data)
    holds.value = await r.holds(owner)
    await selectHold(created.id)
    addBlock('caja')
    // El pozo nace con su caja base: que deshacer no lo deje vacío
    resetHistory()
    await writes
  }

  /** Antes de borrar se guarda una copia de todo; si no se puede, no se borra. */
  async function copyBeforeDelete(reason: 'deleteVessel' | 'deleteHold', name: string) {
    await flush()
    saveCopy(await (await repo()).exportData(), reason, name)
  }

  async function removeVessel(id: string) {
    await copyBeforeDelete('deleteVessel', vessels.value.find((v) => v.id === id)?.name ?? '')
    await (await repo()).removeVessel(id)
    cubicadorChanged.value++
    await reload()
  }

  async function removeHold(id: string) {
    await copyBeforeDelete('deleteHold', holds.value.find((h) => h.id === id)?.name ?? '')
    const r = await repo()
    await r.removeHold(id)
    if (vesselId.value) await selectVessel(vesselId.value)
  }

  const vesselContents = async (id: string) => (await repo()).vesselContents(id)
  const holdBlockCount = async (id: string) => (await repo()).blockCount(id)

  return {
    loaded, vessels, vesselId, holds, holdId, blocks, blockId, hiddenIds, dimensions, measureMode, measureAxis,
    viewMode, modelMode, transformMode, showGrid, snapToGrid, gridStep, meshVolume, csgErrors, csgPending, historyPending,
    vessel, hold, block, volume, volumeIsReal, captureFactor, captureKg, captureTons, canUndo, canRedo,
    init, reload, flush, selectVessel, selectHold,
    addBlock, setValue, setValues, rename, removeBlock, duplicateBlock, setOperation, toggleLock, mirrorBlock,
    beginStretch, stretchBlock, endStretch, resetHold, toggleHidden, showAll, hideAll, undo, redo,
    setShowDimensions, toggleMeasureMode, addDimension, removeDimension, clearDimensions,
    saveVessel, saveHold, removeVessel, removeHold, vesselContents, holdBlockCount,
  }
})
