/// <reference lib="webworker" />
import { computeCompositeData, type Block, type CompositeData } from '@gpsm/cubicador'

/** El cálculo booleano puede tardar cientos de milisegundos con muchas piezas: corre aquí para no congelar la interfaz. */
self.onmessage = (event: MessageEvent<{ id: number; blocks: Block[] }>) => {
  const { id, blocks } = event.data
  let data: CompositeData
  try {
    data = computeCompositeData(blocks)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    data = { volume: 0, errors: [{ code: 'failed', detail }], positions: null, normals: null, index: null }
  }
  const transfer = [data.positions, data.normals, data.index].flatMap((a) => (a ? [a.buffer as ArrayBuffer] : []))
  self.postMessage({ id, data }, { transfer })
}
