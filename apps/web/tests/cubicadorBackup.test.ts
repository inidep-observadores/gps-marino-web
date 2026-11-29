import { countData, type CubicadorData, type PortableBlock } from '@gpsm/cubicador/data'
import { beforeEach, describe, expect, it } from 'vitest'
import { createCubicadorRepository, type CubicadorRepository } from '@/repositories/cubicador'
import { MAX_COPIES, copyData, importCubicador, listCopies, saveCopy } from '@/services/cubicadorBackup'
import { createTestDb, fakeClock } from './helpers/testDb'
import { memoryStorage } from './helpers/memoryStorage'

const block = (largo: number): PortableBlock => ({
  nombre: 'Caja 1', tipo_figura: 'caja', operacion: 'UNION', fijada: false,
  largo, ancho: 4, alto: 3, base_a: 0, base_b: 0, diametro_d: 0, diametro_d_menor: 0, desvio_largo: 0, desvio_ancho: 0,
  pos_x: 0, pos_y: 0, pos_z: 0, rot_x: 0, rot_y: 0, rot_z: 0,
})
/** Como sale de un `.cubi`: sin ids. */
const file = (name: string, largo = 6): CubicadorData => ({
  vessels: [{
    name,
    captureFactor: 800,
    holds: [
      { name: 'Pozo 1', notes: 'popa', volumeM3: 72, blocks: [block(largo)], dimensions: [{ a: [0, 0, 0], b: [1, 0, 0], axis: 'x' }] },
      { name: 'Pozo 2', notes: '', volumeM3: 0, blocks: [], dimensions: [] },
    ],
  }],
})

let repo: CubicadorRepository
beforeEach(async () => {
  repo = createCubicadorRepository((await createTestDb()).db, fakeClock())
  globalThis.localStorage = memoryStorage()
})

const names = async () => (await repo.exportData()).vessels.map((v) => v.name)

describe('copias del Cubicador', () => {
  it('importa un .cubi conservando el orden y todo el contenido', async () => {
    expect(await repo.importData(file('Uno'), 'merge')).toEqual({ vessels: 1, holds: 2 })
    const [vessel] = (await repo.exportData()).vessels
    expect(vessel!.holds.map((h) => h.name)).toEqual(['Pozo 1', 'Pozo 2'])
    expect(vessel!.holds[0]).toMatchObject(file('Uno').vessels[0]!.holds[0]!)
  })

  it('combinar no duplica: ni el mismo archivo ni la propia copia', async () => {
    await repo.importData(file('Uno'), 'merge')
    expect(await repo.importData(file('Uno'), 'merge')).toEqual({ vessels: 0, holds: 0 })
    expect(await repo.importData(await repo.exportData(), 'merge')).toEqual({ vessels: 0, holds: 0 })
    // Con una medida distinta es otro buque
    expect(await repo.importData(file('Uno', 7), 'merge')).toEqual({ vessels: 1, holds: 2 })
  })

  it('combinar no pisa lo modificado y recupera lo que se eliminó', async () => {
    await repo.importData(file('Uno'), 'merge')
    const copy = await repo.exportData()
    const [vessel] = copy.vessels
    await repo.updateHold(vessel!.holds[1]!.id!, { name: 'Cambiado', notes: '' })
    await repo.removeHold(vessel!.holds[0]!.id!)
    expect(await repo.importData(copy, 'merge')).toEqual({ vessels: 0, holds: 1 })
    const holds = (await repo.exportData()).vessels[0]!.holds
    expect(holds.map((h) => h.name)).toEqual(['Pozo 1', 'Cambiado'])
    expect(holds[0]!.blocks).toHaveLength(1)
  })

  it('reemplazar deja exactamente la copia y antes guarda lo que había', async () => {
    await repo.importData(file('Viejo'), 'merge')
    await importCubicador(repo, file('Nuevo'), 'replace', 'respaldo.cubi')
    expect(await names()).toEqual(['Nuevo'])
    const [copy] = listCopies()
    expect(copy).toMatchObject({ reason: 'replace', name: 'respaldo.cubi' })

    await importCubicador(repo, copyData(copy!), 'replace', 'ayer', 'restore')
    expect(await names()).toEqual(['Viejo'])
    expect(countData(await repo.exportData())).toEqual({ vessels: 1, holds: 2 })
  })

  it('guarda las últimas copias y descarta las viejas si falta lugar', () => {
    for (let i = 0; i < MAX_COPIES + 3; i++) saveCopy(file(`B${i}`), 'deleteHold', `${i}`, localStorage, i)
    expect(listCopies()).toHaveLength(MAX_COPIES)
    expect(listCopies()[0]!.name).toBe(`${MAX_COPIES + 2}`)

    const small = memoryStorage(JSON.stringify(listCopies().slice(0, 2)).length)
    for (let i = 0; i < 4; i++) saveCopy(file('B'), 'replace', `${i}`, small, i)
    expect(listCopies(small).map((c) => c.name)).toEqual(['3', '2'])
    expect(() => saveCopy(file('B'), 'replace', 'x', memoryStorage(10))).toThrow()
  })
})
