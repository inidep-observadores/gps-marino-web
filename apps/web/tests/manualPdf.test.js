// El PDF del manual (portado de Cubicador): que esté al día con sus fuentes y que cada página haya quedado bien.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { analizarPdf } from '../scripts/manual-pdf/analyze.mjs'
import { REGLAS, capitulosDe } from '../scripts/manual-pdf/review.mjs'
import { FINGERPRINT, MANUAL, PDF, ROOT, sha256, sourcesFingerprint } from '../scripts/manual-pdf/sources.mjs'

const NOTICE = 'El PDF del manual quedó desactualizado: ejecuta "pnpm manual:pdf" y sube el PDF y su .json.'
const saved = () => JSON.parse(readFileSync(join(ROOT, FINGERPRINT), 'utf8'))

describe('PDF del manual al día', () => {
  it('existe y es el que generó el script', () => {
    expect(existsSync(join(ROOT, PDF)), NOTICE).toBe(true)
    expect(sha256(readFileSync(join(ROOT, PDF))), NOTICE).toBe(saved().pdf)
  })

  it('se generó con la versión actual', () => {
    expect(saved().version, NOTICE).toBe(sourcesFingerprint().version)
  })

  it('no cambió el texto, las imágenes ni el maquetado', () => {
    const now = sourcesFingerprint().files
    const before = saved().files
    const changed = [...new Set([...Object.keys(now), ...Object.keys(before)])].filter((path) => now[path] !== before[path])
    expect(changed, NOTICE).toEqual([])
  })

  it('entra en el caché sin conexión', () => {
    // `maximumFileSizeToCacheInBytes` de vite.config.ts
    expect(readFileSync(join(ROOT, PDF)).length).toBeLessThan(4 * 1024 * 1024)
  })
})

describe('maquetado del PDF', () => {
  const chapters = capitulosDe(readFileSync(join(ROOT, MANUAL), 'utf8').replace(/\r\n/g, '\n'))
  let analysis

  beforeAll(async () => {
    analysis = await analizarPdf(join(ROOT, PDF))
  }, 60_000)

  it('se reconocen los capítulos y las páginas', () => {
    expect(chapters.length).toBeGreaterThanOrEqual(22)
    expect(analysis.paginas.length).toBeGreaterThan(chapters.length)
  })

  it.each(Object.entries(REGLAS))('%s', (_, rule) => {
    expect(rule(analysis, chapters)).toEqual([])
  })
})
