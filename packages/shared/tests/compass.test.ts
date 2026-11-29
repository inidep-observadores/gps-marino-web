import { describe, expect, it } from 'vitest'
import { compassFix, headingFromEuler, screenTilt, signedAngle, smoothAngle } from '../src/compass'

describe('rumbo desde el sensor de orientación', () => {
  it('acostado: alpha crece hacia la izquierda (antihorario)', () => {
    expect(headingFromEuler(0, 0, 0)).toBeCloseTo(0)
    expect(headingFromEuler(90, 0, 0)).toBeCloseTo(270)
    expect(headingFromEuler(270, 0, 0)).toBeCloseTo(90)
    expect(headingFromEuler(225, 0, 0)).toBeCloseTo(135)
  })

  it('no cambia al inclinarlo hacia uno mismo, hasta sostenerlo de frente', () => {
    for (const beta of [0, 20, 45, 70, 90]) expect(headingFromEuler(300, beta, 0)).toBeCloseTo(60)
  })

  it('acostado o casi, la inclinación lateral no lo desvía', () => {
    expect(headingFromEuler(300, 0, 20)).toBeCloseTo(60)
    expect(headingFromEuler(300, 0, -35)).toBeCloseTo(60)
    expect(Math.abs(headingFromEuler(225, 8, -6)! - 135)).toBeLessThan(1)
  })

  it('con la pantalla girada apunta hacia el nuevo borde superior', () => {
    expect(headingFromEuler(0, 0, 0, 90)).toBeCloseTo(90)
    expect(headingFromEuler(0, 0, 0, 270)).toBeCloseTo(270)
  })

  it('sin referencia utilizable devuelve null', () => {
    // Vertical y cabeza abajo
    expect(headingFromEuler(0, -90, 0)).toBeNull()
  })
})

describe('lectura de un evento', () => {
  it('usa el rumbo de iOS y descarta el sensor sin calibrar', () => {
    const base = { alpha: 10, beta: 0, gamma: 0 }
    expect(compassFix({ ...base, webkitCompassHeading: 135, webkitCompassAccuracy: 12 })).toEqual({ heading: 135, accuracyDeg: 12 })
    expect(compassFix({ ...base, webkitCompassHeading: 350, webkitCompassAccuracy: 5 }, 90)?.heading).toBeCloseTo(80)
    expect(compassFix({ ...base, webkitCompassHeading: 135, webkitCompassAccuracy: -1 })).toBeNull()
  })

  it('solo acepta ángulos absolutos y completos', () => {
    expect(compassFix({ alpha: 270, beta: 0, gamma: 0, absolute: true })?.heading).toBeCloseTo(90)
    expect(compassFix({ alpha: 270, beta: 0, gamma: 0, absolute: false })).toBeNull()
    expect(compassFix({ alpha: null, beta: null, gamma: null, absolute: true })).toBeNull()
  })
})

describe('inclinación y ángulos', () => {
  it('la inclinación sigue a los ejes de la pantalla', () => {
    expect(screenTilt(0, 0).total).toBeCloseTo(0)
    expect(screenTilt(10, 0)).toMatchObject({ x: 0, y: 10 })
    const rotated = screenTilt(0, 10, 90)
    expect(rotated.x).toBeCloseTo(0)
    expect(rotated.y).toBeCloseTo(-10)
  })

  it('diferencia con signo y filtro por el camino corto', () => {
    expect(signedAngle(350, 10)).toBe(20)
    expect(signedAngle(10, 350)).toBe(-20)
    expect(signedAngle(0, 180)).toBe(180)
    expect(smoothAngle(350, 10, 0.5)).toBe(0)
    expect(smoothAngle(10, 350, 0.25)).toBe(5)
  })
})
