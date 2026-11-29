/**
 * De qué está hecho el PDF del manual (portado de Cubicador). El generador guarda una huella de todo esto y las pruebas
 * la comparan: si algo cambió sin regenerar el PDF, fallan.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Raíz de `apps/web`. */
export const ROOT = fileURLToPath(new URL('../..', import.meta.url))
export const MANUAL = 'src/components/manual/manual.es.md'
export const IMAGES = 'src/components/manual/img'
export const PDF = 'src/components/manual/manual.es.pdf'
export const FINGERPRINT = 'src/components/manual/manual.es.pdf.json'
export const ICON = 'public/icon.svg'
export const STYLES = 'scripts/manual-pdf/styles.css'

const BINARY = /\.(webp|png|jpe?g|pdf)$/i

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')

export const version = () => JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version

/** Huella de cada archivo de origen, y la versión que figura en la portada. */
export function sourcesFingerprint() {
  const paths = [
    MANUAL,
    ICON,
    STYLES,
    'scripts/manual-pdf/generate.mjs',
    'src/logic/manualSearch.ts',
    ...readdirSync(join(ROOT, IMAGES)).sort().map((n) => `${IMAGES}/${n}`),
  ]
  const files = Object.fromEntries(
    paths.map((path) => {
      let data = readFileSync(join(ROOT, path))
      // Git puede cambiar los fines de línea según el equipo: no es un cambio
      if (!BINARY.test(path)) data = data.toString('utf8').replace(/\r\n/g, '\n')
      return [path, sha256(data)]
    }),
  )
  return { version: version(), files }
}
