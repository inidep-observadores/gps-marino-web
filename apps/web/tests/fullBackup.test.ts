import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { FullBackupError, parseFullBackup, parseMogJson } from '@gpsm/shared'
import { createBackupRepository } from '@/repositories/backup'
import { createCubicadorRepository } from '@/repositories/cubicador'
import { createLayerRepository } from '@/repositories/layers'
import { createRouteRepository, createSettingsRepository } from '@/repositories/settings'
import { createTrackRepository } from '@/repositories/tracks'
import { createWaypointRepository } from '@/repositories/waypoints'
import { DEVICE_KEYS, buildBackupFile, readAnyBackup, restoreFullBackup } from '@/services/fullBackup'
import { createTestDb } from './helpers/testDb'

const storage = (initial: Record<string, string> = {}) => {
  const map = new Map(Object.entries(initial))
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

async function device() {
  const { db } = await createTestDb()
  return {
    backup: createBackupRepository(db),
    cubicador: createCubicadorRepository(db),
    waypoints: createWaypointRepository(db),
    layers: createLayerRepository(db),
    settings: createSettingsRepository(db),
    route: createRouteRepository(db),
    tracks: createTrackRepository(db),
  }
}

const point = (t: number) => ({ t, lat: -38 - t / 1e6, lon: -57.5, speedKn: 8.4, courseDeg: null })
const wp = (description: string, over = {}) => ({
  description, recordedAt: 1_700_000_000_123, lat: -38.123456, lon: -57.654321, speedKn: 7.35, bearing: 123.4,
  icon: 'seaTurtle' as const, color: 'blue' as const, visible: true, ...over,
})

async function filled() {
  const a = await device()
  await a.waypoints.create(wp('Tortuga'))
  await a.layers.create({ name: 'Zona', format: 'geojson', visible: true, importedAt: 5, hiddenFeatures: ['x|1'], showDescriptions: true, content: '{"type":"FeatureCollection","features":[]}' })
  const track = await a.tracks.create('Marea 1', 1000, 3)
  await a.tracks.append(track.id, Array.from({ length: 400 }, (_, i) => point(1000 + i * 1000)))
  await a.tracks.finish(track.id, 400_000)
  await a.settings.set('map.settings', { mapType: 'vector' })
  await a.settings.set('layers.windHeat', true)
  await a.settings.set('backup.lastAt', 111)
  await a.settings.set('tools.seaBag', { v: 1, packed: ['id-card'] })
  await a.route.replace([{ name: 'Puerto', lat: -38, lon: -57, waypointId: null }])
  const vessel = await a.cubicador.createVessel({ name: 'Don Pedro', captureFactor: 850 })
  await a.cubicador.createHold(vessel.id, { name: 'Pozo 1', notes: 'proa' })
  return a
}

describe('copia completa', () => {
  it('pasa todo a un dispositivo vacío, igual que estaba', async () => {
    const a = await filled()
    const from = storage({ 'gpsm.prefs.v1': '{"locale":"en","theme":"night"}', 'gpsm.map.camera.v1': '{"zoom":9}', otra: 'no viaja' })
    const file = await buildBackupFile(a, from)
    expect(file.name).toMatch(/^KitABordo-\d{8}-\d{4}\.zip$/)

    const b = await device()
    await b.settings.set('backup.lastAt', 999)
    const to = storage()
    const read = await readAnyBackup(file)
    expect(read.kind).toBe('full')
    if (read.kind !== 'full') return
    const summary = await restoreFullBackup(b, read, 'replace', file.name, to)

    expect(summary).toEqual({ waypoints: 1, tracks: 1, layers: 1, vessels: 1, holds: 1 })
    const [original, restored] = await Promise.all([a.backup.exportData(), b.backup.exportData()])
    expect(restored).toEqual(original)
    expect(await b.cubicador.exportData()).toEqual(await a.cubicador.exportData())
    expect((await b.tracks.points((await b.tracks.list())[0]!.id)).length).toBe(400)
    // La fecha de la última copia es de cada dispositivo
    expect(await b.settings.get('backup.lastAt', null)).toBe(999)
    expect(await b.settings.get('tools.seaBag', null)).toEqual({ v: 1, packed: ['id-card'] })
    expect(to.map.get('gpsm.prefs.v1')).toBe('{"locale":"en","theme":"night"}')
    expect([...to.map.keys()].every((k) => DEVICE_KEYS.includes(k))).toBe(true)
  })

  it('incluye MogData.json para la app Flutter', async () => {
    const file = await buildBackupFile(await filled(), storage())
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
    expect(Object.keys(entries).sort()).toEqual(['Cubicador.json', 'MogData.json', 'gps-marino.json'])
    expect(parseMogJson(strFromU8(entries['MogData.json']!)).records[0]!.input.description).toBe('Tortuga')
  })

  it('reemplazar deja el dispositivo como la copia; restaurar dos veces no duplica', async () => {
    const a = await filled()
    const read = await readAnyBackup(await buildBackupFile(a, storage()))
    if (read.kind !== 'full') throw new Error('no es completa')
    const b = await device()
    await b.waypoints.create(wp('Sobra', { lat: -40 }))
    const t = await b.tracks.create('Sobra', 1)
    await b.tracks.append(t.id, [point(1)])
    await b.settings.set('waypoints.list', { order: 'name' })
    await restoreFullBackup(b, read, 'replace', 'x', storage())
    await restoreFullBackup(b, read, 'replace', 'x', storage())
    expect(await b.backup.exportData()).toEqual(await a.backup.exportData())
    expect((await b.cubicador.vessels()).length).toBe(1)
  })

  it('combinar agrega lo que falta y no toca los ajustes', async () => {
    const a = await filled()
    const read = await readAnyBackup(await buildBackupFile(a, storage({ 'gpsm.prefs.v1': '{}' })))
    if (read.kind !== 'full') throw new Error('no es completa')
    const b = await device()
    await b.waypoints.create(wp('Propia', { lat: -40 }))
    await b.layers.create({ name: 'zona', format: 'gpx', visible: true, importedAt: 1, hiddenFeatures: [], showDescriptions: false, content: '' })
    await b.settings.set('layers.windHeat', false)
    const to = storage()
    expect(await restoreFullBackup(b, read, 'merge', 'x', to)).toEqual({ waypoints: 1, tracks: 1, layers: 1, vessels: 1, holds: 1 })
    expect(await restoreFullBackup(b, read, 'merge', 'x', to)).toEqual({ waypoints: 0, tracks: 0, layers: 0, vessels: 0, holds: 0 })
    expect((await b.waypoints.list()).map((w) => w.description).sort()).toEqual(['Propia', 'Tortuga'])
    expect((await b.layers.list()).map((l) => l.name).sort()).toEqual(['Zona (2)', 'zona'])
    expect(await b.settings.get('layers.windHeat', null)).toBe(false)
    expect(to.map.size).toBe(0)
  })

  it('reconoce las copias anteriores y rechaza las que no entiende', async () => {
    const legacy = new File(['[{"fecha":"1700000000000000","latitud":-38,"longitud":-57}]'], 'MogData.json')
    expect((await readAnyBackup(legacy)).kind).toBe('legacy')
    expect(() => parseFullBackup('{"format":"gps-marino.backup","version":99}')).toThrow(FullBackupError)
    expect(() => parseFullBackup('{"format":"gps-marino.backup","version":1}')).toThrow('invalid')
  })
})
