import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { cubicadorChanged } from '@/services/cubicadorBackup'
import { useDatabaseStore } from './database'
import { useUiStore } from './ui'

const BACKUP_KEY = 'backup.lastAt'
/** Días sin copia de seguridad a partir de los cuales se sugiere hacer una. */
export const BACKUP_REMINDER_DAYS = 7

/** Cuándo se hizo la última copia y si conviene hacer otra (los datos solo están en este dispositivo). */
export const useBackupStore = defineStore('backup', () => {
  const database = useDatabaseStore()
  const ui = useUiStore()
  const lastAt = ref<number | null>(null)
  /** Hay algo que perder: ubicaciones, derrotas, capas o buques. */
  const hasData = ref(false)

  async function refresh() {
    const repos = await database.ready()
    lastAt.value = await repos.settings.get<number | null>(BACKUP_KEY, null)
    hasData.value =
      (await repos.waypoints.count()) > 0 ||
      (await repos.tracks.list()).length > 0 ||
      (await repos.cubicador.vessels()).length > 0 ||
      (await repos.layers.list()).length > 0
  }

  async function mark() {
    lastAt.value = Date.now()
    await (await database.ready()).settings.set(BACKUP_KEY, lastAt.value)
  }

  const due = computed(() => hasData.value && (lastAt.value == null || Date.now() - lastAt.value > BACKUP_REMINDER_DAYS * 86_400_000))

  // Se vuelve a mirar al abrir o cerrar una hoja, al cambiar de pestaña y al cambiar los buques
  watch([() => ui.sheet, () => ui.view, cubicadorChanged], () => void refresh().catch(() => undefined))
  void refresh().catch(() => undefined)

  return { lastAt, hasData, due, refresh, mark }
})
