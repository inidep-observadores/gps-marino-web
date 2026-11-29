/**
 * Copias de los datos del Cubicador: las automáticas (antes de borrar o reemplazar) y los avisos de cambio. Sin Three.js:
 * también lo usa la restauración general desde Ubicaciones.
 */
import { countData, parseCubicadorJson, toCubicadorJson, type CubicadorData } from '@gpsm/cubicador/data'
import { ref } from 'vue'
import type { CubicadorRepository, ImportMode } from '@/repositories/cubicador'

/** Sube al agregar o quitar buques o pozos: lo mira el aviso de copia de seguridad. */
export const cubicadorChanged = ref(0)
/** Sube al importar o restaurar datos: el Cubicador abierto vuelve a leerlos. */
export const cubicadorImported = ref(0)

export const COPIES_KEY = 'gpsm.cubicador.copies.v1'
export const MAX_COPIES = 10

export type CopyReason = 'deleteVessel' | 'deleteHold' | 'replace' | 'restore'

export interface AutoCopy {
  at: number
  reason: CopyReason
  /** Qué se borró, o el archivo que reemplazó los datos. */
  name: string
  json: string
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function listCopies(storage: Store = localStorage): AutoCopy[] {
  try {
    const saved = JSON.parse(storage.getItem(COPIES_KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/**
 * Guarda una copia (la más nueva primero). Si no hay lugar se descartan las más viejas; si ni sola entra, falla: no se
 * debe borrar nada sin copia.
 */
export function saveCopy(data: CubicadorData, reason: CopyReason, name: string, storage: Store = localStorage, now = Date.now()): void {
  if (!data.vessels.length) return
  const copies = [{ at: now, reason, name, json: toCubicadorJson(data) }, ...listCopies(storage)].slice(0, MAX_COPIES)
  for (;;) {
    try {
      storage.setItem(COPIES_KEY, JSON.stringify(copies))
      return
    } catch (err) {
      if (copies.length <= 1) throw err
      copies.pop()
    }
  }
}

export const copyData = (copy: AutoCopy): CubicadorData => parseCubicadorJson(copy.json)

/** Importa datos; al reemplazar, antes guarda una copia de los actuales. Devuelve lo que se agregó. */
export async function importCubicador(
  repo: CubicadorRepository,
  data: CubicadorData,
  mode: ImportMode,
  name: string,
  reason: CopyReason = 'replace',
): Promise<{ vessels: number; holds: number }> {
  if (mode === 'replace') saveCopy(await repo.exportData(), reason, name)
  const added = mode === 'replace' ? countData(data) : undefined
  const merged = await repo.importData(data, mode)
  cubicadorChanged.value++
  cubicadorImported.value++
  return added ?? merged
}
