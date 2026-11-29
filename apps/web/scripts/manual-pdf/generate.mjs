/**
 * Genera el PDF del manual de uso (src/components/manual/manual.es.pdf), portado de Cubicador.
 *
 * Uso: pnpm manual:pdf
 * Hay que correrlo después de cambiar el manual, sus imágenes o la versión, y subir el PDF y su huella.
 * Para probar un cambio de maquetado sin tocar el PDF publicado:
 *   node scripts/manual-pdf/generate.mjs salida.pdf
 *
 * Usa Chrome o Edge instalados (versión 131 o posterior, por el encabezado y el pie definidos en CSS) y Node 24 (importa
 * un módulo .ts de la app).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { Marked } from 'marked'
import puppeteer from 'puppeteer-core'
import { slug } from '../../src/logic/manualSearch.ts'
import { FINGERPRINT, ICON, MANUAL, PDF, ROOT, STYLES, sha256, sourcesFingerprint, version } from './sources.mjs'

const BROWSERS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)
const executablePath = BROWSERS.find((p) => existsSync(p))
if (!executablePath) throw new Error('No se encontró Chrome ni Edge. Indica la ruta en CHROME_PATH.')

const read = (path) => readFileSync(join(ROOT, path), 'utf8')

const TYPES = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }
const asDataUrl = (path) => `data:${TYPES[extname(path)]};base64,${readFileSync(join(ROOT, path)).toString('base64')}`

const marked = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      return `<h${depth} id="${slug(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`
    },
    // En un PDF solo sirven los enlaces internos y los de la web
    link({ href, tokens }) {
      const content = this.parser.parseInline(tokens)
      return /^(#|https?:)/.test(href) ? `<a href="${href}">${content}</a>` : content
    },
  },
})

// El título lo reemplaza la portada, y sobra decir dónde leer el manual
const source = read(MANUAL)
  .replace(/\r\n/g, '\n')
  .replace(/^# .*$/m, '')
  .replace(/^> \*\*Dónde leer este manual:\*\*.*$/m, '')

const folder = dirname(MANUAL)
const body = marked
  .parse(source)
  .replace(/(<img[^>]*?src=")(img\/[^"]+)"/g, (_, before, path) => `${before}${asDataUrl(`${folder}/${path}`)}"`)
  .replace(/<img([^>]*?) width="(\d+)"/g, '<img$1 width="$2" style="--ancho: $2px"')

const date = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date())

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Kit a Bordo - Manual de uso</title>
<style>:root { --version: "${version()}"; }
${read(STYLES)}</style>
</head>
<body>
<section class="portada">
  <img src="${asDataUrl(ICON)}" alt="">
  <p class="titulo">Kit a Bordo</p>
  <div class="linea"></div>
  <p class="subtitulo">Manual de uso</p>
  <p class="datos">Versión ${version()} · ${date}</p>
</section>
<main>
<div class="introduccion">${body.slice(0, body.indexOf('<h2'))}</div>
${body.slice(body.indexOf('<h2'))}
</main>
</body>
</html>`

const trial = process.argv[2]
const target = trial ? resolve(trial) : join(ROOT, PDF)

const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--lang=es'] })
try {
  const page = await browser.newPage()
  await page.setContent(html, { waitUntil: 'load' })

  const broken = await page.evaluate(async () => {
    const broken = []
    for (const img of document.querySelectorAll('img')) {
      await img.decode().catch(() => broken.push(img.alt))
      // Las capturas van como JPEG: en PNG o WebP, Chrome las guarda sin comprimir y el PDF pesa varias veces más
      if (!/^data:image\/(png|webp)/.test(img.src) || !img.naturalWidth) continue
      const scale = Math.min(1, 1400 / img.naturalWidth)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      img.src = canvas.toDataURL('image/jpeg', 0.85)
      await img.decode()
    }
    // Las tablas chicas no se parten entre dos páginas
    for (const table of document.querySelectorAll('table')) {
      if (table.rows.length <= 9) table.classList.add('corta')
    }
    return broken
  })
  if (broken.length) throw new Error('Imágenes que no se pudieron cargar: ' + broken.join(', '))

  await page.pdf({ path: target, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true })
} finally {
  await browser.close()
}

const pdf = readFileSync(target)
if (!trial) {
  writeFileSync(join(ROOT, FINGERPRINT), JSON.stringify({ pdf: sha256(pdf), ...sourcesFingerprint() }, null, 2) + '\n')
}

console.log(`Manual en ${trial ? target : PDF} (${(pdf.length / 1024 / 1024).toFixed(2)} MB)`)
