import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { VIEW_CHAPTERS } from '@/components/manual/chapters'
import { manualHtml } from '@/logic/manualHtml'
import { fold, highlightRuns, manualSections, searchManual, searchTerms } from '@/logic/manualSearch'
import { VIEW_HASH } from '@/stores/ui'

const folder = fileURLToPath(new URL('../src/components/manual/', import.meta.url))
const source = readFileSync(`${folder}manual.es.md`, 'utf8')
const html = manualHtml(source)
const sections = manualSections(html)
const titles = (query: string) => searchManual(sections, query).map((r) => r.title)

describe('manual de uso', () => {
  it('cada pantalla tiene su capítulo', () => {
    const ids = new Set([...html.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]))
    expect(Object.values(VIEW_CHAPTERS).filter((id) => !ids.has(id))).toEqual([])
    expect(Object.keys(VIEW_CHAPTERS).sort()).toEqual(Object.keys(VIEW_HASH).sort())
  })

  it('no tiene enlaces rotos del índice ni anclas repetidas', () => {
    const ids = [...html.matchAll(/<h\d id="([^"]+)"/g)].map((m) => m[1]!)
    expect(new Set(ids).size).toBe(ids.length)
    const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => decodeURIComponent(m[1]!))
    expect(links.length).toBeGreaterThan(14)
    expect(links.filter((l) => !ids.includes(l))).toEqual([])
  })

  it('todas las imágenes que nombra existen, y no sobra ninguna', () => {
    const named = [...html.matchAll(/<img src="img\/([^"]+)"/g)].map((m) => m[1]!)
    expect(named.filter((n) => !existsSync(`${folder}img/${n}`))).toEqual([])
    expect(readdirSync(`${folder}img`).filter((n) => !named.includes(n))).toEqual([])
  })

  it('traduce cada imagen a su dirección', () => {
    expect(manualHtml('![a](img/x.svg)', (n) => `/assets/${n}`)).toContain('src="/assets/x.svg"')
  })
})

describe('buscador del manual', () => {
  it('ignora mayúsculas y acentos sin mover las posiciones', () => {
    expect(fold('Cámara ÑANDÚ ⚠ m³')).toBe('camara nandu ⚠ m³')
  })

  it('descarta palabras vacías y plurales simples', () => {
    expect(searchTerms('¿Cómo hago los respaldos?')).toEqual(['respald'])
    expect(searchTerms('mapas descargo exportar')).toEqual(['mapa', 'descarg', 'export'])
    expect(searchTerms('de la')).toEqual(['de', 'la'])
    expect(searchTerms('  ')).toEqual([])
  })

  it('separa en apartados, sin el índice ni etiquetas', () => {
    expect(sections.length).toBeGreaterThan(90)
    expect(sections.every((s) => s.title && s.chapter && s.id && !/<[a-z]/.test(s.text))).toBe(true)
    expect(sections.some((s) => s.chapter === 'Índice')).toBe(false)
  })

  it('encuentra temas puntuales y preguntas escritas como se hablan', () => {
    expect(titles('tabla de calibración')[0]).toBe('Tabla de calibración para imprimir')
    expect(titles('dónde puedo ver el nivel de carga')[0]).toBe('Nivel de carga: pozo lleno en parte')
    expect(titles('espejo')[0]).toBe('Espejo')
    expect(titles('cómo descargo el mapa').slice(0, 3)).toContain('Mapas sin conexión')
    expect(titles('grabar una derrota')[0]).toBe('Grabar una derrota')
    expect(titles('cubi')).toContain('Archivos .cubi: la app Cubicador')
  })

  it('avisa cuando la coincidencia es parcial y no inventa resultados', () => {
    const partial = searchManual(sections, 'espejo xilofón')
    expect(partial[0]!.title).toBe('Espejo')
    expect(partial.every((r) => r.partial)).toBe(true)
    expect([titles('xilofón'), titles(''), titles('a')]).toEqual([[], [], []])
  })

  it('trae un fragmento con la palabra y la resalta conservando el texto', () => {
    const [first] = searchManual(sections, 'pantoques')
    expect(fold(first!.snippet)).toContain('pantoque')
    const runs = highlightRuns('La Cámara del pozo', ['camara', 'pozo'])
    expect(runs.map((r) => r.text).join('')).toBe('La Cámara del pozo')
    expect(runs.filter((r) => r.hit).map((r) => r.text)).toEqual(['Cámara', 'pozo'])
  })
})
