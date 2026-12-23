/**
 * Bolso de marea: lo que el observador guarda (marcas, "no lo llevo", cantidades y elementos propios) sobre la lista
 * base de `seaBagCatalog.ts`. Funciones puras: cada cambio devuelve un estado nuevo.
 */
import {
  BAG_CATEGORIES,
  FISHERIES,
  SEA_BAG_ITEMS,
  SEA_BAG_TASKS,
  type BagCategory,
  type CatalogItem,
  type Fishery,
  type Provider,
  type TaskMoment,
} from './seaBagCatalog'

export type SeaBagLang = 'es' | 'en'

export const TRIP_DAYS = { min: 1, max: 180, default: 30 } as const

export interface SeaBagTrip {
  fishery: Fishery
  days: number
  flight: boolean
  /** Fecha de salida (`AAAA-MM-DD`), opcional: con ella se estima el regreso para los vencimientos. */
  departure?: string
}

/** Documentos con vencimiento (son del observador, no de una marea). */
export const EXPIRY_DOCS = ['boardingCard', 'medical'] as const
export type ExpiryDoc = (typeof EXPIRY_DOCS)[number]

export interface SeaBagCustomItem {
  id: string
  name: string
  category: BagCategory
  qty: string
  /** Sin valor = en todas las pesquerías. */
  fishery?: Fishery
}

export interface SeaBagState {
  v: 1
  /** `null` hasta que se arma la primera lista. */
  trip: SeaBagTrip | null
  /** De esta marea (se vacían al empezar otra). */
  packed: string[]
  skipped: string[]
  done: string[]
  /** Del observador (quedan para las siguientes). */
  never: string[]
  qty: Record<string, string>
  custom: SeaBagCustomItem[]
  /** Vencimientos cargados (`AAAA-MM-DD`). */
  expiry: Partial<Record<ExpiryDoc, string>>
}

export interface SeaBagItem {
  id: string
  name: string
  category: BagCategory
  /** Texto de la cantidad ya resuelto (`''` si no tiene). */
  qty: string
  note: string
  provider: Provider | null
  consult: boolean
  flight: 'checked' | 'carryOn' | null
  custom: boolean
  packed: boolean
  /** `trip` = no va en esta marea; `never` = no lo lleva nunca. */
  excluded: 'trip' | 'never' | null
}

export interface SeaBagTask {
  id: string
  moment: TaskMoment
  text: string
  done: boolean
}

export interface SeaBagProgress {
  total: number
  packed: number
  missing: number
}

export const emptySeaBag = (): SeaBagState => ({ v: 1, trip: null, packed: [], skipped: [], done: [], never: [], qty: {}, custom: [], expiry: {} })

export const clampDays = (days: number): number =>
  Number.isFinite(days) ? Math.min(TRIP_DAYS.max, Math.max(TRIP_DAYS.min, Math.round(days))) : TRIP_DAYS.default

const isFishery = (v: unknown): v is Fishery => FISHERIES.includes(v as Fishery)
const isCategory = (v: unknown): v is BagCategory => BAG_CATEGORIES.includes(v as BagCategory)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
/** Fecha de calendario `AAAA-MM-DD` que existe (se compara como texto). */
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.startsWith(v) === true

export const addDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [])

/** Estado leído de la base o de una copia: se descarta lo que no tenga la forma esperada, sin perder el resto. */
export function parseSeaBag(raw: unknown): SeaBagState {
  if (!isObject(raw)) return emptySeaBag()
  const trip = isObject(raw.trip) && isFishery(raw.trip.fishery)
    ? { fishery: raw.trip.fishery, days: clampDays(Number(raw.trip.days)), flight: raw.trip.flight === true, ...(isDay(raw.trip.departure) && { departure: raw.trip.departure }) }
    : null
  const custom = (Array.isArray(raw.custom) ? raw.custom : []).flatMap((c): SeaBagCustomItem[] =>
    isObject(c) && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim() && isCategory(c.category)
      ? [{ id: c.id, name: c.name, category: c.category, qty: typeof c.qty === 'string' ? c.qty : '', ...(isFishery(c.fishery) && { fishery: c.fishery }) }]
      : [],
  )
  return {
    v: 1,
    trip,
    packed: strings(raw.packed),
    skipped: strings(raw.skipped),
    done: strings(raw.done),
    never: strings(raw.never),
    qty: isObject(raw.qty) ? Object.fromEntries(Object.entries(raw.qty).filter((e): e is [string, string] => typeof e[1] === 'string')) : {},
    custom,
    expiry: isObject(raw.expiry) ? Object.fromEntries(EXPIRY_DOCS.flatMap((d) => (isDay((raw.expiry as Record<string, unknown>)[d]) ? [[d, (raw.expiry as Record<string, unknown>)[d]]] : []))) : {},
  }
}

/** Texto de la cantidad de la lista base según los días de la marea. */
export function catalogQuantity(qty: CatalogItem['qty'], days: number, lang: SeaBagLang): string {
  if (qty === undefined) return ''
  if (qty === 'wholeTrip') return lang === 'es' ? `${days} días + extra` : `${days} days + extra`
  if (typeof qty === 'string') return qty
  if (Array.isArray(qty)) return qty[lang === 'es' ? 0 : 1]!
  const [a, b] = (qty as { extra: readonly [number, number] }).extra
  return `${days + a}–${days + b}`
}

/** La lista de la marea en el orden de las categorías; los propios van al final de la suya. */
export function seaBagItems(state: SeaBagState, lang: SeaBagLang): SeaBagItem[] {
  if (!state.trip) return []
  const { fishery, days } = state.trip
  const i = lang === 'es' ? 0 : 1
  const packed = new Set(state.packed)
  const skipped = new Set(state.skipped)
  const never = new Set(state.never)
  const status = (id: string) => ({
    packed: packed.has(id),
    excluded: never.has(id) ? ('never' as const) : skipped.has(id) ? ('trip' as const) : null,
  })
  const base = SEA_BAG_ITEMS.filter((c) => !c.fishery || c.fishery === fishery).map((c): SeaBagItem => ({
    id: c.id,
    name: c.name[i],
    category: c.category,
    qty: state.qty[c.id] ?? catalogQuantity(c.qty, days, lang),
    note: c.note?.[i] ?? '',
    provider: c.provider ?? null,
    consult: c.consult === true,
    flight: c.flight ?? null,
    custom: false,
    ...status(c.id),
  }))
  const own = state.custom.filter((c) => !c.fishery || c.fishery === fishery).map((c): SeaBagItem => ({
    id: c.id,
    name: c.name,
    category: c.category,
    qty: c.qty,
    note: '',
    provider: null,
    consult: false,
    flight: null,
    custom: true,
    ...status(c.id),
  }))
  const all = [...base, ...own]
  return BAG_CATEGORIES.flatMap((category) => all.filter((x) => x.category === category))
}

/** Avance de lo que sí va en esta marea. */
export function seaBagProgress(items: readonly SeaBagItem[]): SeaBagProgress {
  const going = items.filter((x) => !x.excluded)
  const packed = going.filter((x) => x.packed).length
  return { total: going.length, packed, missing: going.length - packed }
}

export function seaBagTasks(state: SeaBagState, lang: SeaBagLang): SeaBagTask[] {
  const done = new Set(state.done)
  return SEA_BAG_TASKS.map((t) => ({ id: t.id, moment: t.moment, text: t.text[lang === 'es' ? 0 : 1], done: done.has(t.id) }))
}

const toggled = (list: string[], id: string): string[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
const without = (list: string[], id: string): string[] => list.filter((x) => x !== id)

export const togglePacked = (s: SeaBagState, id: string): SeaBagState => ({ ...s, packed: toggled(s.packed, id) })
export const toggleTask = (s: SeaBagState, id: string): SeaBagState => ({ ...s, done: toggled(s.done, id) })

/** Deja de llevarlo (en esta marea o nunca) o, con `null`, lo devuelve a la lista. */
export function excludeItem(s: SeaBagState, id: string, mode: 'trip' | 'never' | null): SeaBagState {
  const skipped = without(s.skipped, id)
  const never = without(s.never, id)
  return {
    ...s,
    skipped: mode === 'trip' ? [...skipped, id] : skipped,
    never: mode === 'never' ? [...never, id] : never,
  }
}

/** Cambia la cantidad; vacía o igual a la de la lista base vuelve a calcularse sola. */
export function setQuantity(s: SeaBagState, id: string, value: string, lang: SeaBagLang): SeaBagState {
  const text = value.trim()
  if (s.custom.some((c) => c.id === id)) return { ...s, custom: s.custom.map((c) => (c.id === id ? { ...c, qty: text } : c)) }
  const base = SEA_BAG_ITEMS.find((c) => c.id === id && (!c.fishery || c.fishery === s.trip?.fishery))
  const qty = { ...s.qty }
  if (!text || (base && s.trip && text === catalogQuantity(base.qty, s.trip.days, lang))) delete qty[id]
  else qty[id] = text
  return { ...s, qty }
}

export function addCustomItem(s: SeaBagState, item: SeaBagCustomItem): SeaBagState {
  const name = item.name.trim()
  return name ? { ...s, custom: [...s.custom, { ...item, name, qty: item.qty.trim() }] } : s
}

export function removeCustomItem(s: SeaBagState, id: string): SeaBagState {
  return {
    ...s,
    custom: s.custom.filter((c) => c.id !== id),
    packed: without(s.packed, id),
    skipped: without(s.skipped, id),
    never: without(s.never, id),
  }
}

/** Cambia los datos de la marea sin perder lo marcado. */
export const setTrip = (s: SeaBagState, trip: SeaBagTrip): SeaBagState => ({ ...s, trip: { ...trip, days: clampDays(trip.days) } })

/** Empieza otra marea: se vacían las marcas; lo propio del observador queda. */
export const newTide = (s: SeaBagState): SeaBagState => ({ ...s, trip: null, packed: [], skipped: [], done: [] })

export function setExpiry(s: SeaBagState, doc: ExpiryDoc, day: string): SeaBagState {
  const expiry = { ...s.expiry }
  if (isDay(day)) expiry[doc] = day
  else delete expiry[doc]
  return { ...s, expiry }
}

/** `expired` = ya venció; `trip` = vence antes del regreso; `soon` = dentro de los 30 días siguientes. */
export type ExpiryStatus = 'none' | 'expired' | 'trip' | 'soon' | 'ok'
export const EXPIRY_MARGIN_DAYS = 30

export interface SeaBagExpiry {
  doc: ExpiryDoc
  date: string
  status: ExpiryStatus
}

/** Regreso estimado: la salida (o hoy, si no se cargó o ya pasó) más los días de marea. */
export function returnDay(trip: SeaBagTrip, today: string): string {
  // Con una salida pasada la marea ya empezó: se cuenta desde esa fecha, sin volver antes de hoy
  const end = addDays(trip.departure ?? today, trip.days)
  return end > today ? end : today
}

export function seaBagExpiry(state: SeaBagState, today: string): SeaBagExpiry[] {
  const back = state.trip ? returnDay(state.trip, today) : today
  const margin = addDays(back, EXPIRY_MARGIN_DAYS)
  return EXPIRY_DOCS.map((doc) => {
    const date = state.expiry[doc] ?? ''
    const status: ExpiryStatus = !date ? 'none' : date < today ? 'expired' : date <= back ? 'trip' : date <= margin ? 'soon' : 'ok'
    return { doc, date, status }
  })
}

export const ORDER_GROUPS = ['inidep', 'vessel', 'consult'] as const
export type OrderGroup = (typeof ORDER_GROUPS)[number]

/** Lo que todavía hay que pedir o averiguar: cada elemento aparece una vez (lo que se consulta, en «consult»). */
export function seaBagOrders(items: readonly SeaBagItem[]): { group: OrderGroup; items: SeaBagItem[] }[] {
  const pending = items.filter((x) => !x.excluded && !x.packed)
  const groupOf = (x: SeaBagItem): OrderGroup | null => (x.consult ? 'consult' : x.provider)
  return ORDER_GROUPS.map((group) => ({ group, items: pending.filter((x) => groupOf(x) === group) })).filter((g) => g.items.length)
}

/** Texto para compartir (mensaje o correo). */
export function orderText(title: string, groups: readonly { heading: string; items: readonly SeaBagItem[] }[]): string {
  const line = (x: SeaBagItem) => (x.qty && x.qty !== '1' ? `- ${x.name} (${x.qty})` : `- ${x.name}`)
  return [title, ...groups.map((g) => [`${g.heading}:`, ...g.items.map(line)].join('\n'))].join('\n\n')
}
