import { Marked } from 'marked'
import { slug } from './manualSearch'

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const marked = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      return `<h${depth} id="${escape(slug(text))}">${this.parser.parseInline(tokens)}</h${depth}>\n`
    },
  },
})

/**
 * HTML del manual. El texto es propio de la app (nunca de un usuario). `image` traduce cada `img/<archivo>` a su
 * dirección en el build.
 */
export function manualHtml(source: string, image: (name: string) => string | undefined = () => undefined): string {
  // La línea que dice dónde leer el manual sobra dentro de la app (y en el PDF)
  const text = source.replace(/\r\n/g, '\n').replace(/^> \*\*Dónde leer este manual:\*\*.*$/m, '')
  return (marked.parse(text) as string).replace(/<img src="img\/([^"]+)"/g, (all, name: string) => {
    const url = image(name)
    return url ? `<img loading="lazy" src="${url}"` : all
  })
}
