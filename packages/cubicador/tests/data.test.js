import { test } from 'vitest'
import assert from 'node:assert/strict'
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { sqlJsCompat, openFromBytes } from '../src/cubi/sqliteCompat'
import { initTables, seedInitialData } from '../src/cubi/schema'
import { setSchemaVersion } from '../src/cubi/migrations'
import { prepararRespaldo, firmar } from '../src/cubi/backup'
import { countData, parseCubicadorJson, readCubiData, toCubicadorJson, vesselFingerprint, writeCubiData } from '../src/data'

const sqlite3 = await sqlite3InitModule()
const nueva = () => sqlJsCompat(sqlite3, new sqlite3.oo1.DB(':memory:'))
const abrir = (bytes) => sqlJsCompat(sqlite3, openFromBytes(sqlite3, bytes))

const pieza = {
  nombre: 'Cuña 2', tipo_figura: 'cuna_regular', operacion: 'SUBSTRACCION', fijada: true,
  largo: 5, ancho: 4, alto: 2, base_a: 0, base_b: 0, diametro_d: 0, diametro_d_menor: 0, desvio_largo: 0, desvio_ancho: 0,
  pos_x: 1.25, pos_y: 0, pos_z: -2, rot_x: 0, rot_y: Math.PI / 2, rot_z: 0,
}
const datos = {
  vessels: [{
    name: 'Imaginario I',
    captureFactor: 750,
    holds: [
      { name: 'Pozo 1', notes: 'popa', volumeM3: 52.8, blocks: [pieza], dimensions: [{ a: [0, 0, 0], b: [3, 4, 0], axis: 'x' }] },
      { name: 'Pozo 2', notes: '', volumeM3: 0, blocks: [], dimensions: [] },
    ],
  }],
}

const sinIds = (d) => JSON.parse(JSON.stringify(d))

function cubiDe(d) {
  const db = nueva()
  initTables(db)
  writeCubiData(db, d, () => 20)
  setSchemaVersion(db)
  firmar(db)
  const bytes = db.export()
  db.close()
  return bytes
}

test('datos: un .cubi escrito pasa la validación y se lee igual', async () => {
  const { bytes, migrated } = await prepararRespaldo(sqlite3, cubiDe(datos), { exigirFirma: true })
  assert.equal(migrated, false)
  const db = abrir(bytes)
  assert.deepEqual(sinIds(readCubiData(db)), datos)
  assert.equal(db.exec('SELECT volumen_individual FROM bloques')[0].values[0][0], 20)
  db.close()
})

test('datos: lee la base de ejemplo de la app original', () => {
  const db = nueva()
  initTables(db)
  seedInitialData(db)
  const d = readCubiData(db)
  db.close()
  assert.deepEqual(countData(d), { vessels: 1, holds: 1 })
  assert.equal(d.vessels[0].captureFactor, 850)
  assert.equal(d.vessels[0].holds[0].blocks[0].largo, 6)
})

test('datos: JSON de ida y vuelta, con ids', () => {
  const conIds = structuredClone(datos)
  conIds.vessels[0].id = '0190f000-0000-7000-8000-000000000001'
  assert.deepEqual(sinIds(parseCubicadorJson(toCubicadorJson(conIds))), conIds)
})

test('datos: descarta figuras desconocidas y cotas rotas, y rechaza lo que no es una copia', () => {
  const raro = structuredClone(datos)
  raro.vessels[0].holds[0].blocks.push({ ...pieza, tipo_figura: 'toString' })
  raro.vessels[0].holds[0].dimensions.push({ a: [0], b: [1, 1, 1] })
  const hold = parseCubicadorJson(toCubicadorJson(raro)).vessels[0].holds[0]
  assert.equal(hold.blocks.length, 1)
  assert.equal(hold.dimensions.length, 1)
  assert.throws(() => parseCubicadorJson('[]'))
  assert.throws(() => parseCubicadorJson('no'))
})

test('datos: la huella ignora ids y volumen, y cambia con una medida', () => {
  const [v] = datos.vessels
  const otro = structuredClone(v)
  otro.id = 'x'
  otro.holds[0].volumeM3 = 1
  assert.equal(vesselFingerprint(otro), vesselFingerprint(v))
  otro.holds[0].blocks[0].largo = 5.5
  assert.notEqual(vesselFingerprint(otro), vesselFingerprint(v))
})
