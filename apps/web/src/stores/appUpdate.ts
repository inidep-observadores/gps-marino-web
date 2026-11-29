import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import { i18n } from '@/i18n'
import { canApplyUpdate, UPDATE_CHECK_MS } from '@/logic/appUpdate'
import { unsavedWrites } from '@/services/unsavedWrites'
import { useToastStore } from './toast'
import { useTracksStore } from './tracks'
import { useUiStore } from './ui'

/**
 * Actualización automática de la app instalada: busca una versión nueva al abrir, cada hora, al volver a la app y al
 * recuperar la conexión. Cuando el service worker nuevo está listo, se instala solo (recarga) apenas es seguro; si se está
 * grabando una derrota o hay un formulario abierto, avisa y espera.
 */
export const useAppUpdateStore = defineStore('appUpdate', () => {
  const tracks = useTracksStore()
  const ui = useUiStore()
  const toast = useToastStore()

  /** Hay una versión nueva descargada, esperando para instalarse. */
  const waiting = ref(false)
  let apply: ((reload?: boolean) => Promise<void>) | null = null
  let notified = false

  const safe = computed(() => canApplyUpdate({ recording: !!tracks.recording, sheetOpen: ui.sheet != null, unsaved: unsavedWrites.value }))

  function tryApply() {
    if (!waiting.value || !apply) return
    if (safe.value) {
      void apply(true)
    } else if (!notified) {
      notified = true
      toast.push(i18n.global.t('update.pending'), { tone: 'info', timeoutMs: 9000 })
    }
  }
  watch([waiting, safe], tryApply)

  /** Registra el service worker (solo en producción: en desarrollo no hay). */
  function start() {
    if (!('serviceWorker' in navigator)) return
    apply = registerSW({
      immediate: true,
      onNeedRefresh: () => {
        waiting.value = true
      },
      onRegisteredSW(_url, reg) {
        if (!reg) return
        const check = () => {
          if (navigator.onLine) void reg.update().catch(() => undefined)
        }
        setInterval(check, UPDATE_CHECK_MS)
        window.addEventListener('online', check)
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
      },
    })
  }

  return { waiting, safe, start }
})
