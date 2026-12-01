import { buildWindHeat, WIND_HEAT_STOPS_KN, type Rgb, type WindField } from '@gpsm/shared'
import { tokenColor } from './mapStyles'

/** La grilla es gruesa: con 128 px de lado y el suavizado del mapa los colores se funden sin escalones. */
const SIZE = 128

/** Colores de la escala en el tema actual. */
const heatColors = (): Rgb[] =>
  WIND_HEAT_STOPS_KN.map((_, i) => {
    const [r = 0, g = 0, b = 0] = tokenColor(`--ds-heat-${i}`).match(/\d+/g)?.map(Number) ?? []
    return [r, g, b]
  })

/** Imagen del mapa de calor y sus esquinas, listas para una fuente `image` de MapLibre. */
export function windHeatImage(field: WindField) {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  canvas.getContext('2d')!.putImageData(new ImageData(buildWindHeat(field, SIZE, SIZE, heatColors()), SIZE, SIZE), 0, 0)
  const { west, east, south, north } = field.spec
  const coordinates: [[number, number], [number, number], [number, number], [number, number]] = [
    [west, north],
    [east, north],
    [east, south],
    [west, south],
  ]
  return { url: canvas.toDataURL(), coordinates }
}
