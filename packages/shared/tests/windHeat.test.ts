import { describe, expect, it } from 'vitest'
import { MS_TO_KN, WIND_HEAT_STOPS_KN, buildWindHeat, windHeatColor, type Rgb, type WindField } from '../src'

// Un tono de gris por escalón: 0, 20, 40...
const colors: Rgb[] = WIND_HEAT_STOPS_KN.map((_, i) => [i * 20, i * 20, i * 20])

describe('mapa de calor del viento', () => {
  it('da el color de cada escalón, mezcla entre ellos y se queda en los extremos', () => {
    expect(windHeatColor(0, colors)[0]).toBe(0)
    expect(windHeatColor(10, colors)[0]).toBe(40)
    expect(windHeatColor(7.5, colors)[0]).toBe(30)
    expect(windHeatColor(48, colors)[0]).toBe(160)
    expect(windHeatColor(90, colors)[0]).toBe(160)
    expect(windHeatColor(-1, colors)[0]).toBe(0)
  })

  it('pinta la fila 0 al norte y reparte las filas en Mercator', () => {
    // Viento hacia el este que crece de 0 (sur, 0°) a 48 nudos (norte, 80°)
    const max = 48 / MS_TO_KN
    const field: WindField = {
      spec: { west: 0, east: 10, south: 0, north: 80, cols: 2, rows: 2 },
      u: Float32Array.from([0, 0, max, max]),
      v: new Float32Array(4),
    }
    const px = buildWindHeat(field, 2, 100, colors)
    const at = (row: number) => px[row * 8]!
    expect(at(0)).toBeGreaterThan(at(99))
    expect(px[3]).toBe(255)
    // En la mitad de la imagen Mercator la latitud es mayor que 40° (el viento, más fuerte que a media grilla)
    expect(at(50)).toBeGreaterThan(windHeatColor(24, colors)[0] + 10)
  })
})
