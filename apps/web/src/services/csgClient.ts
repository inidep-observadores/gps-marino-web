import { computeCompositeData, type Block, type CompositeData } from '@gpsm/cubicador'

/**
 * Punto único de acceso al cálculo del sólido booleano (portado de Cubicador).
 *
 * - Corre en un Web Worker (con respaldo en el hilo principal si no hay soporte).
 * - Guarda los últimos resultados: el store (volumen) y el visor (malla de la "Vista previa") comparten el cálculo.
 * - Hace un cálculo a la vez y, si llegan varios pedidos mientras tanto, procesa solo el último: los intermedios se
 *   resuelven como `superseded`.
 *
 * El resultado son datos planos y compartidos (no modificarlos); el visor arma su geometría a partir de ellos.
 */
export interface CsgResult extends CompositeData {
  superseded?: boolean
}

export interface CsgWorker {
  postMessage(message: { id: number; blocks: Block[] }): void
  terminate(): void
  onmessage: ((event: { data: { id: number; data: CompositeData } }) => void) | null
  onerror: ((event: { message?: string; preventDefault?: () => void }) => void) | null
}

// Campos que cambian la forma del sólido (el nombre, por ejemplo, no)
const GEOMETRY_FIELDS = [
  'tipo_figura', 'operacion', 'largo', 'ancho', 'alto', 'base_a', 'base_b', 'diametro_d', 'diametro_d_menor',
  'pos_x', 'pos_y', 'pos_z', 'rot_x', 'rot_y', 'rot_z', 'desvio_largo', 'desvio_ancho',
] as const
const MAX_CACHE = 4

export function compositeKey(blocks: Block[]): string {
  return JSON.stringify(blocks.map((b) => GEOMETRY_FIELDS.map((f) => b[f])))
}

// Copia plana: el worker no puede recibir objetos reactivos de Vue
function plainBlock(b: Block): Block {
  const copy: Record<string, unknown> = { id: b.id, nombre: b.nombre }
  for (const field of GEOMETRY_FIELDS) copy[field] = b[field]
  return copy as unknown as Block
}

const failure = (err: unknown): CsgResult => ({
  volume: 0,
  errors: [{ code: 'failed', detail: err instanceof Error ? err.message : String(err) }],
  positions: null,
  normals: null,
  index: null,
})

interface Job {
  key: string
  blocks: Block[]
  resolve: (result: CsgResult) => void
}

export function createCsgClient(spawn: () => CsgWorker | null) {
  const cache = new Map<string, Promise<CsgResult>>()
  let worker: CsgWorker | null = null
  let unavailable = false
  let nextId = 1
  let inFlight: (Job & { id: number }) | null = null
  let queued: Job | null = null

  function computeSync(blocks: Block[]): CsgResult {
    try {
      return computeCompositeData(blocks)
    } catch (err) {
      return failure(err)
    }
  }

  function getWorker(): CsgWorker | null {
    if (worker || unavailable) return worker
    try {
      worker = spawn()
    } catch (err) {
      console.warn('No se pudo crear el worker de cálculo 3D:', err)
    }
    if (!worker) {
      unavailable = true
      return null
    }
    worker.onmessage = (event) => {
      const job = inFlight
      inFlight = null
      if (job && job.id === event.data.id) job.resolve(event.data.data)
      sendNext()
    }
    worker.onerror = (event) => {
      // El worker no pudo cargarse: seguir calculando en el hilo principal
      console.warn('Cálculo 3D en segundo plano no disponible; se usa el hilo principal.', event.message)
      event.preventDefault?.()
      worker?.terminate()
      worker = null
      unavailable = true
      const job = inFlight
      inFlight = null
      job?.resolve(computeSync(job.blocks))
      sendNext()
    }
    return worker
  }

  function sendNext() {
    if (inFlight || !queued) return
    const job = queued
    queued = null
    const w = getWorker()
    if (!w) {
      job.resolve(computeSync(job.blocks))
      sendNext()
      return
    }
    inFlight = { ...job, id: nextId++ }
    w.postMessage({ id: inFlight.id, blocks: job.blocks })
  }

  /** Pide el sólido de un conjunto de piezas. Devuelve la misma promesa para piezas idénticas. */
  return function compute(blocks: Block[]): Promise<CsgResult> {
    const key = compositeKey(blocks)
    const cached = cache.get(key)
    if (cached) return cached

    let resolve!: (result: CsgResult) => void
    const promise = new Promise<CsgResult>((r) => (resolve = r))

    // Un pedido que todavía esperaba turno queda obsoleto: se reemplaza por este
    if (queued) {
      cache.delete(queued.key)
      queued.resolve({ volume: 0, errors: null, positions: null, normals: null, index: null, superseded: true })
    }
    queued = { key, blocks: blocks.map(plainBlock), resolve }

    // Los resultados `superseded` no se guardan
    void promise.then((r) => {
      if (r.superseded && cache.get(key) === promise) cache.delete(key)
    })
    cache.set(key, promise)
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!)
    sendNext()
    return promise
  }
}

export type ComputeComposite = ReturnType<typeof createCsgClient>

export const computeComposite = createCsgClient(() =>
  typeof Worker === 'undefined'
    ? null
    : (new Worker(new URL('./csg.worker.ts', import.meta.url), { type: 'module' }) as unknown as CsgWorker),
)
