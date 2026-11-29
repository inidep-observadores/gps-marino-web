import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppDatabase } from '@/db/client'
import { listCopies } from '@/services/cubicadorBackup'
import { unsavedWrites } from '@/services/unsavedWrites'
import { useCubicadorStore } from '@/stores/cubicador'
import { createRepositories, useDatabaseStore } from '@/stores/database'
import { memoryStorage } from './helpers/memoryStorage'
import { createTestDb } from './helpers/testDb'

// La base del navegador (worker + OPFS) se reemplaza por la de memoria, con las mismas migraciones y repositorios
const opened = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('@/db/client', async (original) => ({
  ...(await original<typeof import('@/db/client')>()),
  openDatabase: async () => ({ db: opened.db as AppDatabase, info: { storage: 'memory' } }),
}))

let store: ReturnType<typeof useCubicadorStore>

beforeEach(async () => {
  globalThis.localStorage = memoryStorage()
  opened.db = (await createTestDb()).db
  setActivePinia(createPinia())
  store = useCubicadorStore()
  await store.init()
})
afterEach(async () => {
  await store.flush()
})

const saved = async () => createRepositories(opened.db as AppDatabase).cubicador.blocks(store.holdId!)
const newVessel = () => store.saveVessel(null, { name: ' Imaginario I ', captureFactor: 850 })
const settle = () => vi.waitFor(() => expect(store.csgPending).toBe(false))

describe('store del Cubicador', () => {
  it('un buque nuevo nace con un pozo y su caja base', async () => {
    expect(store.vessel).toBeNull()
    await newVessel()
    await settle()
    expect(store.vessel?.name).toBe('Imaginario I')
    expect(store.hold?.name).toBe('Pozo N° 1')
    expect(store.blocks).toMatchObject([{ nombre: 'Caja 1', tipo_figura: 'caja' }])
    expect(store.canUndo).toBe(false)
    expect(store.volume).toBeCloseTo(72, 3)
    expect(store.volumeIsReal).toBe(true)
    expect(store.captureTons).toBeCloseTo(61.2, 3)
    expect(await saved()).toHaveLength(1)
    expect(useDatabaseStore().status).toBe('ready')
  })

  it('resta el volumen de una pieza sustractiva y lo guarda en el pozo', async () => {
    await newVessel()
    store.addBlock('cilindro', 'SUBSTRACCION')
    store.setValue(store.blockId!, 'pos_x', 0)
    await store.flush()
    await vi.waitFor(() => expect(store.volume).toBeLessThan(71))
    await store.flush()
    const [hold] = await createRepositories(opened.db as AppDatabase).cubicador.holds(store.vesselId!)
    expect(hold!.volumeM3).toBeCloseTo(store.volume, 6)
  })

  it('agrupa una edición continua en un solo paso de deshacer', async () => {
    await newVessel()
    const id = store.blockId!
    store.setValue(id, 'largo', 7)
    store.setValue(id, 'largo', 8)
    expect(unsavedWrites.value).toBe(true)
    store.undo()
    expect(store.block?.largo).toBe(6)
    store.redo()
    expect(store.block?.largo).toBe(8)
    await store.flush()
    expect(unsavedWrites.value).toBe(false)
    expect(await saved()).toMatchObject([{ largo: 8 }])
  })

  it('una pieza fijada no se mueve ni se espeja, pero se puede renombrar', async () => {
    await newVessel()
    const id = store.blockId!
    store.toggleLock(id)
    store.setValue(id, 'pos_x', 3)
    store.mirrorBlock(id, 'x')
    store.setValue(id, 'largo', Number.NaN)
    store.rename(id, 'Cuerpo')
    expect(store.block).toMatchObject({ pos_x: 0, largo: 6, nombre: 'Cuerpo', fijada: true })
  })

  it('cambiar de pozo no pierde la edición pendiente', async () => {
    await newVessel()
    const first = store.holdId!
    await store.saveHold(null, { name: 'Pozo 2', notes: '' })
    await store.selectHold(first)
    store.setValue(store.blockId!, 'alto', 4)
    await store.selectHold(store.holds[1]!.id)
    expect(store.block?.alto).toBe(3)
    await store.selectHold(first)
    expect(store.block?.alto).toBe(4)
  })

  it('guarda las cotas del pozo', async () => {
    await newVessel()
    await store.addDimension([0, 0, 0], [3, 4, 0])
    await store.selectHold(store.holdId)
    expect(store.dimensions).toMatchObject([{ b: [3, 4, 0], axis: '' }])
    await store.removeDimension(store.dimensions[0]!.id)
    expect(store.dimensions).toEqual([])
  })

  it('al eliminar el pozo elegido pasa a otro, y sin buques queda vacío', async () => {
    await newVessel()
    const first = store.holdId!
    await store.saveHold(null, { name: 'Pozo 2', notes: '' })
    await store.removeHold(store.holdId!)
    expect(store.holdId).toBe(first)
    await store.removeVessel(store.vesselId!)
    expect([store.vesselId, store.holdId, store.blocks.length, store.volume]).toEqual([null, null, 0, 0])
    // Cada borrado dejó antes una copia
    expect(listCopies().map((c) => c.reason)).toEqual(['deleteVessel', 'deleteHold'])
  })
})
