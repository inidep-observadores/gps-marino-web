/**
 * Exportación de la vista a PNG (portado de Cubicador, `services/exportImage.js`): colores de cada fondo, dibujo de las
 * cotas sobre la imagen y nombre del archivo. Los fondos son fijos (no dependen del tema de la app): la imagen se pega
 * en informes o se imprime.
 */
import type { ScreenShape } from './dimensions'

export type ImageThemeId = 'claro' | 'oscuro'

export interface ImageTheme {
  background: string
  /** [líneas por el origen, resto de la cuadrícula] */
  grid: [string, string]
  axes: [string, string, string]
  solid: string
  wireframe: string
  edges: string
  dimensions: Record<ScreenShape['kind'], string>
  halo: string
}

export const IMAGE_THEMES: Record<ImageThemeId, ImageTheme> = {
  oscuro: {
    background: '#0b0f19',
    grid: ['#0284c7', '#1e293b'],
    axes: ['#ff4000', '#80ff00', '#0080ff'],
    solid: '#0284c7',
    wireframe: '#38bdf8',
    edges: '#7dd3fc',
    dimensions: { total: '#fbbf24', parcial: '#fde68a', manual: '#34d399' },
    halo: '#0b0f19',
  },
  // Para imprimir o pegar en un informe: trazos oscuros sobre blanco
  claro: {
    background: '#ffffff',
    grid: ['#64748b', '#d8dee9'],
    axes: ['#dc2626', '#15803d', '#1d4ed8'],
    solid: '#5eb0e5',
    wireframe: '#0369a1',
    edges: '#0c4a6e',
    dimensions: { total: '#92400e', parcial: '#b45309', manual: '#047857' },
    halo: '#ffffff',
  },
}

// Lado mayor máximo de la imagen: más grande no entra en la memoria de muchos teléfonos
const MAX_SIDE = 4096

/** Píxeles de imagen por píxel de pantalla: al menos el doble, para que imprima bien. */
export function exportScale(width: number, height: number, devicePixelRatio = 1): number {
  const wanted = Math.min(3, Math.max(2, devicePixelRatio))
  return Math.min(wanted, MAX_SIDE / Math.max(width, height))
}

/** Lo que se usa del contexto 2D (el paquete no depende del DOM). */
export interface PaintContext {
  strokeStyle: unknown
  fillStyle: unknown
  lineWidth: number
  globalAlpha: number
  textAlign: string
  textBaseline: string
  lineJoin: string
  font: string
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  closePath(): void
  stroke(): void
  fill(): void
  setLineDash(segments: number[]): void
  strokeText(text: string, x: number, y: number): void
  fillText(text: string, x: number, y: number): void
}

/** Dibuja las cotas (las mismas figuras del visor, en píxeles de pantalla) en un canvas 2D ya escalado. */
export function paintDimensions(ctx: PaintContext, shapes: ScreenShape[], theme: ImageTheme): void {
  const line = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(q.x, q.y)
    ctx.stroke()
  }

  for (const s of shapes) {
    const color = theme.dimensions[s.kind]
    ctx.strokeStyle = color
    ctx.fillStyle = color

    ctx.lineWidth = 1
    ctx.globalAlpha = 0.45
    ctx.setLineDash(s.kind === 'manual' ? [4, 3] : [])
    for (const [p, q] of s.ext) line(p, q)

    ctx.globalAlpha = 1
    ctx.setLineDash([])
    ctx.lineWidth = 1.3
    line(s.a, s.b)

    for (const arrow of s.arrows) {
      ctx.beginPath()
      arrow.split(' ').forEach((pair, i) => {
        const [x, y] = pair.split(',').map(Number) as [number, number]
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.closePath()
      ctx.fill()
    }
  }

  // Los textos van encima de todas las líneas, con un borde del color del fondo
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  ctx.strokeStyle = theme.halo
  for (const s of shapes) {
    ctx.font = `bold ${s.kind === 'parcial' ? 11 : 13}px ui-monospace, Consolas, monospace`
    ctx.fillStyle = theme.dimensions[s.kind]
    ctx.strokeText(s.label.text, s.label.x, s.label.y)
    ctx.fillText(s.label.text, s.label.x, s.label.y)
  }
}

/** Nombre del archivo: buque, pozo y fecha, sin caracteres que el sistema rechace. */
export function imageFileName(vessel?: string | null, hold?: string | null, date = new Date()): string {
  const clean = (text?: string | null) =>
    String(text || '')
      .replace(/[\/:*?"<>|\u0000-\u001f]/g, '')
      .trim()
      .replace(/\s+/g, '_')
  return [clean(vessel), clean(hold), date.toISOString().slice(0, 10)].filter(Boolean).join('_') + '.png'
}
