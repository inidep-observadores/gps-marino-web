import { MS_TO_KN } from './geo'
import { sampleField, type WindField } from './wind'

/**
 * Mapa de calor del viento: una imagen con un color por intensidad sobre la zona de la grilla (como en Windy). Las filas
 * se reparten en proyección Mercator, que es como el mapa estira la imagen entre sus cuatro esquinas.
 */

/** Nudos de cada color de la escala (hay un token `--ds-heat-<n>` por cada uno). */
export const WIND_HEAT_STOPS_KN = [0, 5, 10, 15, 21, 27, 33, 41, 48] as const

export type Rgb = readonly [number, number, number]

/** Color de una velocidad en nudos, mezclando los dos de la escala entre los que cae. */
export function windHeatColor(kn: number, colors: readonly Rgb[]): Rgb {
  const stops = WIND_HEAT_STOPS_KN
  let i = 0
  while (i < stops.length - 2 && kn > stops[i + 1]!) i++
  const t = Math.min(1, Math.max(0, (kn - stops[i]!) / (stops[i + 1]! - stops[i]!)))
  const a = colors[i]!
  const b = colors[i + 1]!
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
const latFromMercatorY = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90

/** Píxeles RGBA (fila 0 = norte) del campo, de `width` × `height`. */
export function buildWindHeat(field: WindField, width: number, height: number, colors: readonly Rgb[]): Uint8ClampedArray<ArrayBuffer> {
  const { west, east, south, north } = field.spec
  const top = mercatorY(north)
  const bottom = mercatorY(south)
  const out = new Uint8ClampedArray(width * height * 4)
  for (let row = 0; row < height; row++) {
    // Se muestrea en el centro de cada píxel, siempre dentro de la grilla
    const lat = latFromMercatorY(top + ((bottom - top) * (row + 0.5)) / height)
    for (let col = 0; col < width; col++) {
      const w = sampleField(field, west + ((east - west) * (col + 0.5)) / width, lat)
      if (!w) continue
      const [r, g, b] = windHeatColor(Math.hypot(w.u, w.v) * MS_TO_KN, colors)
      out.set([r, g, b, 255], (row * width + col) * 4)
    }
  }
  return out
}
