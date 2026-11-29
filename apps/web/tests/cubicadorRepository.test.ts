import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '@/db/client'
import { holds, vessels } from '@/db/schema'
import { createCubicadorRepository, type CubicadorRepository, type HoldBlock } from '@/repositories/cubicador'
import { createTestDb, fakeClock } from './helpers/testDb'

const block = (id: string, over: Partial<HoldBlock> = {}): HoldBlock => ({
  id,
  nombre: `Caja ${id}`,
  tipo_figura: 'caja',
  operacion: 'UNION',
  fijada: false,
  largo: 6,
  ancho: 5,
  alto: 3,
  base_a: 0,
  base_b: 0,
  diametro_d: 0,
  diametro_d_menor: 0,
  desvio_largo: 0,
  desvio_ancho: 0,
  pos_x: 1.25,
  pos_y: 0,
  pos_z: -2,
  rot_x: 0,
  rot_y: Math.PI / 2,
  rot_z: 0,
  ...over,
})

let db: AppDatabase
let clock: ReturnType<typeof fakeClock>
let repo: CubicadorRepository

beforeEach(async () => {
  ;({ db } = await createTestDb())
  clock = fakeClock()
  repo = createCubicadorRepository(db, clock)
})

async function holdWith(blocks: HoldBlock[]) {
  const vessel = await repo.createVessel({ name: 'Imaginario I', captureFactor: 850 })
  const hold = await repo.createHold(vessel.id, { name: 'Pozo 1', notes: 'popa' })
  await repo.saveBlocks(hold.id, blocks)
  return { vessel, hold }
}

const markClean = () => db.update(holds).set({ dirty: false })
const holdRow = async () => (await db.select().from(holds))[0]!

describe('CubicadorRepository', () => {
  it('lista buques y pozos en el orden en que se crearon y guarda sus cambios', async () => {
    const a = await repo.createVessel({ name: 'A', captureFactor: 800 })
    clock.advance(1000)
    await repo.createVessel({ name: 'B', captureFactor: 900 })
    await repo.updateVessel(a.id, { name: 'A2', captureFactor: 792 })
    expect(await repo.vessels()).toMatchObject([{ name: 'A2', captureFactor: 792 }, { name: 'B' }])

    const hold = await repo.createHold(a.id, { name: 'Pozo 1', notes: '' })
    clock.advance(1000)
    await repo.createHold(a.id, { name: 'Pozo 2', notes: '' })
    await repo.updateHold(hold.id, { name: 'Proa', notes: 'n' })
    await repo.setHoldVolume(hold.id, 90.5)
    expect(await repo.holds(a.id)).toMatchObject([{ name: 'Proa', notes: 'n', volumeM3: 90.5 }, { name: 'Pozo 2' }])
  })

  it('guarda las piezas en orden y las devuelve tal como estaban', async () => {
    const pieces = [
      block('b', { fijada: true }),
      block('a', { tipo_figura: 'piramidal', operacion: 'SUBSTRACCION', desvio_largo: -0.4 }),
    ]
    const { hold } = await holdWith(pieces)
    expect(await repo.blocks(hold.id)).toEqual(pieces)
  })

  it('reemplaza las piezas y marca el pozo como pendiente de sincronizar', async () => {
    const { hold } = await holdWith([block('1'), block('2')])
    await markClean()
    clock.advance(5000)
    await repo.saveBlocks(hold.id, [block('2', { largo: 8 })])
    expect(await repo.blocks(hold.id)).toMatchObject([{ id: '2', largo: 8 }])
    expect(await holdRow()).toMatchObject({ dirty: true, updatedAt: clock() })
    await repo.saveBlocks(hold.id, [])
    expect(await repo.blocks(hold.id)).toEqual([])
  })

  it('guarda muchas piezas (más de una tanda de inserción)', async () => {
    const { hold } = await holdWith(Array.from({ length: 250 }, (_, i) => block(`p${i}`)))
    expect(await repo.blockCount(hold.id)).toBe(250)
    expect((await repo.blocks(hold.id)).at(-1)?.id).toBe('p249')
  })

  it('si una pieza no se puede guardar, quedan las anteriores', async () => {
    const { hold } = await holdWith([block('1')])
    await expect(repo.saveBlocks(hold.id, [block('2'), block('2')])).rejects.toThrow()
    expect((await repo.blocks(hold.id)).map((b) => b.id)).toEqual(['1'])
  })

  it('el volumen es derivado: no marca el pozo', async () => {
    const { hold } = await holdWith([])
    await markClean()
    await repo.setHoldVolume(hold.id, 12)
    expect((await holdRow()).dirty).toBe(false)
  })

  it('agrega y borra cotas', async () => {
    const { hold } = await holdWith([])
    const first = await repo.addDimension(hold.id, { a: [0, 0, 0], b: [1, 2, 3], axis: '' })
    clock.advance(10)
    const second = await repo.addDimension(hold.id, { a: [0, 0, 0], b: [4, 0, 0], axis: 'x' })
    expect(await repo.dimensions(hold.id)).toEqual([first, second])
    await repo.removeDimension(hold.id, first.id)
    expect(await repo.dimensions(hold.id)).toEqual([second])
    await repo.clearDimensions(hold.id)
    expect(await repo.dimensions(hold.id)).toEqual([])
  })

  it('eliminar un buque o un pozo es una baja lógica', async () => {
    const { vessel, hold } = await holdWith([block('1'), block('2')])
    await repo.createHold(vessel.id, { name: 'Pozo 2', notes: '' })
    expect(await repo.vesselContents(vessel.id)).toEqual({ holds: 2, blocks: 2 })

    await repo.removeHold(hold.id)
    expect(await repo.vesselContents(vessel.id)).toEqual({ holds: 1, blocks: 0 })

    await repo.removeVessel(vessel.id)
    expect(await repo.vessels()).toEqual([])
    expect(await repo.holds(vessel.id)).toEqual([])
    expect(await db.select().from(vessels)).toHaveLength(1)
    expect((await db.select().from(holds)).every((h) => h.deletedAt !== null && h.dirty)).toBe(true)
  })
})
