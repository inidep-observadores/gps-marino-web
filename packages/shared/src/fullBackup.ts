import { z } from 'zod'
import { isMarkColor, isMarkIcon, type MarkColor, type MarkIcon } from './marks'

/**
 * Copia completa de la app: todo lo que se registra en el dispositivo, para pasarlo a otro. Va dentro de un ZIP como
 * `gps-marino.json`, junto a `MogData.json` (ubicaciones, para la app Flutter) y `Cubicador.json` (buques y pozos).
 */
export const FULL_BACKUP_FILE = 'gps-marino.json'
export const FULL_BACKUP_FORMAT = 'gps-marino.backup'
/** Sube solo si una versión anterior de la app no puede leer la copia. */
export const FULL_BACKUP_VERSION = 1

const id = z.string().min(1)
const instant = z.number().finite()
const meta = { id, createdAt: instant, updatedAt: instant }
const lat = z.number().min(-90).max(90)
const lon = z.number().min(-180).max(180)

const waypoint = z.object({
  ...meta,
  description: z.string(),
  recordedAt: instant,
  lat,
  lon,
  speedKn: z.number(),
  bearing: z.number(),
  // Un ícono o color de una versión posterior no invalida la copia
  icon: z.string().transform((v): MarkIcon => (isMarkIcon(v) ? v : 'locationDot')),
  color: z.string().transform((v): MarkColor => (isMarkColor(v) ? v : 'system')),
  visible: z.boolean(),
})

const layer = z.object({
  ...meta,
  name: z.string(),
  format: z.enum(['geojson', 'gpx']),
  visible: z.boolean(),
  importedAt: instant,
  hiddenFeatures: z.array(z.string()),
  showDescriptions: z.boolean(),
  content: z.string(),
})

/** Punto de derrota compacto: [instante, latitud, longitud, velocidad, rumbo]. */
const trackPoint = z.tuple([instant, lat, lon, z.number().nullable(), z.number().nullable()])

const track = z.object({
  ...meta,
  name: z.string(),
  startedAt: instant,
  endedAt: instant.nullable(),
  distanceNm: z.number(),
  visible: z.boolean(),
  color: z.number().int().nullable(),
  points: z.array(trackPoint),
})

const routePoint = z.object({ name: z.string(), lat, lon, waypointId: z.string().nullable() })

const schema = z.object({
  format: z.literal(FULL_BACKUP_FORMAT),
  version: z.number().int().positive(),
  appVersion: z.string(),
  createdAt: instant,
  waypoints: z.array(waypoint),
  layers: z.array(layer),
  tracks: z.array(track),
  /** Ajustes de la base (mapa, rutas, capas, viento, orden de la lista...). */
  settings: z.record(z.string(), z.unknown()),
  route: z.array(routePoint),
  /** Preferencias del dispositivo (idioma, tema...): clave de almacenamiento → texto guardado. */
  device: z.record(z.string(), z.string()),
})

export type FullBackup = z.output<typeof schema>
export type BackupContents = Pick<FullBackup, 'waypoints' | 'layers' | 'tracks' | 'settings' | 'route'>

export class FullBackupError extends Error {
  constructor(public code: 'invalid' | 'newer') {
    super(code)
  }
}

export function parseFullBackup(text: string): FullBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new FullBackupError('invalid')
  }
  const head = raw as { format?: unknown; version?: unknown } | null
  if (head?.format === FULL_BACKUP_FORMAT && typeof head.version === 'number' && head.version > FULL_BACKUP_VERSION)
    throw new FullBackupError('newer')
  const parsed = schema.safeParse(raw)
  if (!parsed.success) throw new FullBackupError('invalid')
  return parsed.data
}
