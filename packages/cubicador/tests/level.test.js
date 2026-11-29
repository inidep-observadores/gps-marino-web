import { test } from 'vitest'
import assert from 'node:assert/strict'
import { computeCompositeData } from '../src/compute'
import { volumeBelow, verticalRange, sectionAt, convertLevel } from '../src/level'

const pieza = (props) => ({
  id: 1, nombre: 'p', tipo_figura: 'caja', operacion: 'UNION',
  largo: 0, ancho: 0, alto: 0, base_a: 0, base_b: 0, diametro_d: 0, diametro_d_menor: 0,
  pos_x: 0, pos_y: 0, pos_z: 0, rot_x: 0, rot_y: 0, rot_z: 0, ...props
})
const casi = (real, esperado, tolerancia = 1e-3) =>
  assert.ok(Math.abs(real - esperado) < tolerancia, `${real} ≠ ${esperado}`)

const caja = computeCompositeData([pieza({ largo: 6, ancho: 5, alto: 3 })])

test('nivel: en una caja el volumen es proporcional a la altura', () => {
  assert.deepEqual(verticalRange(caja), { min: 0, max: 3 })
  casi(volumeBelow(caja, 0), 0)
  casi(volumeBelow(caja, 1), 30)
  casi(volumeBelow(caja, 2.5), 75)
  casi(volumeBelow(caja, 3), 90)
  casi(volumeBelow(caja, 10), 90)
})

test('nivel: no depende de dónde esté apoyado el pozo', () => {
  const corrida = computeCompositeData([pieza({ largo: 6, ancho: 5, alto: 3, pos_x: 7, pos_y: -4, pos_z: -3 })])
  casi(verticalRange(corrida).min, -4)
  casi(volumeBelow(corrida, -3), 30)
})

test('nivel: en un fondo inclinado no es una regla de tres', () => {
  // Trapezoide: 1 m de manga abajo y 5 m arriba, 2 m de alto, 8 m de largo
  const tolva = computeCompositeData([pieza({ tipo_figura: 'trapezoide', largo: 8, base_a: 5, base_b: 1, alto: 2 })])
  casi(volumeBelow(tolva, 2), 48)
  // A mitad de altura la manga es 3 m: 8 × (1 + 3) / 2 × 1
  casi(volumeBelow(tolva, 1), 16)
})

test('nivel: descuenta las piezas que restan, solo hasta la altura de la carga', () => {
  const conCajon = computeCompositeData([
    pieza({ largo: 6, ancho: 5, alto: 3 }),
    pieza({ id: 2, operacion: 'SUBSTRACCION', largo: 2, ancho: 2, alto: 1, pos_x: 0, pos_y: 0, pos_z: 0 })
  ])
  casi(volumeBelow(conCajon, 0.5), 15 - 2)
  casi(volumeBelow(conCajon, 2), 60 - 4)
  casi(volumeBelow(conCajon, 3), conCajon.volume)
})

test('nivel: lleno coincide con el volumen del pozo también con formas curvas', () => {
  const mixto = computeCompositeData([
    pieza({ largo: 6, ancho: 5, alto: 3 }),
    pieza({ id: 2, tipo_figura: 'cilindro', operacion: 'SUBSTRACCION', diametro_d: 0.4, alto: 3, pos_x: -1.5, pos_z: 1 })
  ])
  casi(volumeBelow(mixto, verticalRange(mixto).max), mixto.volume, 0.01)
  casi(volumeBelow(mixto, 1.5), mixto.volume / 2, 0.01)
})

test('nivel: el contorno del corte queda a la altura pedida', () => {
  const puntos = sectionAt(caja, 1.2)
  assert.ok(puntos.length >= 8 && puntos.length % 2 === 0)
  assert.ok(puntos.every(p => p[1] === 1.2))
})

test('nivel: medir desde el fondo o desde arriba', () => {
  assert.equal(convertLevel(1, 'fondo', 3), 1)
  assert.equal(convertLevel(1, 'arriba', 3), 2)
  assert.equal(convertLevel(convertLevel(0.7, 'arriba', 3), 'arriba', 3).toFixed(4), '0.7000')
  assert.equal(convertLevel(9, 'fondo', 3), 3)
  assert.equal(convertLevel(9, 'arriba', 3), 0)
  assert.equal(convertLevel(-1, 'fondo', 3), 0)
})
