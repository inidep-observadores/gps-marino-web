import { describe, expect, it } from 'vitest'
import {
  FISHERIES,
  SEA_BAG_ITEMS,
  SEA_BAG_TASKS,
  addCustomItem,
  emptySeaBag,
  orderText,
  returnDay,
  seaBagExpiry,
  seaBagOrders,
  setExpiry,
  excludeItem,
  newTide,
  parseSeaBag,
  removeCustomItem,
  seaBagItems,
  seaBagProgress,
  setQuantity,
  setTrip,
  togglePacked,
  toggleTask,
  type Fishery,
} from '../src'

const trip = (fishery: Fishery = 'trawl', days = 30) => setTrip(emptySeaBag(), { fishery, days, flight: false })
const find = (s: ReturnType<typeof trip>, id: string) => seaBagItems(s, 'es').find((x) => x.id === id)!

describe('lista base del bolso', () => {
  it('tiene los elementos de la planilla por pesquería, sin ids repetidos', () => {
    const counts = FISHERIES.map((f) => {
      const items = seaBagItems(trip(f), 'es')
      expect(new Set(items.map((x) => x.id)).size).toBe(items.length)
      return items.length
    })
    expect(counts).toEqual([88, 94, 91, 89, 89])
    expect(SEA_BAG_ITEMS.length).toBe(111)
    expect(SEA_BAG_TASKS.length).toBe(17)
  })

  it('por ahora no lista el ictiómetro (el INIDEP no tiene)', () => {
    const texts = [...SEA_BAG_ITEMS.map((x) => x.name[0]), ...SEA_BAG_TASKS.map((x) => x.text[0])]
    expect(texts.filter((x) => /ictiómetro/i.test(x))).toEqual([])
  })

  it('marca para consultar lo que se verifica en cada marea', () => {
    const consult = (f: Fishery) => seaBagItems(trip(f), 'es').filter((x) => x.consult).map((x) => x.id)
    expect(consult('trawl')).toEqual(['bedding', 'sleeves'])
    expect(consult('longline')).toEqual(expect.arrayContaining(['cut-gloves', 'goggles', 'extra-layers', 'balaclava', 'tally-counter', 'seabird-guide']))
  })

  it('calcula las cantidades según los días', () => {
    expect(find(trip('trawl', 40), 'underwear').qty).toBe('43–44')
    expect(find(trip('trawl', 40), 'medication').qty).toBe('40 días + extra')
    expect(seaBagItems(trip(), 'en').find((x) => x.id === 'bras')!.qty).toBe('3 or 4')
  })
})

describe('cambios del observador', () => {
  it('lo excluido no cuenta en el avance', () => {
    let s = togglePacked(trip(), 'id-card')
    s = excludeItem(s, 'bras', 'never')
    s = excludeItem(s, 'knife', 'trip')
    expect(seaBagProgress(seaBagItems(s, 'es'))).toEqual({ total: 86, packed: 1, missing: 85 })
    expect(find(excludeItem(s, 'knife', null), 'knife').excluded).toBeNull()
  })

  it('la nueva marea borra las marcas y conserva lo propio', () => {
    let s = togglePacked(trip(), 'id-card')
    s = toggleTask(s, 'expiry')
    s = excludeItem(excludeItem(s, 'bras', 'never'), 'knife', 'trip')
    s = setQuantity(s, 'fleeces', '2', 'es')
    s = addCustomItem(s, { id: 'x', name: '  Mochila chica ', category: 'clothing', qty: '1' })
    s = newTide(s)
    expect(s).toMatchObject({ trip: null, packed: [], skipped: [], done: [], never: ['bras'], qty: { fleeces: '2' } })
    expect(s.custom[0]!.name).toBe('Mochila chica')
  })

  it('una cantidad vacía o igual a la original vuelve a calcularse', () => {
    const s = setQuantity(trip(), 'underwear', '20', 'es')
    expect(find(s, 'underwear').qty).toBe('20')
    expect(setQuantity(s, 'underwear', '33–34', 'es').qty).toEqual({})
    expect(setQuantity(s, 'underwear', ' ', 'es').qty).toEqual({})
  })

  it('los propios pueden ser de una sola pesquería y se pueden quitar', () => {
    let s = addCustomItem(trip(), { id: 'x', name: 'Rodilleras', category: 'safety', qty: '', fishery: 'trawl' })
    s = togglePacked(s, 'x')
    expect(find(s, 'x')).toMatchObject({ custom: true, packed: true })
    expect(seaBagItems(setTrip(s, { fishery: 'squid', days: 30, flight: false }), 'es').some((x) => x.id === 'x')).toBe(false)
    expect(removeCustomItem(s, 'x')).toMatchObject({ custom: [], packed: [] })
  })

  it('lee un estado guardado y descarta lo que no sirve', () => {
    const s = addCustomItem(togglePacked(trip(), 'id-card'), { id: 'x', name: 'Algo', category: 'tech', qty: '2' })
    expect(parseSeaBag(JSON.parse(JSON.stringify(s)))).toEqual(s)
    expect(parseSeaBag(null)).toEqual(emptySeaBag())
    expect(parseSeaBag({ trip: { fishery: 'otra' }, packed: ['a', 3, 'a'], custom: [{ id: 'y' }] })).toEqual({ ...emptySeaBag(), packed: ['a'] })
  })
})

describe('vencimientos', () => {
  const state = (departure?: string) => setTrip(emptySeaBag(), { fishery: 'trawl', days: 30, flight: false, ...(departure && { departure }) })

  it('estima el regreso desde la salida, o desde hoy', () => {
    expect(returnDay(state().trip!, '2027-01-10')).toBe('2027-02-09')
    expect(returnDay(state('2027-02-15').trip!, '2027-01-10')).toBe('2027-03-17')
    expect(returnDay(state('2026-01-01').trip!, '2027-01-10')).toBe('2027-01-10')
  })

  it('clasifica cada documento respecto del regreso', () => {
    const status = (date: string) => seaBagExpiry(setExpiry(state(), 'medical', date), '2027-01-10').find((e) => e.doc === 'medical')!.status
    expect(['2027-01-09', '2027-01-10', '2027-02-09', '2027-03-11', '2027-03-12', ''].map(status)).toEqual(['expired', 'trip', 'trip', 'soon', 'ok', 'none'])
  })

  it('quedan para las siguientes mareas y descartan fechas que no existen', () => {
    const s = setExpiry(state('2027-02-01'), 'boardingCard', '2027-05-01')
    expect(newTide(s).expiry).toEqual({ boardingCard: '2027-05-01' })
    expect(parseSeaBag(JSON.parse(JSON.stringify(s)))).toEqual(s)
    expect(setExpiry(s, 'boardingCard', '2027-02-30').expiry).toEqual({})
  })
})

describe('para pedir', () => {
  it('agrupa lo pendiente sin repetir y arma el texto', () => {
    let s = togglePacked(trip('longline'), 'boarding-order')
    s = excludeItem(s, 'tickets', 'never')
    const groups = seaBagOrders(seaBagItems(s, 'es'))
    expect(groups.map((g) => g.group)).toEqual(['inidep', 'vessel', 'consult'])
    const ids = groups.flatMap((g) => g.items.map((x) => x.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).not.toContain('boarding-order')
    expect(ids).not.toContain('tickets')
    expect(groups[2]!.items.map((x) => x.id)).toContain('seabird-guide')
    const vessel = groups[1]!
    expect(orderText('Bolso', [{ heading: 'Buque', items: vessel.items }])).toMatch(/^Bolso\n\nBuque:\n- Guantes de goma o nitrilo \(Varios pares\)/)
  })
})
