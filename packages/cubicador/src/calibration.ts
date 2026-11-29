/**
 * Tabla de calibración de un pozo: volumen y captura según el nivel de carga,
 * para consultar a bordo sin la app.
 */
import { volumeBelow, verticalRange, type LevelMesh } from './level'

/** Intervalos que se ofrecen, en centímetros. */
export const PASOS_CM = [5, 10, 25, 50]

/**
 * Filas desde vacío hasta lleno, cada `stepCm`. La última es siempre el pozo
 * lleno, aunque no caiga justo en un paso.
 *
 * @param mesh sólido del pozo ({ positions, index })
 * @param density factor de captura en kg/m³
 * @returns [{ height, missing, volume, tons, percent }] (m, m, m³, t, %)
 */
export interface CalibrationRow {
  height: number
  missing: number
  volume: number
  tons: number
  percent: number
}

export function calibrationRows(mesh: LevelMesh, stepCm: number, density: number): CalibrationRow[] {
  const { min, max } = verticalRange(mesh)
  const depth = max - min
  if (!(depth > 0) || !(stepCm > 0)) return []

  // En centímetros enteros, para no arrastrar errores al sumar pasos
  const heights: number[] = []
  for (let cm = 0; cm < depth * 100 - 0.05; cm += stepCm) heights.push(cm / 100)
  heights.push(depth)

  const full = volumeBelow(mesh, max)
  return heights.map(height => {
    const volume = volumeBelow(mesh, min + height)
    return {
      height,
      missing: depth - height,
      volume,
      tons: volume * density / 1000,
      percent: full > 0 ? volume / full * 100 : 0
    }
  })
}

/** Nombre sugerido al guardar como PDF (es el título de la página al imprimir). */
export function calibrationTitle(buque?: string | null, pozo?: string | null, date = new Date()): string {
  const clean = (text?: string | null) => String(text || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_')
  return ['Calibracion', clean(buque), clean(pozo), date.toISOString().slice(0, 10)].filter(Boolean).join('_')
}
