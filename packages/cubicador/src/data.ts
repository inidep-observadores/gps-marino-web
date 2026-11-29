/**
 * Datos del Cubicador en forma portable: lo que viaja en `Cubicador.json` (dentro del ZIP de copia de GPS Marino), en las
 * copias automáticas y al leer o escribir un `.cubi`. Sin Three.js: la web lo carga al arrancar (entrada
 * `@gpsm/cubicador/data`).
 */
import type { SqlJsDb } from './cubi/sqliteCompat'
import type { Axis, Block, BlockDims, BlockPlacement, FigureType, Operation, Vec3 } from './types'

/** Nombre del archivo dentro del ZIP de copia. */
export const CUBICADOR_FILE_NAME = 'Cubicador.json'

const FIGURES: Record<FigureType, true> = {
  caja: true,
  cuna_irregular: true,
  cuna_regular: true,
  trapezoide: true,
  trapezoide_conico_1: true,
  trapezoide_conico_2: true,
  cilindro: true,
  tronco_cono: true,
  elipsoide: true,
  piramidal: true,
}

const DIMS = ['largo', 'ancho', 'alto', 'base_a', 'base_b', 'diametro_d', 'diametro_d_menor', 'desvio_largo', 'desvio_ancho'] as const
const PLACEMENT = ['pos_x', 'pos_y', 'pos_z', 'rot_x', 'rot_y', 'rot_z'] as const

export type PortableBlock = Omit<Block, 'id'> & BlockDims & BlockPlacement & { nombre: string; fijada: boolean }

export interface PortableDimension {
  a: Vec3
  b: Vec3
  axis: Axis | ''
}

export interface PortableHold {
  /** UUID en GPS Marino; un `.cubi` no lo trae. */
  id?: string
  name: string
  notes: string
  volumeM3: number
  blocks: PortableBlock[]
  dimensions: PortableDimension[]
}

export interface PortableVessel {
  id?: string
  name: string
  /** kg/m³ */
  captureFactor: number
  holds: PortableHold[]
}

export interface CubicadorData {
  vessels: PortableVessel[]
}

export class CubicadorDataError extends Error {}

export function countData(data: CubicadorData): { vessels: number; holds: number } {
  return { vessels: data.vessels.length, holds: data.vessels.reduce((n, v) => n + v.holds.length, 0) }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

type Raw = Record<string, unknown>
const object = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const text = (v: unknown) => (typeof v === 'string' ? v : '')
const id = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : undefined)

/** Pieza válida, o `null` si la figura no se conoce (una versión más nueva, o un archivo roto). */
function block(value: unknown): PortableBlock | null {
  const r = object(value)
  const figure = text(r.tipo_figura) as FigureType
  if (!Object.hasOwn(FIGURES, figure)) return null
  const operation: Operation = r.operacion === 'SUBSTRACCION' ? 'SUBSTRACCION' : 'UNION'
  const out = { tipo_figura: figure, operacion: operation, nombre: text(r.nombre), fijada: Boolean(r.fijada) } as PortableBlock
  for (const key of [...DIMS, ...PLACEMENT]) out[key] = num(r[key])
  return out
}

function point(value: unknown): Vec3 | null {
  const p = list(value)
  return p.length === 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (p as Vec3) : null
}

function dimension(value: unknown): PortableDimension | null {
  const r = object(value)
  const a = point(r.a)
  const b = point(r.b)
  const axis = r.axis === 'x' || r.axis === 'y' || r.axis === 'z' ? r.axis : ''
  return a && b ? { a, b, axis } : null
}

const defined = <T>(v: T | null): v is T => v !== null

function normalize(vessels: unknown[]): CubicadorData {
  return {
    vessels: vessels.map((value) => {
      const v = object(value)
      return {
        id: id(v.id),
        name: text(v.name),
        captureFactor: num(v.captureFactor, 800) > 0 ? num(v.captureFactor, 800) : 800,
        holds: list(v.holds).map((value) => {
          const h = object(value)
          return {
            id: id(h.id),
            name: text(h.name),
            notes: text(h.notes),
            volumeM3: num(h.volumeM3),
            blocks: list(h.blocks).map(block).filter(defined),
            dimensions: list(h.dimensions).map(dimension).filter(defined),
          }
        }),
      }
    }),
  }
}

export function toCubicadorJson(data: CubicadorData): string {
  return JSON.stringify({ app: 'gpsm-cubicador', version: 1, vessels: data.vessels })
}

export function parseCubicadorJson(json: string): CubicadorData {
  let raw: Raw
  try {
    raw = object(JSON.parse(json))
  } catch {
    throw new CubicadorDataError('invalid')
  }
  if (raw.app !== 'gpsm-cubicador' || !Array.isArray(raw.vessels)) throw new CubicadorDataError('invalid')
  return normalize(raw.vessels)
}

/** Contenido de un buque sin ids: dos iguales son el mismo (para no duplicar al combinar un `.cubi`). */
export function vesselFingerprint(v: PortableVessel): string {
  const round = (_: string, value: unknown) => (typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value)
  return JSON.stringify(
    [
      v.name,
      v.captureFactor,
      v.holds.map((h) => [
        h.name,
        h.notes,
        h.blocks.map((b) => [b.tipo_figura, b.operacion, b.nombre, b.fijada, ...DIMS.map((k) => b[k] || 0), ...PLACEMENT.map((k) => b[k] || 0)]),
        h.dimensions.map((d) => [d.a, d.b, d.axis]),
      ]),
    ],
    round,
  )
}

// --- Base de la app Cubicador (.cubi) ---

function rows(db: SqlJsDb, sql: string): Raw[] {
  const stmt = db.prepare(sql)
  const out: Raw[] = []
  while (stmt.step()) out.push(stmt.getAsObject())
  stmt.free()
  return out
}

/** Lee una base ya migrada a la versión actual (ver `prepararRespaldo`). */
export function readCubiData(db: SqlJsDb): CubicadorData {
  const blocks = rows(db, 'SELECT * FROM bloques ORDER BY orden, id')
  const marks = rows(db, 'SELECT * FROM cotas ORDER BY id')
  const holds = rows(db, 'SELECT * FROM pozos ORDER BY id')

  return normalize(
    rows(db, 'SELECT * FROM buques ORDER BY id').map((v) => ({
      name: v.nombre,
      captureFactor: v.densidad_estiba,
      holds: holds
        .filter((h) => h.buque_id === v.id)
        .map((h) => ({
          name: h.nombre,
          notes: h.notas,
          volumeM3: h.volumen_total,
          blocks: blocks.filter((b) => b.pozo_id === h.id),
          dimensions: marks
            .filter((c) => c.pozo_id === h.id)
            .map((c) => ({ a: [c.ax, c.ay, c.az], b: [c.bx, c.by, c.bz], axis: c.eje })),
        })),
    })),
  )
}

/** Escribe los datos en una base recién creada con `initTables`. */
export function writeCubiData(db: SqlJsDb, data: CubicadorData, blockVolume: (b: PortableBlock) => number = () => 0) {
  const insert = (table: string, values: Raw): number => {
    const columns = Object.keys(values)
    db.run(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, Object.values(values))
    return db.exec('SELECT last_insert_rowid()')[0]!.values[0]![0] as number
  }

  db.run('BEGIN')
  for (const v of data.vessels) {
    const vessel = insert('buques', { nombre: v.name, densidad_estiba: v.captureFactor })
    for (const h of v.holds) {
      const hold = insert('pozos', {
        buque_id: vessel,
        nombre: h.name,
        notas: h.notes,
        volumen_total: h.volumeM3,
        densidad_estiba: v.captureFactor,
      })
      h.blocks.forEach((b, i) => {
        const values: Raw = {
          pozo_id: hold,
          orden: i + 1,
          nombre: b.nombre,
          tipo_figura: b.tipo_figura,
          operacion: b.operacion,
          fijada: b.fijada ? 1 : 0,
          volumen_individual: blockVolume(b),
        }
        for (const key of [...DIMS, ...PLACEMENT]) values[key] = b[key] || 0
        insert('bloques', values)
      })
      for (const { a, b, axis } of h.dimensions) {
        insert('cotas', { pozo_id: hold, ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], eje: axis })
      }
    }
  }
  db.run('COMMIT')
}
