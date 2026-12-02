import { keyboardInset } from '@/logic/keyboardInset'

/**
 * Publica en `--kb-inset` (en `<html>`) cuánto tapa el teclado en pantalla; lo usa `.sheet-body` (style.css).
 * Se llama una vez desde main.ts. Sin `visualViewport` (navegadores viejos) no hace nada.
 */
export function startKeyboardInset() {
  const vv = window.visualViewport
  if (!vv) return
  let last = -1
  const update = () => {
    const inset = keyboardInset(window.innerHeight, vv.height, vv.offsetTop, vv.scale)
    if (inset === last) return
    last = inset
    document.documentElement.style.setProperty('--kb-inset', `${inset}px`)
  }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  update()
}
