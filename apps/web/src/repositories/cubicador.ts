import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm'
import type { Axis, Block, BlockDims, BlockPlacement, Vec3 } from '@gpsm/cubicador'
import { vesselFingerprint, type CubicadorData, type PortableVessel } from '@gpsm/cubicador/data'
import { uuidv7 } from '@gpsm/shared'
import type { AppDatabase } from '@/db/client'
import { holdBlocks, holdDimensions, holds, vessels } from '@/db/schema'
import { type Clock, systemClock } from './clock'

/** Buque del Cubicador. `captureFactor` en kg/m³. */
export interface Vessel {
  id: string
  name: string
  captureFactor: number
}

export interface Hold {
  id: string
  vesselId: string
  name: string
  notes: string
  /** Último volumen calculado (m³). */
  volumeM3: number
}

/** Pieza guardada: la de `@gpsm/cubicador` con todas sus medidas y su posición. */
export type HoldBlock = Block &
  BlockDims &
  BlockPlacement & {
    id: string
    nombre: string
    fijada: boolean
  }

/** Cota puesta a mano (puntos en coordenadas de la bodega). `axis` vacío = distancia directa. */
export interface HoldDimension {
  id: string
  a: Vec3
  b: Vec3
  axis: Axis | ''
}

export type VesselInput = Omit<Vessel, 'id'>
export type HoldInput = Pick<Hold, 'name' | 'notes'>

/** `merge` agrega lo que no está; `replace` deja exactamente lo que trae la copia. */
export type ImportMode = 'merge' | 'replace'

export interface CubicadorRepository {
  /** Todo lo vigente, para copias y archivos. */
  exportData(): Promise<CubicadorData>
  /** En una sola transacción. Devuelve cuántos buques y pozos se agregaron. */
  importData(data: CubicadorData, mode: ImportMode): Promise<{ vessels: number; holds: number }>
  /** Las sentencias de `importData` sin ejecutarlas: la copia completa las suma a su propia transacción. */
  importStatements(data: CubicadorData, mode: ImportMode): Promise<{ statements: unknown[]; added: { vessels: number; holds: number } }>

  /** Buques vigentes, en el orden en que se crearon. */
  vessels(): Promise<Vessel[]>
  createVessel(input: VesselInput): Promise<Vessel>
  updateVessel(id: string, input: VesselInput): Promise<void>
  /** Baja lógica del buque y de sus pozos. */
  removeVessel(id: string): Promise<void>
  /** Pozos y piezas que se pierden al eliminar el buque (para confirmar). */
  vesselContents(id: string): Promise<{ holds: number; blocks: number }>

  holds(vesselId: string): Promise<Hold[]>
  createHold(vesselId: string, input: HoldInput): Promise<Hold>
  updateHold(id: string, input: HoldInput): Promise<void>
  setHoldVolume(id: string, volumeM3: number): Promise<void>
  removeHold(id: string): Promise<void>

  /** Piezas de un pozo, en su orden. */
  blocks(holdId: string): Promise<HoldBlock[]>
  /** Reemplaza todas las piezas del pozo en una sola transacción: o se guardan todas o ninguna. */
  saveBlocks(holdId: string, blocks: HoldBlock[]): Promise<void>
  blockCount(holdId: string): Promise<number>

  dimensions(holdId: string): Promise<HoldDimension[]>
  addDimension(holdId: string, dimension: Omit<HoldDimension, 'id'>): Promise<HoldDimension>
  removeDimension(holdId: string, id: string): Promise<void>
  clearDimensions(holdId: string): Promise<void>
}

const CHUNK = 100 // 8 columnas × 100 = 800 parámetros por sentencia

type BlockRow = typeof holdBlocks.$inferSelect

const toBlock = (r: BlockRow): HoldBlock => ({
  ...r.geometry,
  id: r.id,
  nombre: r.name,
  tipo_figura: r.figure,
  operacion: r.operation,
  fijada: r.locked,
})

// Solo las medidas: la pieza que llega puede ser un objeto reactivo con campos de más
function toRow(holdId: string, b: HoldBlock, position: number): BlockRow {
  return {
    id: b.id,
    holdId,
    position,
    name: b.nombre,
    figure: b.tipo_figura,
    operation: b.operacion,
    locked: b.fijada,
    geometry: {
      largo: b.largo || 0,
      ancho: b.ancho || 0,
      alto: b.alto || 0,
      base_a: b.base_a || 0,
      base_b: b.base_b || 0,
      diametro_d: b.diametro_d || 0,
      diametro_d_menor: b.diametro_d_menor || 0,
      desvio_largo: b.desvio_largo || 0,
      desvio_ancho: b.desvio_ancho || 0,
      pos_x: b.pos_x || 0,
      pos_y: b.pos_y || 0,
      pos_z: b.pos_z || 0,
      rot_x: b.rot_x || 0,
      rot_y: b.rot_y || 0,
      rot_z: b.rot_z || 0,
    },
  }
}

export function createCubicadorRepository(db: AppDatabase, clock: Clock = systemClock): CubicadorRepository {
  const vesselAlive = isNull(vessels.deletedAt)
  const holdAlive = isNull(holds.deletedAt)
  const touch = () => ({ updatedAt: clock(), dirty: true })
  const removal = () => ({ deletedAt: clock(), ...touch() })
  const touchHold = (id: string) => db.update(holds).set(touch()).where(eq(holds.id, id))
  const meta = () => {
    const now = clock()
    return { id: uuidv7(now), createdAt: now, updatedAt: now, deletedAt: null, dirty: true }
  }
  const holdIds = async (vesselId: string) =>
    (await db.select({ id: holds.id }).from(holds).where(and(eq(holds.vesselId, vesselId), holdAlive))).map((r) => r.id)

  const blockCount = async (ids: string[]) =>
    ids.length ? ((await db.select({ n: count() }).from(holdBlocks).where(inArray(holdBlocks.holdId, ids)))[0]?.n ?? 0) : 0

  const repository: CubicadorRepository = {
    async exportData() {
      const out: PortableVessel[] = []
      for (const v of await repository.vessels()) {
        const list = []
        for (const h of await repository.holds(v.id)) {
          const pieces = await repository.blocks(h.id)
          const marks = await repository.dimensions(h.id)
          list.push({
            id: h.id,
            name: h.name,
            notes: h.notes,
            volumeM3: h.volumeM3,
            blocks: pieces.map(({ id: _id, ...b }) => b),
            dimensions: marks.map(({ a, b, axis }) => ({ a, b, axis })),
          })
        }
        out.push({ id: v.id, name: v.name, captureFactor: v.captureFactor, holds: list })
      }
      return { vessels: out }
    },

    async importData(data, mode) {
      const { statements, added } = await repository.importStatements(data, mode)
      if (statements.length) await db.batch(statements as unknown as Parameters<typeof db.batch>[0])
      return added
    },

    async importStatements(data, mode) {
      const current = await repository.exportData()
      const localVessels = new Map(current.vessels.map((v) => [v.id!, v]))
      const localHolds = new Set(current.vessels.flatMap((v) => v.holds.map((h) => h.id!)))
      const fingerprints = new Set(current.vessels.map(vesselFingerprint))
      const merge = mode === 'merge'
      const statements: unknown[] = []
      const incomingVessels = new Set<string>()
      const incomingHolds = new Set<string>()
      const added = { vessels: 0, holds: 0 }
      // El orden de la lista es por creación: los nuevos conservan el de la copia
      let tick = clock()

      for (const v of data.vessels) {
        const known = v.id !== undefined && localVessels.has(v.id)
        if (merge && !known && fingerprints.has(vesselFingerprint(v))) continue
        const now = ++tick
        const vesselId = v.id ?? uuidv7(now)
        incomingVessels.add(vesselId)
        if (!(merge && known)) {
          const values = { name: v.name, captureFactor: v.captureFactor, deletedAt: null, updatedAt: now, dirty: true }
          statements.push(
            db.insert(vessels).values({ id: vesselId, createdAt: now, ...values }).onConflictDoUpdate({ target: vessels.id, set: values }),
          )
          if (!known) added.vessels++
        }

        for (const h of v.holds) {
          const exists = h.id !== undefined && localHolds.has(h.id)
          if (merge && exists) continue
          const at = ++tick
          const holdId = h.id ?? uuidv7(at)
          incomingHolds.add(holdId)
          const values = { vesselId, name: h.name, notes: h.notes, volumeM3: h.volumeM3, deletedAt: null, updatedAt: at, dirty: true }
          statements.push(
            db.insert(holds).values({ id: holdId, createdAt: at, ...values }).onConflictDoUpdate({ target: holds.id, set: values }),
            db.delete(holdBlocks).where(eq(holdBlocks.holdId, holdId)),
            db.delete(holdDimensions).where(eq(holdDimensions.holdId, holdId)),
          )
          const rows = h.blocks.map((b, i) => toRow(holdId, { ...b, id: uuidv7(++tick) }, i + 1))
          for (let i = 0; i < rows.length; i += CHUNK) statements.push(db.insert(holdBlocks).values(rows.slice(i, i + CHUNK)))
          const marks = h.dimensions.map((d) => ({ id: uuidv7(++tick), holdId, a: d.a, b: d.b, axis: d.axis }))
          for (let i = 0; i < marks.length; i += CHUNK) statements.push(db.insert(holdDimensions).values(marks.slice(i, i + CHUNK)))
          if (!exists) added.holds++
        }
      }

      if (!merge) {
        for (const v of current.vessels) {
          if (!incomingVessels.has(v.id!)) statements.push(db.update(vessels).set(removal()).where(eq(vessels.id, v.id!)))
          for (const h of v.holds) {
            if (!incomingHolds.has(h.id!)) statements.push(db.update(holds).set(removal()).where(eq(holds.id, h.id!)))
          }
        }
      }
      return { statements, added }
    },

    async vessels() {
      const rows = await db.select().from(vessels).where(vesselAlive).orderBy(asc(vessels.createdAt), asc(vessels.id))
      return rows.map((r) => ({ id: r.id, name: r.name, captureFactor: r.captureFactor }))
    },
    async createVessel({ name, captureFactor }) {
      const row = { ...meta(), name, captureFactor }
      await db.insert(vessels).values(row)
      return { id: row.id, name, captureFactor }
    },
    async updateVessel(id, { name, captureFactor }) {
      await db.update(vessels).set({ name, captureFactor, ...touch() }).where(and(eq(vessels.id, id), vesselAlive))
    },
    async removeVessel(id) {
      await db.batch([
        db.update(vessels).set(removal()).where(and(eq(vessels.id, id), vesselAlive)),
        db.update(holds).set(removal()).where(and(eq(holds.vesselId, id), holdAlive)),
      ])
    },
    async vesselContents(id) {
      const ids = await holdIds(id)
      return { holds: ids.length, blocks: await blockCount(ids) }
    },

    async holds(vesselId) {
      const rows = await db
        .select()
        .from(holds)
        .where(and(eq(holds.vesselId, vesselId), holdAlive))
        .orderBy(asc(holds.createdAt), asc(holds.id))
      return rows.map((r) => ({ id: r.id, vesselId: r.vesselId, name: r.name, notes: r.notes, volumeM3: r.volumeM3 }))
    },
    async createHold(vesselId, { name, notes }) {
      const row = { ...meta(), vesselId, name, notes, volumeM3: 0 }
      await db.insert(holds).values(row)
      return { id: row.id, vesselId, name, notes, volumeM3: 0 }
    },
    async updateHold(id, { name, notes }) {
      await db.update(holds).set({ name, notes, ...touch() }).where(and(eq(holds.id, id), holdAlive))
    },
    async setHoldVolume(id, volumeM3) {
      await db.update(holds).set({ volumeM3 }).where(and(eq(holds.id, id), holdAlive))
    },
    async removeHold(id) {
      // Las piezas y cotas quedan: sin el pozo no se ven y permiten recuperarlo
      await db.update(holds).set(removal()).where(and(eq(holds.id, id), holdAlive))
    },

    async blocks(holdId) {
      const rows = await db.select().from(holdBlocks).where(eq(holdBlocks.holdId, holdId)).orderBy(asc(holdBlocks.position))
      return rows.map(toBlock)
    },
    async saveBlocks(holdId, blocks) {
      const rows = blocks.map((b, i) => toRow(holdId, b, i + 1))
      const inserts = []
      for (let i = 0; i < rows.length; i += CHUNK) inserts.push(db.insert(holdBlocks).values(rows.slice(i, i + CHUNK)))
      // Drizzle tipa `batch` con una tupla no vacía: el UPDATE y el DELETE van primero.
      await db.batch([touchHold(holdId), db.delete(holdBlocks).where(eq(holdBlocks.holdId, holdId)), ...inserts] as unknown as Parameters<
        typeof db.batch
      >[0])
    },
    blockCount: (holdId) => blockCount([holdId]),

    async dimensions(holdId) {
      // El id es UUID v7: ordena por momento de creación
      const rows = await db.select().from(holdDimensions).where(eq(holdDimensions.holdId, holdId)).orderBy(asc(holdDimensions.id))
      return rows.map((r) => ({ id: r.id, a: r.a, b: r.b, axis: r.axis }))
    },
    async addDimension(holdId, { a, b, axis }) {
      const id = uuidv7(clock())
      await db.batch([db.insert(holdDimensions).values({ id, holdId, a, b, axis }), touchHold(holdId)])
      return { id, a, b, axis }
    },
    async removeDimension(holdId, id) {
      await db.batch([
        db.delete(holdDimensions).where(and(eq(holdDimensions.id, id), eq(holdDimensions.holdId, holdId))),
        touchHold(holdId),
      ])
    },
    async clearDimensions(holdId) {
      await db.batch([db.delete(holdDimensions).where(eq(holdDimensions.holdId, holdId)), touchHold(holdId)])
    },
  }
  return repository
}
