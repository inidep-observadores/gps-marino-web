import { GEOMETRY_TYPES, type FigureType, type Operation } from '@gpsm/cubicador'
import { uuidv7 } from '@gpsm/shared'
import type { HoldBlock } from '@/repositories/cubicador'

/** Pieza nueva de la paleta, con las medidas por defecto de la figura. `count` = piezas que ya tiene el pozo. */
export function newBlock(figure: FigureType, operation: Operation, count: number, name: string): HoldBlock {
  const def = GEOMETRY_TYPES[figure]
  const defaults = Object.fromEntries(def.params.map((p) => [p.key, p.default]))
  return {
    id: uuidv7(),
    nombre: name,
    tipo_figura: figure,
    operacion: operation,
    fijada: false,
    largo: defaults.largo || 4,
    ancho: defaults.ancho || 3,
    alto: defaults.alto || 2.5,
    base_a: defaults.base_a || 4,
    base_b: defaults.base_b || 2,
    diametro_d: defaults.diametro_d || 1.5,
    diametro_d_menor: defaults.diametro_d_menor || 1,
    desvio_largo: 0,
    desvio_ancho: 0,
    // Escalonadas en planta; las geometrías apoyan su base en y = 0
    pos_x: (count * 1.5) % 6,
    pos_y: 0,
    pos_z: 0,
    rot_x: 0,
    rot_y: 0,
    rot_z: 0,
    ...def.rotacionInicial,
  }
}

/** Copia de una pieza, corrida 1 m en eslora y sin fijar. */
export function duplicate(block: HoldBlock, name: string): HoldBlock {
  return { ...block, id: uuidv7(), nombre: name, fijada: false, pos_x: block.pos_x + 1 }
}

/** Al leer un pozo: largo, ancho y alto nunca quedan en 0 (como en la app original). */
export function normalizeBlock(block: HoldBlock): HoldBlock {
  return { ...block, largo: block.largo || 1, ancho: block.ancho || 1, alto: block.alto || 1 }
}
