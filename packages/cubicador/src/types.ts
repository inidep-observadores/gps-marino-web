/** Figuras del catálogo. `elipsoide` conserva su nombre histórico (es un cilindro elíptico). */
export type FigureType =
  | 'caja' | 'cuna_irregular' | 'cuna_regular' | 'trapezoide' | 'trapezoide_conico_1'
  | 'trapezoide_conico_2' | 'cilindro' | 'tronco_cono' | 'elipsoide' | 'piramidal'

/** Medidas en metros. Los nombres son los de las tablas de Cubicador (`.cubi`). */
export interface BlockDims {
  largo: number
  ancho: number
  alto: number
  base_a: number
  base_b: number
  diametro_d: number
  diametro_d_menor: number
  /** Piramidal: corrimiento del vértice, paralelo a la base. */
  desvio_largo: number
  desvio_ancho: number
}

/** Posición (m; `pos_y` es el piso de la pieza) y giro (radianes) en la bodega. */
export interface BlockPlacement {
  pos_x: number
  pos_y: number
  pos_z: number
  rot_x: number
  rot_y: number
  rot_z: number
}

export type Operation = 'UNION' | 'SUBSTRACCION'

export interface Block extends Partial<BlockDims>, Partial<BlockPlacement> {
  id: string | number
  nombre?: string
  tipo_figura: FigureType
  operacion: Operation
}

export type Axis = 'x' | 'y' | 'z'
export type Vec3 = [number, number, number]

/** Sólido como datos planos (coordenadas del mundo). */
export interface MeshData {
  positions: Float32Array
  index: Uint32Array | null
}
