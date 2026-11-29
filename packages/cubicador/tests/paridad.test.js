// Mismos resultados que la app Cubicador original. `fixtures/paridad.cubi` y `fixtures/paridad.json` se generaron con el
// código de Cubicador (commit 7499572, three 0.174.0 y three-csg-ts 3.2.0): 78 pozos con todas las figuras, casos
// límite y 60 combinaciones al azar. No se regeneran con este paquete: si una cuenta deja de coincidir, el error está aquí.
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { openFromBytes, sqlJsCompat } from '../src/cubi/sqliteCompat'
import { prepararRespaldo } from '../src/cubi/backup'
import { readCubiData } from '../src/data'
import { computeCompositeData } from '../src/compute'
import { volumeBelow, verticalRange } from '../src/level'
import { calibrationRows } from '../src/calibration'
import { GEOMETRY_TYPES } from '../src/catalog'

const sqlite3 = await sqlite3InitModule()
const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url))
const expected = JSON.parse(fixture('paridad.json').toString())

const { bytes } = await prepararRespaldo(sqlite3, new Uint8Array(fixture('paridad.cubi')), { exigirFirma: true })
const data = readCubiData(sqlJsCompat(sqlite3, openFromBytes(sqlite3, bytes)))
const holds = data.vessels.flatMap((vessel) => vessel.holds.map((hold) => ({ vessel, hold })))

const close = (actual, wanted, label) =>
  assert.ok(Math.abs(actual - wanted) <= 1e-6, `${label}: ${actual} en lugar de ${wanted}`)

test('paridad: se leen los mismos buques, pozos y piezas', () => {
  assert.deepEqual(
    holds.map(({ vessel, hold }) => [vessel.name, hold.name, vessel.captureFactor, hold.blocks.length]),
    expected.map((e) => [e.vessel, e.hold, e.factor, e.pieces]),
  )
  assert.equal(new Set(holds.flatMap(({ hold }) => hold.blocks.map((b) => b.tipo_figura))).size, Object.keys(GEOMETRY_TYPES).length)
})

test('paridad: volumen, nivel de carga y tabla de calibración de cada pozo', () => {
  holds.forEach(({ vessel, hold }, i) => {
    const wanted = expected[i]
    const label = hold.name
    const result = computeCompositeData(hold.blocks.map((b, id) => ({ ...b, id })))
    close(result.volume, wanted.volume, `${label}, volumen`)
    close(hold.volumeM3, wanted.volume, `${label}, volumen guardado`)
    assert.equal(Boolean(result.errors), wanted.error, `${label}, aviso de cálculo`)
    if (!result.positions) return assert.deepEqual(wanted.levels, [], `${label}, sin sólido`)

    const { min, max } = verticalRange(result)
    ;[0.1, 0.25, 0.5, 0.75, 0.9, 1].forEach((f, k) =>
      close(volumeBelow(result, min + (max - min) * f), wanted.levels[k], `${label}, nivel ${f}`),
    )
    const rows = calibrationRows(result, 25, vessel.captureFactor)
    assert.equal(rows.length, wanted.calibration.length, `${label}, filas de la tabla`)
    rows.forEach((r, k) =>
      [r.height, r.volume, r.tons, r.percent].forEach((v, c) => close(v, wanted.calibration[k][c], `${label}, fila ${k}`)),
    )
  })
})
