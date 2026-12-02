import { describe, expect, it } from 'vitest'
import { keyboardInset } from '../src/logic/keyboardInset'

describe('keyboardInset', () => {
  it('sin teclado no hay margen', () => {
    expect(keyboardInset(800, 800, 0, 1)).toBe(0)
  })

  it('mide lo que tapa el teclado, también con la vista desplazada', () => {
    expect(keyboardInset(800, 460, 0, 1)).toBe(340)
    // iOS sube el visual viewport para mostrar el campo: lo tapado es lo que queda debajo.
    expect(keyboardInset(800, 460, 100, 1)).toBe(240)
  })

  it('ignora las barras del navegador y el zoom de pellizco', () => {
    expect(keyboardInset(800, 750, 0, 1)).toBe(0)
    expect(keyboardInset(800, 400, 0, 2)).toBe(0)
    expect(keyboardInset(800, 400, 0, 0)).toBe(0)
  })
})
