import { asc, eq, inArray, isNull, ne } from 'drizzle-orm'
import { newRecordsForMerge, type BackupContents } from '@gpsm/shared'
import type { CubicadorData } from '@gpsm/cubicador/data'
import type { AppDatabase } from '@/db/client'
import { importedLayers, routePoints, settings, trackPoints, tracks, waypoints } from '@/db/schema'
import { type Clock, systemClock } from './clock'
import { createCubicadorRepository, type ImportMode } from './cubicador'

/** Ajustes que son de ESTE dispositivo y no se copian: cuándo se hizo su última copia. */
export const LOCAL_SETTINGS = ['backup.lastAt']

export interface ImportSummary {
  waypoints: number
  tracks: number
  layers: number
  vessels: number
  holds: number
}

/** Lectura y escritura de TODOS los datos de la base, para la copia completa. */
export interface BackupRepository {
  exportData(): Promise<BackupContents>
  /**
   * Restaura en una sola transacción. `replace` deja la base como la copia (lo que sobra se da de baja) e incluye
   * ajustes y ruta; `merge` solo agrega lo que no está y no toca los ajustes.
   */
  importData(data: BackupContents, cubicador: CubicadorData, mode: ImportMode): Promise<ImportSummary>
}

const CHUNK = 150

export function createBackupRepository(db: AppDatabase, clock: Clock = systemClock): BackupRepository {
  const chunks = <T>(list: T[]) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK))

  async function exportData(): Promise<BackupContents> {
    const meta = (r: { id: string; createdAt: number; updatedAt: number }) => ({ id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt })
    const points = await db.select().from(trackPoints).orderBy(asc(trackPoints.trackId), asc(trackPoints.seq))
    // Sin `Map.groupBy`: los teléfonos viejos no lo tienen
    const byTrack = new Map<string, typeof points>()
    for (const p of points) {
      if (!byTrack.has(p.trackId)) byTrack.set(p.trackId, [])
      byTrack.get(p.trackId)!.push(p)
    }
    const saved = await db.select().from(settings)
    return {
      waypoints: (await db.select().from(waypoints).where(isNull(waypoints.deletedAt)).orderBy(asc(waypoints.recordedAt), asc(waypoints.id))).map((w) => ({
        ...meta(w),
        description: w.description,
        recordedAt: w.recordedAt,
        lat: w.lat,
        lon: w.lon,
        speedKn: w.speedKn,
        bearing: w.bearing,
        icon: w.icon,
        color: w.color,
        visible: w.visible,
      })),
      layers: (await db.select().from(importedLayers).where(isNull(importedLayers.deletedAt)).orderBy(asc(importedLayers.importedAt), asc(importedLayers.id))).map((l) => ({
        ...meta(l),
        name: l.name,
        format: l.format as 'geojson' | 'gpx',
        visible: l.visible,
        importedAt: l.importedAt,
        hiddenFeatures: l.hiddenFeatures,
        showDescriptions: l.showDescriptions,
        content: l.content,
      })),
      tracks: (await db.select().from(tracks).where(isNull(tracks.deletedAt)).orderBy(asc(tracks.startedAt), asc(tracks.id))).map((t) => {
        const own = byTrack.get(t.id) ?? []
        return {
          ...meta(t),
          name: t.name,
          startedAt: t.startedAt,
          // Una derrota que se estaba grabando sale cerrada con su último punto
          endedAt: t.endedAt ?? own.at(-1)?.t ?? t.startedAt,
          distanceNm: t.distanceNm,
          visible: t.visible,
          color: t.color,
          points: own.map((p): [number, number, number, number | null, number | null] => [p.t, p.lat, p.lon, p.speedKn, p.courseDeg]),
        }
      }),
      settings: Object.fromEntries(saved.filter((s) => !LOCAL_SETTINGS.includes(s.key)).map((s) => [s.key, s.value])),
      route: (await db.select().from(routePoints).orderBy(asc(routePoints.position))).map(({ name, lat, lon, waypointId }) => ({ name, lat, lon, waypointId })),
    }
  }

  return {
    exportData,

    async importData(data, cubicador, mode) {
      const merge = mode === 'merge'
      const now = clock()
      const current = await exportData()
      const statements: unknown[] = []
      const removed = { deletedAt: now, updatedAt: now, dirty: true }
      const alive = { deletedAt: null, dirty: true }

      // Ubicaciones
      const newWaypoints = merge
        ? newRecordsForMerge(
            current.waypoints.map((w) => ({ ...w, deletedAt: null })),
            data.waypoints.map((w) => ({ uuid: w.id, input: w })),
          ).map((r) => data.waypoints.find((w) => w.id === r.uuid)!)
        : data.waypoints
      if (!merge && current.waypoints.length) statements.push(db.update(waypoints).set(removed).where(isNull(waypoints.deletedAt)))
      for (const w of newWaypoints) {
        const { id, ...values } = { ...w, ...alive }
        statements.push(db.insert(waypoints).values({ id, ...values }).onConflictDoUpdate({ target: waypoints.id, set: values }))
      }

      // Capas importadas
      const layerIds = new Set(current.layers.map((l) => l.id))
      const names = new Set(merge ? current.layers.map((l) => l.name.toLowerCase()) : [])
      const newLayers = merge ? data.layers.filter((l) => !layerIds.has(l.id)) : data.layers
      if (!merge && current.layers.length) statements.push(db.update(importedLayers).set(removed).where(isNull(importedLayers.deletedAt)))
      for (const l of newLayers) {
        // El nombre de una capa no se repite
        let name = l.name
        for (let n = 2; names.has(name.toLowerCase()); n++) name = `${l.name} (${n})`
        names.add(name.toLowerCase())
        const { id, ...values } = { ...l, name, sizeBytes: new TextEncoder().encode(l.content).length, ...alive }
        statements.push(db.insert(importedLayers).values({ id, ...values }).onConflictDoUpdate({ target: importedLayers.id, set: values }))
      }

      // Derrotas y sus puntos
      const trackIds = new Set(current.tracks.map((t) => t.id))
      const newTracks = merge ? data.tracks.filter((t) => !trackIds.has(t.id)) : data.tracks
      if (!merge) {
        if (trackIds.size) statements.push(db.delete(trackPoints).where(inArray(trackPoints.trackId, [...trackIds])))
        if (trackIds.size) statements.push(db.update(tracks).set({ ...removed, pointCount: 0 }).where(isNull(tracks.deletedAt)))
      }
      for (const t of newTracks) {
        const { id, points, ...rest } = t
        const values = { ...rest, pointCount: points.length, ...alive }
        statements.push(
          db.insert(tracks).values({ id, ...values }).onConflictDoUpdate({ target: tracks.id, set: values }),
          db.delete(trackPoints).where(eq(trackPoints.trackId, id)),
        )
        const rows = points.map(([at, lat, lon, speedKn, courseDeg], seq) => ({ trackId: id, seq, t: at, lat, lon, speedKn, courseDeg }))
        for (const part of chunks(rows)) statements.push(db.insert(trackPoints).values(part))
      }

      // Ajustes y ruta activa: solo al reemplazar
      if (!merge) {
        statements.push(db.delete(settings).where(ne(settings.key, LOCAL_SETTINGS[0]!)), db.delete(routePoints))
        for (const [key, value] of Object.entries(data.settings)) {
          if (LOCAL_SETTINGS.includes(key) || value === undefined) continue
          statements.push(db.insert(settings).values({ key, value, updatedAt: now, dirty: true }))
        }
        if (data.route.length) statements.push(db.insert(routePoints).values(data.route.map((p, position) => ({ ...p, position }))))
      }

      const cube = await createCubicadorRepository(db, clock).importStatements(cubicador, mode)
      statements.push(...cube.statements)

      if (statements.length) await db.batch(statements as unknown as Parameters<typeof db.batch>[0])
      return {
        waypoints: newWaypoints.length,
        tracks: newTracks.length,
        layers: newLayers.length,
        // Al reemplazar queda lo de la copia; al combinar, lo que se agregó
        vessels: merge ? cube.added.vessels : cubicador.vessels.length,
        holds: merge ? cube.added.holds : cubicador.vessels.reduce((n, v) => n + v.holds.length, 0),
      }
    },
  }
}
