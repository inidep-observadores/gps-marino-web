import { test } from 'vitest'
import assert from 'node:assert/strict'
import { computeCompositeData } from '../src/compute'
import { calibrationRows, calibrationTitle } from '../src/calibration'

const pieza = (props) => ({
  id: 1, nombre: 'p', tipo_figura: 'caja', operacion: 'UNION',
  largo: 0, ancho: 0, alto: 0, base_a: 0, base_b: 0, diametro_d: 0, diametro_d_menor: 0,
  pos_x: 0, pos_y: 0, pos_z: 0, rot_x: 0, rot_y: 0, rot_z: 0, ...props
})
const caja = (alto) => computeCompositeData([pieza({ largo: 6, ancho: 5, alto })])
const redondo = (n) => Math.round(n * 1000) / 1000

test('calibración: va de vacío a lleno en pasos exactos', () => {
  const filas = calibrationRows(caja(3), 50, 800)
  assert.deepEqual(filas.map(f => redondo(f.height)), [0, 0.5, 1, 1.5, 2, 2.5, 3])
  assert.deepEqual(filas.map(f => redondo(f.volume)), [0, 15, 30, 45, 60, 75, 90])
  assert.deepEqual(filas.map(f => redondo(f.missing)), [3, 2.5, 2, 1.5, 1, 0.5, 0])
  assert.equal(redondo(filas.at(-1).tons), 72)
  assert.equal(redondo(filas.at(-1).percent), 100)
})

test('calibración: si el alto no es múltiplo del paso, la última fila es el pozo lleno', () => {
  const filas = calibrationRows(caja(1.23), 50, 1000)
  assert.deepEqual(filas.map(f => redondo(f.height)), [0, 0.5, 1, 1.23])
  assert.equal(redondo(filas.at(-1).volume), 36.9)
})

test('calibración: los pasos chicos no acumulan errores', () => {
  const filas = calibrationRows(caja(3), 10, 800)
  assert.equal(filas.length, 31)
  assert.equal(redondo(filas[7].height), 0.7)
  assert.equal(redondo(filas.at(-2).height), 2.9)
})

test('calibración: sin sólido no hay filas', () => {
  assert.deepEqual(calibrationRows({ positions: new Float32Array(0), index: null }, 10, 800), [])
})

test('calibración: título para el archivo', () => {
  assert.equal(calibrationTitle('B/P Don José', 'Pozo 1 (Popa)', new Date('2026-11-28T12:00:00Z')),
    'Calibracion_BP_Don_José_Pozo_1_(Popa)_2026-11-28')
})
