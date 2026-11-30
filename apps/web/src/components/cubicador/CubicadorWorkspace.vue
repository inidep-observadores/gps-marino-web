<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Box, ChevronDown, ListTree, Redo2, Ruler, Shapes, SlidersHorizontal, Undo2 } from '@lucide/vue'
import { imageFileName, type Axis, type ImageThemeId, type LevelMesh } from '@gpsm/cubicador'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { formatNumber } from '@/i18n/numbers'
import { shareOrDownload } from '@/services/files'
import { useCubicadorStore } from '@/stores/cubicador'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'
import { useToastStore } from '@/stores/toast'
import { useUiStore } from '@/stores/ui'
import CalibrationSheet from './CalibrationSheet.vue'
import ExportImageSheet from './ExportImageSheet.vue'
import FigurePalette from './FigurePalette.vue'
import LevelPanel from './LevelPanel.vue'
import PieceEditor from './PieceEditor.vue'
import PieceList from './PieceList.vue'
import RecordsSheet, { type RecordTarget } from './RecordsSheet.vue'
import Viewer3D from './Viewer3D.vue'
import ViewerToolbar from './ViewerToolbar.vue'

/**
 * Pantalla del Cubicador. En el teléfono, los paneles (Figuras, Piezas, Editar, Nivel) se abren debajo del visor sin
 * taparlo; en tablet o apaisado, al costado; en computadora quedan fijos como en la app original.
 */
const { t } = useI18n()
const store = useCubicadorStore()
const { prefs } = useCubicadorPrefsStore()
const ui = useUiStore()
const toast = useToastStore()
const confirm = useConfirm()

const wide = useMediaQuery('(min-width: 64rem) and (min-height: 541px)')
const side = useMediaQuery('(min-width: 48rem), (orientation: landscape) and (max-height: 540px)')

const viewer = ref<InstanceType<typeof Viewer3D> | null>(null)
const toolbar = ref<InstanceType<typeof ViewerToolbar> | null>(null)
const mirrorOpen = ref(false)
const loadError = ref('')

type Panel = 'figures' | 'pieces' | 'edit' | 'level'
const panel = ref<Panel | null>(null)
const togglePanel = (id: Panel) => (panel.value = panel.value === id ? null : id)
const tabs = computed(() => [
  { id: 'figures' as const, label: t('cubicador.panels.figures'), icon: Shapes },
  { id: 'pieces' as const, label: t('cubicador.panels.pieces', { n: store.blocks.length }), icon: ListTree },
  { id: 'edit' as const, label: t('cubicador.panels.edit'), icon: SlidersHorizontal },
])
/** En computadora solo el nivel de carga cambia de contenido la columna derecha. */
const dock = computed(() => (wide.value ? null : panel.value))

// --- Buques y pozos ---

const recordsOpen = ref(false)
const recordsForm = ref<RecordTarget | 'copies' | null>(null)
function openRecords(form: RecordTarget | 'copies' | null = null) {
  recordsForm.value = form
  recordsOpen.value = true
}

// --- Nivel de carga, tabla e imagen ---

/** Altura del punto más alto de la carga sobre el fondo; `null` = lleno. */
const level = ref<number | null>(null)
/** Inclinación de la carga, en grados. Ni esta ni la altura se guardan. */
const tilt = ref(0)
const levelView = computed(() => (panel.value === 'level' ? { height: level.value, tilt: tilt.value } : null))
const solid = shallowRef<LevelMesh | null>(null)
const tableOpen = ref(false)
const imageOpen = ref(false)

watch(() => store.holdId, () => {
  level.value = null
  tilt.value = 0
  tableOpen.value = false
})
watch(() => store.modelMode, (mode) => {
  if (mode !== 'solidoFinal' && panel.value === 'level') panel.value = null
})
watch(() => store.measureMode, (on) => {
  if (on && panel.value === 'level') panel.value = null
})

function toggleLevel() {
  togglePanel('level')
  if (panel.value === 'level') store.measureMode = false
}

async function exportImage(theme: ImageThemeId) {
  imageOpen.value = false
  // Recién cambiado de modo, el sólido puede estar calculándose todavía
  const canvas = viewer.value?.snapshot(theme, { grid: prefs.imageGrid, axes: prefs.imageAxes })
  if (!canvas) return void toast.push(t('cubicador.image.noSolid'), { tone: 'warning' })
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return void toast.push(t('cubicador.image.failed'), { tone: 'warning' })
  const file = new File([blob], imageFileName(store.vessel?.name, store.hold?.name), { type: 'image/png' })
  await shareOrDownload(file, file.name)
}

// --- Encabezado ---

const modelModes = computed(() => [
  { value: 'edicion' as const, label: t('cubicador.mode.edit') },
  { value: 'solidoFinal' as const, label: t('cubicador.mode.preview') },
])
const viewModes = ['solido', 'rayosX', 'alambrico'] as const

const volumeText = computed(() => `${formatNumber(store.volume, 2)} m³`)
const tonsText = computed(() => `${formatNumber(store.captureTons, 2)} t`)
const csgMessage = computed(() =>
  (store.csgErrors ?? []).map((e) => t(`cubicador.csg.${e.code}`, { name: e.detail ?? '' })).join(' · '),
)

// --- Teclado (solo con la pestaña a la vista) ---

const isEditable = (el: EventTarget | null) =>
  el instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)

async function confirmDelete() {
  const block = store.block
  if (!block) return
  const ok = await confirm({
    title: t('cubicador.deleteBlock.title'),
    message: t('cubicador.deleteBlock.message', { name: block.nombre }),
    confirmLabel: t('cubicador.deleteBlock.confirm'),
    tone: 'danger',
  })
  if (ok) store.removeBlock(block.id)
}

function onKeyDown(e: KeyboardEvent) {
  // Con un diálogo o una hoja abiertos, o escribiendo en un campo, el teclado no es del visor
  if (ui.sheet || document.querySelector('dialog[open]') || isEditable(e.target) || !store.holdId) return
  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault()
      store.undo()
    } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
      e.preventDefault()
      store.redo()
    }
    return
  }
  if (e.altKey) return

  if (key === 'r' || key === 'e') toolbar.value?.setMode('rotate')
  else if (key === 'w' || key === 'g') toolbar.value?.setMode('translate')
  else if (key === 's') toolbar.value?.setMode('stretch')
  else if (key === 'd') store.toggleMeasureMode()
  else if (key === ' ') {
    e.preventDefault()
    store.transformMode = store.transformMode === 'translate' ? 'rotate' : 'translate'
  } else if (key === 'm') mirrorOpen.value = !mirrorOpen.value
  else if (mirrorOpen.value && ['x', 'y', 'z'].includes(key)) toolbar.value?.mirror(key as Axis)
  else if (key === 'escape') {
    if (store.measureMode) {
      if (!viewer.value?.cancelMeasurePoint()) store.measureMode = false
    } else if (panel.value === 'level') panel.value = null
    else if (mirrorOpen.value) mirrorOpen.value = false
    else store.transformMode = 'translate'
  } else if (key === 'delete') void confirmDelete()
}

const listen = () => window.addEventListener('keydown', onKeyDown)
const unlisten = () => window.removeEventListener('keydown', onKeyDown)
onMounted(() => {
  listen()
  store.init().catch((err: unknown) => (loadError.value = err instanceof Error ? err.message : String(err)))
})
onActivated(listen)
onDeactivated(() => {
  unlisten()
  // Las hojas son diálogos modales: no deben quedar abiertas al cambiar de pestaña
  recordsOpen.value = tableOpen.value = imageOpen.value = false
})
onBeforeUnmount(unlisten)
</script>

<template>
  <div class="flex size-full flex-col">
    <p v-if="loadError" class="m-auto max-w-sm p-6 text-center text-sm text-stop">{{ t('cubicador.loadError') }} {{ loadError }}</p>
    <div v-else-if="!store.loaded" class="skeleton size-full rounded-none"></div>

    <!-- Sin buque o sin pozo no hay dónde modelar -->
    <div v-else-if="!store.holdId" class="m-auto flex max-w-xs flex-col items-center gap-3 p-6 text-center">
      <Box class="size-10 text-ink-subtle" aria-hidden="true" />
      <p class="text-sm">{{ t(store.vesselId ? 'cubicador.empty.hold' : 'cubicador.empty.vessel') }}</p>
      <button type="button" class="btn-primary" @click="openRecords({ kind: store.vesselId ? 'hold' : 'vessel', id: null })">
        {{ t(store.vesselId ? 'cubicador.empty.createHold' : 'cubicador.empty.createVessel') }}
      </button>
      <!-- Quien viene de la app Cubicador, o restaura, empieza por acá -->
      <button type="button" class="btn-ghost" @click="openRecords('copies')">{{ t('cubicador.empty.import') }}</button>
    </div>

    <template v-else>
      <header class="flex flex-col gap-1.5 border-b border-line bg-surface px-2.5 py-1.5 md:flex-row md:flex-wrap md:items-center md:gap-x-4 short:flex-row short:flex-nowrap short:items-center short:gap-x-2 short:py-1">
        <div class="flex items-center gap-1 md:contents short:contents">
          <button type="button" class="input flex h-11 min-w-0 flex-1 items-center gap-2 text-left md:w-72 md:flex-none short:w-40" :title="t('cubicador.records.title')" @click="openRecords()">
            <span class="min-w-0 flex-1 truncate">
              <strong>{{ store.vessel?.name }}</strong> · {{ store.hold?.name }}
            </span>
            <ChevronDown class="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
          </button>
          <div class="flex shrink-0 md:order-last md:ml-auto short:order-last short:ml-auto">
            <button
              type="button"
              class="icon-btn"
              :aria-label="t('cubicador.tools.dimensions')"
              :title="t('cubicador.tools.dimensions')"
              :aria-pressed="prefs.showDimensions"
              :class="{ 'text-accent': prefs.showDimensions }"
              @click="store.setShowDimensions(!prefs.showDimensions)"
            >
              <Ruler class="size-5" />
            </button>
            <button type="button" class="icon-btn" :aria-label="t('cubicador.tools.undo')" :title="t('cubicador.tools.undo')" :disabled="!store.canUndo && !store.historyPending" @click="store.undo()">
              <Undo2 class="size-5" />
            </button>
            <button type="button" class="icon-btn" :aria-label="t('cubicador.tools.redo')" :title="t('cubicador.tools.redo')" :disabled="!store.canRedo" @click="store.redo()">
              <Redo2 class="size-5" />
            </button>
          </div>
        </div>

        <div class="flex min-w-0 flex-wrap items-center gap-x-3 font-mono" aria-live="polite">
          <strong class="text-xl" data-testid="cubicador-volume">{{ volumeText }}</strong>
          <button
            type="button"
            class="flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-ink-muted hover:bg-surface-2"
            :title="t('cubicador.form.factor')"
            @click="openRecords({ kind: 'vessel', id: store.vesselId })"
          >
            {{ tonsText }}<span class="text-[0.7rem] text-ink-subtle short:hidden">× {{ formatNumber(store.captureFactor / 1000, 2) }} t/m³</span>
          </button>
          <span v-if="store.csgPending" class="text-caption">{{ t('cubicador.calculating') }}</span>
          <span v-else-if="!store.volumeIsReal" class="text-sm text-caution" :title="csgMessage">⚠ {{ t('cubicador.approximate') }}</span>
        </div>

        <!-- En teléfonos bajos, con un panel abierto, esta fila le deja su lugar -->
        <div class="flex items-center gap-2" :class="{ hidden: dock === 'level' && !side, '[@media(max-height:640px)]:hidden': dock && dock !== 'level' && !side }">
          <SegmentedControl v-model="store.modelMode" :options="modelModes" :label="t('cubicador.mode.label')" class="min-w-0 flex-1 md:!w-64 md:flex-none short:!w-56" />
          <select v-model="store.viewMode" class="input h-11 w-auto shrink-0" :aria-label="t('cubicador.viewMode.label')">
            <option v-for="m in viewModes" :key="m" :value="m">{{ t(`cubicador.viewMode.${m}`) }}</option>
          </select>
        </div>
        <p v-if="csgMessage" class="w-full text-sm text-caution short:hidden">{{ csgMessage }}</p>
      </header>

      <div class="flex min-h-0 flex-1 flex-col short:flex-row">
        <div class="flex min-h-0 min-w-0 flex-1" :class="side ? 'flex-row' : 'flex-col'">
          <aside v-if="wide" class="w-64 shrink-0 overflow-y-auto border-r border-line bg-canvas 2xl:w-80" :aria-label="t('cubicador.panels.figures')">
            <FigurePalette />
          </aside>

          <div class="flex min-h-0 min-w-0 flex-1 flex-col">
            <div class="min-h-0 flex-1">
              <Viewer3D ref="viewer" :level="levelView" @solid="solid = $event" />
            </div>
            <ViewerToolbar
              v-show="side || !dock"
              ref="toolbar"
              v-model:mirror-open="mirrorOpen"
              :level-open="panel === 'level'"
              @view="viewer?.setView($event)"
              @level="toggleLevel"
              @image="imageOpen = true"
            />
          </div>

          <!-- Columna derecha de computadora -->
          <aside v-if="wide" class="flex w-80 shrink-0 flex-col border-l border-line bg-canvas">
            <div v-if="panel === 'level'" class="min-h-0 flex-1 overflow-y-auto">
              <LevelPanel v-model:level="level" v-model:tilt="tilt" :geometry="solid" @close="panel = null" @table="tableOpen = true" />
            </div>
            <template v-else>
              <div class="min-h-0 flex-1 overflow-y-auto"><PieceEditor @delete="confirmDelete" /></div>
              <div class="max-h-[40%] shrink-0 overflow-y-auto border-t border-line"><PieceList /></div>
            </template>
          </aside>

          <aside
            v-else-if="dock"
            class="shrink-0 overflow-y-auto overscroll-contain border-line bg-canvas"
            :class="side ? ['w-80 border-l', dock === 'level' ? 'short:w-[28rem]' : 'short:w-72'] : ['border-t [@media(max-height:640px)]:h-[65%]', dock === 'level' ? 'h-[65%]' : 'h-[55%]']"
            :aria-label="dock === 'level' ? t('cubicador.level.title') : tabs.find((x) => x.id === dock)?.label"
          >
            <FigurePalette v-if="dock === 'figures'" @added="panel = null" />
            <PieceList v-else-if="dock === 'pieces'" @picked="panel = 'edit'" />
            <PieceEditor v-else-if="dock === 'edit'" @delete="confirmDelete" />
            <LevelPanel v-else v-model:level="level" v-model:tilt="tilt" :geometry="solid" @close="panel = null" @table="tableOpen = true" />
          </aside>
        </div>

        <nav v-if="!wide" class="grid shrink-0 grid-cols-3 gap-1 border-t border-line bg-surface p-1 short:w-18 short:grid-cols-1 short:content-center short:border-t-0 short:border-l">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition active:scale-95 short:h-16 short:flex-col short:gap-1 short:text-[0.68rem]"
            :class="panel === tab.id ? 'bg-accent/15 text-accent' : 'text-ink-muted hover:bg-surface-2'"
            :aria-pressed="panel === tab.id"
            @click="togglePanel(tab.id)"
          >
            <component :is="tab.icon" class="size-4" aria-hidden="true" />{{ tab.label }}
          </button>
        </nav>
      </div>
    </template>

    <RecordsSheet v-model:open="recordsOpen" :form="recordsForm" />
    <CalibrationSheet v-model:open="tableOpen" :geometry="solid" />
    <ExportImageSheet v-model:open="imageOpen" @pick="exportImage" />
  </div>
</template>
