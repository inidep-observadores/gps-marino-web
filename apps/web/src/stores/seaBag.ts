import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { emptySeaBag, parseSeaBag, seaBagItems, seaBagProgress, seaBagTasks, type SeaBagLang, type SeaBagState } from '@gpsm/shared'
import { useDatabaseStore } from './database'
import { useToastStore } from './toast'

/** Clave en `settings`: viaja con la cuenta y entra en la copia completa. */
export const SEA_BAG_KEY = 'tools.seaBag'

/** Bolso de marea: estado guardado y la lista resuelta en el idioma actual. Los cambios son funciones de `@gpsm/shared`. */
export const useSeaBagStore = defineStore('seaBag', () => {
  const { t, locale } = useI18n({ useScope: 'global' })
  const database = useDatabaseStore()

  const state = shallowRef<SeaBagState>(emptySeaBag())
  const loaded = ref(false)
  let loading: Promise<void> | null = null

  const lang = computed<SeaBagLang>(() => (locale.value.startsWith('en') ? 'en' : 'es'))
  const items = computed(() => seaBagItems(state.value, lang.value))
  const progress = computed(() => seaBagProgress(items.value))
  const tasks = computed(() => seaBagTasks(state.value, lang.value))

  function load(): Promise<void> {
    loading ??= database
      .ready()
      .then(async (repos) => {
        state.value = parseSeaBag(await repos.settings.get<unknown>(SEA_BAG_KEY, null))
        loaded.value = true
      })
      .catch(() => {
        loading = null
      })
    return loading
  }

  function apply(change: (current: SeaBagState) => SeaBagState) {
    const next = change(state.value)
    state.value = next
    database
      .ready()
      .then((repos) => repos.settings.set(SEA_BAG_KEY, next))
      .catch(() => useToastStore().push(t('seabag.saveError'), { tone: 'warning' }))
  }

  return { state, loaded, lang, items, progress, tasks, load, apply }
})
