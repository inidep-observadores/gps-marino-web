import { strFromU8 } from 'fflate'
import { CUBICADOR_FILE_NAME, parseCubicadorJson, toCubicadorJson, type CubicadorData } from '@gpsm/cubicador/data'
import {
  BACKUP_FILE_NAME,
  FULL_BACKUP_FILE,
  FULL_BACKUP_FORMAT,
  FULL_BACKUP_VERSION,
  parseFullBackup,
  parseMogJson,
  toMogJson,
  type FullBackup,
  type ParsedBackup,
  type Waypoint,
} from '@gpsm/shared'
import type { BackupRepository, ImportSummary } from '@/repositories/backup'
import type { CubicadorRepository, ImportMode } from '@/repositories/cubicador'
import { CUBICADOR_PREFS_KEY } from '@/stores/cubicadorPrefs'
import { PREFS_KEY } from '@/stores/prefs'
import { COPIES_KEY, cubicadorChanged, saveCopy } from './cubicadorBackup'
import { fileStamp, makeZip, readBackupText, readZipEntry } from './files'

/**
 * Copia completa: arma y lee el ZIP con todo lo de la app. No incluye las teselas de los mapas descargados (se pueden
 * volver a bajar y ocupan demasiado) ni los permisos del navegador.
 */

/** Preferencias guardadas en el almacenamiento del navegador que viajan con la copia. */
export const DEVICE_KEYS = [PREFS_KEY, 'gpsm.map.camera.v1', CUBICADOR_PREFS_KEY, COPIES_KEY]

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
interface Repos {
  backup: BackupRepository
  cubicador: CubicadorRepository
}

export async function buildBackupFile(repos: Repos, storage: Store = localStorage, now = Date.now()): Promise<File> {
  const contents = await repos.backup.exportData()
  const device: Record<string, string> = {}
  for (const key of DEVICE_KEYS) {
    const value = storage.getItem(key)
    if (value !== null) device[key] = value
  }
  const full: FullBackup = { format: FULL_BACKUP_FORMAT, version: FULL_BACKUP_VERSION, appVersion: __APP_VERSION__, createdAt: now, ...contents, device }
  return makeZip(
    {
      [FULL_BACKUP_FILE]: JSON.stringify(full),
      // Lo que busca la app Flutter al restaurar
      [BACKUP_FILE_NAME]: toMogJson(contents.waypoints.map((w): Waypoint => ({ ...w, deletedAt: null }))),
      [CUBICADOR_FILE_NAME]: toCubicadorJson(await repos.cubicador.exportData()),
    },
    `KitABordo-${fileStamp(new Date(now))}.zip`,
  )
}

export type ReadBackup =
  | { kind: 'full'; full: FullBackup; cubicador: CubicadorData }
  /** Copia anterior (solo ubicaciones y, a veces, Cubicador) o de la app Flutter. */
  | { kind: 'legacy'; backup: ParsedBackup; cubicador: CubicadorData | null }

export async function readAnyBackup(file: File): Promise<ReadBackup> {
  const cube = await readZipEntry(file, CUBICADOR_FILE_NAME)
  const cubicador = cube ? parseCubicadorJson(cube) : null
  let json = await readZipEntry(file, FULL_BACKUP_FILE)
  if (json === null) {
    // El `.json` de la copia completa, suelto (fuera del ZIP)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const text = bytes[0] === 0x50 && bytes[1] === 0x4b ? null : strFromU8(bytes)
    if (text?.includes(`"format":"${FULL_BACKUP_FORMAT}"`)) json = text
  }
  if (json !== null) return { kind: 'full', full: parseFullBackup(json), cubicador: cubicador ?? { vessels: [] } }
  return { kind: 'legacy', backup: parseMogJson(await readBackupText(file)), cubicador: cubicador?.vessels.length ? cubicador : null }
}
/**
 * Restaura la copia completa. Al reemplazar se aplican también las preferencias del dispositivo: después hay que
 * recargar la app para que todo se vuelva a leer.
 */
export async function restoreFullBackup(
  repos: Repos,
  read: { full: FullBackup; cubicador: CubicadorData },
  mode: ImportMode,
  name: string,
  storage: Store = localStorage,
): Promise<ImportSummary> {
  const before = mode === 'replace' ? await repos.cubicador.exportData() : null
  const summary = await repos.backup.importData(read.full, read.cubicador, mode)
  if (mode === 'replace') {
    for (const key of DEVICE_KEYS) {
      const value = read.full.device[key]
      try {
        if (value !== undefined) storage.setItem(key, value)
      } catch {
        /* sin lugar o almacenamiento bloqueado: los datos ya se restauraron */
      }
    }
    // Copia automática de lo que había en el Cubicador, como al reemplazar desde él
    try {
      if (before) saveCopy(before, 'replace', name, storage as Storage)
    } catch {
      /* sin lugar */
    }
  }
  cubicadorChanged.value++
  return summary
}
