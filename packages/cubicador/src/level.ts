/**
 * Nivel de carga: volumen del sólido por debajo de un plano horizontal.
 *
 * Trabaja sobre la malla del pozo (triángulos en coordenadas del mundo, con las caras orientadas hacia afuera).
 */
import type { Vec3 } from './types'

export interface LevelMesh {
  positions: ArrayLike<number>
  index?: ArrayLike<number> | null
}

function forEachTriangle({ positions, index }: LevelMesh, callback: (t: [Vec3, Vec3, Vec3]) => void) {
  const count = index ? index.length : positions.length / 3
  const vertex = (i: number): Vec3 => {
    const k = (index ? index[i]! : i) * 3
    return [positions[k]!, positions[k + 1]!, positions[k + 2]!]
  }
  for (let i = 0; i + 2 < count; i += 3) callback([vertex(i), vertex(i + 1), vertex(i + 2)])
}

/** Altura mínima y máxima del pozo. */
export function verticalRange({ positions }: LevelMesh): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (let i = 1; i < positions.length; i += 3) {
    const y = positions[i]!
    if (y < min) min = y
    if (y > max) max = y
  }
  return min <= max ? { min, max } : { min: 0, max: 0 }
}

/** Punto donde la arista a-b cruza el plano y = h. */
function cross(a: Vec3, b: Vec3, h: number): Vec3 {
  const t = (h - a[1]) / (b[1] - a[1])
  return [a[0] + t * (b[0] - a[0]), h, a[2] + t * (b[2] - a[2])]
}

/** La parte del triángulo que queda por debajo de y = h (un polígono). */
function clipBelow(triangle: Vec3[], h: number): Vec3[] {
  const polygon: Vec3[] = []
  for (let i = 0; i < 3; i++) {
    const a = triangle[i]!
    const b = triangle[(i + 1) % 3]!
    if (a[1] <= h) polygon.push(a)
    if ((a[1] < h && b[1] > h) || (a[1] > h && b[1] < h)) polygon.push(cross(a, b, h))
  }
  return polygon
}

/**
 * Volumen del sólido por debajo de la altura h (coordenada Y del mundo).
 *
 * Teorema de la divergencia con el punto de referencia sobre el plano de corte: así la tapa que cierra el corte aporta
 * cero y no hace falta construirla.
 */
export function volumeBelow(mesh: LevelMesh, h: number): number {
  let sum = 0
  forEachTriangle(mesh, (triangle) => {
    const polygon = clipBelow(triangle, h)
    for (let i = 1; i + 1 < polygon.length; i++) {
      const [ax, ay, az] = polygon[0]!
      const [bx, by, bz] = polygon[i]!
      const [cx, cy, cz] = polygon[i + 1]!
      const y1 = ay - h
      const y2 = by - h
      const y3 = cy - h
      sum += ax * (y2 * cz - bz * y3) + y1 * (bz * cx - bx * cz) + az * (bx * y3 - y2 * cx)
    }
  })
  return Math.abs(sum) / 6
}

/** Contorno del corte a la altura h, como pares de puntos para dibujarlo. */
export function sectionAt(mesh: LevelMesh, h: number): Vec3[] {
  const points: Vec3[] = []
  forEachTriangle(mesh, (triangle) => {
    const hits: Vec3[] = []
    for (let i = 0; i < 3; i++) {
      const a = triangle[i]!
      const b = triangle[(i + 1) % 3]!
      if ((a[1] < h && b[1] >= h) || (a[1] >= h && b[1] < h)) hits.push(cross(a, b, h))
    }
    if (hits.length === 2) points.push(hits[0]!, hits[1]!)
  })
  return points
}

/** Inclinación máxima de la carga, en grados hacia cada lado. */
export const MAX_TILT = 30

export interface TiltPlane {
  slope: number
  x0: number
}

/**
 * Superficie de una carga inclinada a lo largo del buque (proa es +X): y = h + slope · (x − x0), donde h es su punto más
 * alto.
 *
 * - angle < 0: el punto más alto está en popa y la carga baja hacia proa.
 * - angle > 0: el punto más alto está en proa y la carga baja hacia popa.
 *
 * x0 es el extremo del pozo donde está ese punto: ahí pivota.
 */
export function tiltPlane({ positions }: LevelMesh, angle: number): TiltPlane {
  let x0 = angle > 0 ? -Infinity : Infinity
  for (let i = 0; i < positions.length; i += 3) {
    x0 = angle > 0 ? Math.max(x0, positions[i]!) : Math.min(x0, positions[i]!)
  }
  return { slope: Math.tan((angle * Math.PI) / 180), x0: Number.isFinite(x0) ? x0 : 0 }
}

/**
 * Deforma la malla para que la superficie inclinada quede horizontal. Es un corte (shear): no cambia los volúmenes, así
 * que el resto de las cuentas sirve igual para cargas inclinadas.
 */
export function shearLevel(mesh: LevelMesh, { slope, x0 }: TiltPlane): LevelMesh {
  if (!slope) return mesh
  const positions = Float64Array.from(mesh.positions)
  for (let i = 0; i < positions.length; i += 3) positions[i + 1]! -= slope * (positions[i]! - x0)
  return { positions, index: mesh.index }
}

/** Volumen de una carga cuyo punto más alto está en h, inclinada `angle` grados. */
export function cargoVolume(mesh: LevelMesh, h: number, angle = 0): number {
  return volumeBelow(shearLevel(mesh, tiltPlane(mesh, angle)), h)
}

/** Contorno de la superficie de la carga, para dibujarlo. */
export function cargoOutline(mesh: LevelMesh, h: number, angle = 0): Vec3[] {
  const plane = tiltPlane(mesh, angle)
  return sectionAt(shearLevel(mesh, plane), h).map(([x, y, z]) => [x, y + plane.slope * (x - plane.x0), z])
}

export type LevelReference = 'fondo' | 'arriba'

/**
 * Altura de la carga sobre el fondo, a partir de la medida tomada: 'fondo' (cuánto hay) o 'arriba' (cuánto falta para
 * llenar). La misma cuenta sirve para el camino inverso.
 */
export function convertLevel(value: number, reference: LevelReference, depth: number): number {
  const v = Math.min(Math.max(value, 0), depth)
  return reference === 'arriba' ? depth - v : v
}
