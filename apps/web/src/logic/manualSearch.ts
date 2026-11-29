/**
 * Búsqueda dentro del manual (portada de Cubicador): sin distinguir mayúsculas ni acentos, y por apartado (cada título
 * de capítulo o subtítulo). Módulo puro.
 */

// Palabras que no ayudan a encontrar nada si vienen con otras
const STOPWORDS = new Set(['a', 'al', 'como', 'con', 'de', 'del', 'el', 'en', 'es', 'la', 'las', 'lo', 'los', 'mi', 'no', 'o', 'para', 'por', 'que', 'se', 'si', 'un', 'una', 'y',
  // Del modo de preguntar: "cómo hago…", "dónde puedo…"
  'cual', 'cuando', 'donde', 'hace', 'hacer', 'hago', 'puede', 'puedo', 'quiero', 'sirve'])
const SNIPPET = 150

/** El mismo criterio que GitHub para las anclas: así funcionan los enlaces del índice. */
export function slug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
}

/** Minúsculas y sin acentos, carácter por carácter: mismo largo que el original, así las posiciones sirven para los dos. */
export function fold(text: string): string {
  let out = ''
  for (let i = 0; i < text.length; i++) out += text[i]!.normalize('NFD')[0]!.toLowerCase()[0]
  return out
}

// Sin plural simple y, en palabras largas, sin la terminación que cambia al conjugar: "descargo" encuentra "descargar"
const stem = (word: string) => {
  const singular = word.length > 3 ? word.replace(/s$/, '') : word
  return singular.length > 6 ? singular.replace(/(ar|o)$/, '') : singular
}

/** Palabras a buscar, ya plegadas y recortadas a su raíz simple. */
export function searchTerms(query: string): string[] {
  const words = fold(query).split(/[^\p{L}\p{N}.,]+/u).map((w) => w.replace(/^[.,]+|[.,]+$/g, '')).filter(Boolean)
  const useful = words.filter((w) => w.length > 1 && !STOPWORDS.has(w))
  return [...new Set((useful.length ? useful : words).map(stem))]
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }
const plainText = (html: string) =>
  html
    // El fin de un bloque separa palabras; las etiquetas en medio de una, no
    .replace(/<\/(p|li|tr|td|th|h\d|blockquote|ul|ol|table)>|<br\s*\/?>/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ENTITIES[e]!)
    .replace(/\s+/g, ' ')
    .trim()

export interface ManualSection {
  id: string
  title: string
  chapter: string
  text: string
}

export interface ManualResult extends ManualSection {
  snippet: string
  /** Ningún apartado tiene todas las palabras. */
  partial: boolean
}

/** Apartados del manual a partir de su HTML (sin el índice, que repite los títulos). */
export function manualSections(html: string): ManualSection[] {
  const sections: ManualSection[] = []
  let chapter = ''
  for (const part of html.split(/(?=<h[23] id=")/)) {
    const m = part.match(/^<h([23]) id="([^"]*)">([\s\S]*?)<\/h\1>/)
    if (!m) continue
    const title = plainText(m[3]!)
    if (m[1] === '2') chapter = title
    if (chapter === 'Índice') continue
    sections.push({ id: m[2]!, title, chapter, text: plainText(part.slice(m[0].length)) })
  }
  return sections
}

const count = (text: string, term: string) => text.split(term).length - 1

function snippet(text: string, folded: string, terms: string[]): string {
  const positions = terms.map((t) => folded.indexOf(t)).filter((i) => i >= 0)
  if (!positions.length) return text.length > SNIPPET ? text.slice(0, SNIPPET).trimEnd() + '…' : text
  const from = Math.max(0, Math.min(...positions) - 50)
  const start = from === 0 ? 0 : text.indexOf(' ', from) + 1
  const cut = text.slice(start, start + SNIPPET).trimEnd()
  return (start > 0 ? '…' : '') + cut + (start + SNIPPET < text.length ? '…' : '')
}

/**
 * Apartados que contienen todas las palabras, primero los que las tienen en el título y después los que más las repiten.
 * Si ninguno las tiene todas, los que tienen alguna, marcados como parciales.
 */
export function searchManual(sections: ManualSection[], query: string): ManualResult[] {
  const terms = searchTerms(query)
  if (!terms.length || terms.every((t) => t.length < 2)) return []
  const scored = sections.flatMap((section, order) => {
    const heading = fold(`${section.title} ${section.chapter}`)
    const text = fold(section.text)
    const found = terms.filter((t) => heading.includes(t) || text.includes(t)).length
    if (!found) return []
    const inTitle = terms.filter((t) => fold(section.title).includes(t)).length
    const times = terms.reduce((n, t) => n + count(text, t), 0)
    // Un capítulo alcanzado solo por su nombre ya figura con su propio título
    if (!inTitle && !times) return []
    const score = found * 1000 + inTitle * 100 + Math.min(times, 20)
    return [{ section, order, found, score, snippet: snippet(section.text, text, terms) }]
  })
  scored.sort((a, b) => b.score - a.score || a.order - b.order)
  const complete = scored.filter((r) => r.found === terms.length)
  const chosen = complete.length ? complete : scored.slice(0, 10)
  return chosen.map((r) => ({ ...r.section, snippet: r.snippet, partial: !complete.length }))
}

/** Parte un texto en tramos, marcando los que coinciden, para resaltarlos. */
export function highlightRuns(text: string, terms: string[]): { text: string; hit: boolean }[] {
  const folded = fold(text)
  const marked = new Array<boolean>(text.length).fill(false)
  for (const t of terms) {
    for (let i = folded.indexOf(t); i >= 0 && t; i = folded.indexOf(t, i + t.length)) marked.fill(true, i, i + t.length)
  }
  const runs: { text: string; hit: boolean }[] = []
  for (let i = 0; i < text.length; i++) {
    const last = runs.at(-1)
    if (last && last.hit === marked[i]) last.text += text[i]
    else runs.push({ text: text[i]!, hit: marked[i]! })
  }
  return runs
}
