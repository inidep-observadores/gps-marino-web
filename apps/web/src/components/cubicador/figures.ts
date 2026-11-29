import type { FigureCategory, FigureType } from '@gpsm/cubicador'

/** Orden de las categorías en la paleta (como en la app original, que abre en "Básicos"). */
export const CATEGORIES: (FigureCategory | 'all')[] = ['basic', 'all', 'holds', 'ducts', 'special']

type Shape = { d: string; dashed?: boolean; faint?: boolean; fill?: boolean }
/** Con `key`, el texto sale de `cubicador.diagram.<key>`. */
type Label = { x: number; y: number; text?: string; key?: string }

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${2 * rx} 0 a ${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`

/** Esquemas con cotas de la ficha técnica (viewBox 160 × 100). */
export const DIAGRAMS: Record<FigureType, { shapes: Shape[]; labels: Label[] }> = {
  caja: {
    shapes: [{ d: 'M 20 60 L 90 60 L 90 25 L 20 25 Z' }, { d: 'M 90 60 L 135 45 L 135 15 L 90 25' }, { d: 'M 20 25 L 65 15 L 135 15' }],
    labels: [{ x: 50, y: 73, text: 'L' }, { x: 8, y: 45, text: 'H' }, { x: 115, y: 66, text: 'W' }],
  },
  cuna_irregular: {
    shapes: [
      { d: 'M 20 75 L 85 75 L 135 35 L 110 35 Z', fill: true },
      { d: 'M 135 35 L 135 15 L 110 15 L 110 35 Z' },
      { d: 'M 20 75 L 110 15 L 135 15 L 85 75 Z' },
    ],
    labels: [{ x: 22, y: 90, key: 'baseLow' }, { x: 82, y: 10, key: 'baseHigh' }, { x: 141, y: 28, text: 'H' }, { x: 112, y: 66, text: 'L' }],
  },
  cuna_regular: {
    shapes: [
      { d: 'M 15 82 L 100 44 L 142 16 L 57 54 Z' },
      { d: 'M 15 82 L 100 82 L 100 44 Z' },
      { d: 'M 100 82 L 142 54 L 142 16 L 100 44 Z' },
      { d: 'M 108 77 L 108 39 M 117 71 L 117 33 M 125 65 L 125 27 M 134 59 L 134 22', faint: true },
      { d: 'M 57 54 L 142 54', dashed: true },
    ],
    labels: [{ x: 55, y: 94, text: 'L' }, { x: 147, y: 38, text: 'H' }, { x: 125, y: 80, text: 'W' }],
  },
  trapezoide: {
    shapes: [{ d: 'M 35 65 L 75 65 L 90 25 L 20 25 Z' }, { d: 'M 75 65 L 120 50 L 135 15 L 90 25' }, { d: 'M 20 25 L 65 15 L 135 15' }],
    labels: [{ x: 45, y: 20, key: 'top' }, { x: 42, y: 77, key: 'bottom' }, { x: 8, y: 48, text: 'H' }, { x: 105, y: 68, text: 'L' }],
  },
  trapezoide_conico_1: {
    shapes: [{ d: 'M 30 70 L 80 70 L 105 20 L 15 20 Z' }, { d: 'M 80 70 L 125 55 L 145 15 L 105 20' }, { d: 'M 15 20 L 60 10 L 145 15' }],
    labels: [{ x: 55, y: 17, text: 'A' }, { x: 50, y: 83, text: 'B' }, { x: 132, y: 45, text: 'C, D' }],
  },
  trapezoide_conico_2: {
    shapes: [{ d: 'M 30 70 L 80 70 L 95 25 L 20 25 Z' }, { d: 'M 80 70 L 125 55 L 140 18 L 95 25' }, { d: 'M 20 25 L 65 15 L 140 18' }],
    labels: [{ x: 55, y: 21, text: 'A' }, { x: 50, y: 83, text: 'B' }, { x: 137, y: 42, text: 'C' }],
  },
  cilindro: {
    shapes: [{ d: ellipse(40, 50, 15, 30) }, { d: 'M 40 20 L 120 20' }, { d: 'M 40 80 L 120 80' }, { d: ellipse(120, 50, 15, 30) }],
    labels: [{ x: 75, y: 15, text: 'L' }, { x: 36, y: 54, text: 'R' }],
  },
  tronco_cono: {
    shapes: [{ d: ellipse(80, 25, 45, 12) }, { d: ellipse(80, 75, 25, 7) }, { d: 'M 35 25 L 55 75' }, { d: 'M 125 25 L 105 75' }],
    labels: [{ x: 60, y: 10, key: 'major' }, { x: 60, y: 95, key: 'minor' }, { x: 128, y: 55, text: 'H' }],
  },
  elipsoide: {
    shapes: [
      { d: ellipse(40, 50, 12, 22) },
      { d: 'M 40 28 L 120 28' },
      { d: 'M 40 72 L 120 72' },
      { d: 'M 120 28 A 12 22 0 0 1 120 72' },
      { d: 'M 120 28 A 12 22 0 0 0 120 72', dashed: true },
    ],
    labels: [{ x: 78, y: 22, text: 'L' }, { x: 20, y: 90, text: 'W × H' }],
  },
  piramidal: {
    shapes: [
      { d: 'M 20 74 L 105 74 L 105 18 Z' },
      { d: 'M 105 74 L 142 56 L 105 18 Z' },
      { d: 'M 112 71 L 112 29 M 119 67 L 119 40 M 126 64 L 126 48 M 133 60 L 133 54', faint: true },
      { d: 'M 20 74 L 142 56', dashed: true },
    ],
    labels: [{ x: 60, y: 87, text: 'L' }, { x: 94, y: 55, text: 'H' }, { x: 128, y: 77, text: 'W' }],
  },
}
