/**
 * Alto (px) de la parte de la pantalla que tapa el teclado. En iPhone (y en Chrome para Android desde la 108) el
 * teclado no achica la página: achica el "visual viewport" y lo de abajo queda tapado. Las hojas suman este alto
 * como margen inferior desplazable para que los últimos campos se puedan subir por encima del teclado.
 *
 * - `layoutHeight`: alto de la ventana (`innerHeight`), que no cambia con el teclado.
 * - `viewportHeight`, `offsetTop`, `scale`: los de `window.visualViewport`.
 * Con zoom de pellizco el visual viewport también se achica: ahí no se estima nada. Diferencias chicas (barras de
 * Safari que se muestran u ocultan) tampoco cuentan.
 */
export const KEYBOARD_MIN_PX = 120

export function keyboardInset(layoutHeight: number, viewportHeight: number, offsetTop: number, scale: number): number {
  if (!(scale > 0) || Math.abs(scale - 1) > 0.05) return 0
  const hidden = Math.round(layoutHeight - viewportHeight - offsetTop)
  return hidden >= KEYBOARD_MIN_PX ? hidden : 0
}
