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
  return (marked.parse(source.replace(/\r\n/g, '\n')) as string).replace(/<img src="img\/([^"]+)"/g, (all, name: string) => {
    const url = image(name)
    return url ? `<img loading="lazy" src="${url}"` : all
  })
}
