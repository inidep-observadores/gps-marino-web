import type { GridSpec } from './wind'

/**
 * Isobaras (líneas de igual presión a nivel del mar) sobre la grilla del viento. La grilla es gruesa (~48 puntos): se
 * suaviza con una interpolación Catmull-Rom antes de trazar las líneas (marching squares). Sin dependencias del mapa.
 */

export interface IsobarLine {
  /** Presión de la línea, en hPa. */
  hpa: number
  /** Vértices [longitud, latitud]; en una línea cerrada el primero y el último coinciden. */
  coords: [number, number][]
}

export interface IsobarSet {
  /** Separación entre líneas, en hPa. */
  interval: number
  lines: IsobarLine[]
}

/** Puntos intermedios por cada tramo de la grilla al suavizar. */
const UPSAMPLE = 8

/**
 * Separación según cuánto varía la presión en la zona: lo usual en una carta sinóptica son 4 hPa, pero al acercar el
 * mapa la variación es chica y con esa separación no se vería ninguna línea.
 */
export function isobarInterval(rangeHpa: number): number {
  if (rangeHpa <= 1.5) return 0.5
  if (rangeHpa <= 10) return 1
  if (rangeHpa <= 24) return 2
  return 4
}

/** Catmull-Rom: pasa por `p1` (t = 0) y `p2` (t = 1). */
const spline = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))

/** Remuestrea la grilla (por filas, sur → norte) con `factor` puntos por tramo; los originales no cambian. */
function upsample(values: ArrayLike<number>, cols: number, rows: number, factor: number) {
  const w = (cols - 1) * factor + 1
  const h = (rows - 1) * factor + 1
  // Fuera de la grilla se continúa la pendiente del borde: así un gradiente parejo sigue parejo
  const along = (get: (i: number) => number, n: number, x: number) => {
    const i = Math.min(Math.floor(x), n - 2)
    const p1 = get(i)
    const p2 = get(i + 1)
    const p0 = i > 0 ? get(i - 1) : 2 * p1 - p2
    const p3 = i + 2 < n ? get(i + 2) : 2 * p2 - p1
    return spline(p0, p1, p2, p3, x - i)
  }
  const wide = new Float64Array(w * rows)
  for (let j = 0; j < rows; j++) for (let x = 0; x < w; x++) wide[j * w + x] = along((i) => values[j * cols + i]!, cols, x / factor)
  const out = new Float64Array(w * h)
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) out[y * w + x] = along((j) => wide[j * w + x]!, rows, y / factor)
  return { values: out, cols: w, rows: h }
}

/** Marching squares de un nivel: devuelve las líneas ya unidas, en coordenadas de la grilla. */
function contour(values: Float64Array, cols: number, rows: number, level: number): [number, number][][] {
  const points = new Map<number, [number, number]>()
  const links = new Map<number, number[]>()
  // Cada arista de la grilla tiene un número: así los tramos de celdas vecinas se encuentran sin comparar decimales
  const edge = (x: number, y: number, vertical: boolean) => {
    const id = (y * cols + x) * 2 + (vertical ? 1 : 0)
    if (!points.has(id)) {
      const a = values[y * cols + x]!
      const b = values[vertical ? (y + 1) * cols + x : y * cols + x + 1]!
      const t = (level - a) / (b - a)
      points.set(id, vertical ? [x, y + t] : [x + t, y])
    }
    return id
  }
  const join = (a: number, b: number) => {
    links.set(a, [...(links.get(a) ?? []), b])
    links.set(b, [...(links.get(b) ?? []), a])
  }
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < cols - 1; x++) {
      const sw = values[y * cols + x]! >= level
      const se = values[y * cols + x + 1]! >= level
      const ne = values[(y + 1) * cols + x + 1]! >= level
      const nw = values[(y + 1) * cols + x]! >= level
      const crossed: number[] = []
      if (sw !== se) crossed.push(edge(x, y, false)) // abajo
      if (se !== ne) crossed.push(edge(x + 1, y, true)) // derecha
      if (ne !== nw) crossed.push(edge(x, y + 1, false)) // arriba
      if (nw !== sw) crossed.push(edge(x, y, true)) // izquierda
      if (crossed.length === 2) join(crossed[0]!, crossed[1]!)
      else if (crossed.length === 4) {
        // Punto de silla: el promedio del centro decide qué esquinas quedan unidas
        const center = (values[y * cols + x]! + values[y * cols + x + 1]! + values[(y + 1) * cols + x + 1]! + values[(y + 1) * cols + x]!) / 4
        const [bottom, right, top, left] = crossed as [number, number, number, number]
        if (center >= level === sw) {
          join(bottom, right)
          join(top, left)
        } else {
          join(bottom, left)
          join(top, right)
        }
      }
    }
  }
  const used = new Set<number>()
  const walk = (start: number) => {
    const line = [points.get(start)!]
    used.add(start)
    let current = start
    for (;;) {
      const next = links.get(current)!.find((id) => !used.has(id))
      if (next === undefined) {
        // Línea cerrada: se repite el primer punto
        if (line.length > 2 && links.get(current)!.includes(start)) line.push(line[0]!)
        return line
      }
      used.add(next)
      line.push(points.get(next)!)
      current = next
    }
  }
  const lines: [number, number][][] = []
  // Primero las abiertas (empiezan en el borde); lo que queda son anillos
  for (const [id, next] of links) if (next.length === 1 && !used.has(id)) lines.push(walk(id))
  for (const id of links.keys()) if (!used.has(id)) lines.push(walk(id))
  return lines
}

/** Isobaras de una grilla de presiones (hPa), en el orden de `gridPoints`. */
export function buildIsobars(spec: GridSpec, pressure: ArrayLike<number>): IsobarSet {
  const fine = upsample(pressure, spec.cols, spec.rows, UPSAMPLE)
  let min = Infinity
  let max = -Infinity
  for (const v of fine.values) {
    if (v < min) min = v
    if (v > max) max = v
  }
  const interval = isobarInterval(max - min)
  const lines: IsobarLine[] = []
  for (let k = Math.ceil(min / interval); k * interval <= max; k++) {
    const hpa = k * interval
    for (const line of contour(fine.values, fine.cols, fine.rows, hpa)) {
      if (line.length < 2) continue
      lines.push({
        hpa,
        coords: line.map(([x, y]) => [
          spec.west + ((spec.east - spec.west) * x) / (fine.cols - 1),
          spec.south + ((spec.north - spec.south) * y) / (fine.rows - 1),
        ]),
      })
    }
  }
  return { interval, lines }
}
