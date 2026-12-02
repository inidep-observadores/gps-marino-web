import { createApp, watch } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { startPwaInstall } from './composables/usePwaInstall'
import { i18n } from './i18n'
import { startKeyboardInset } from './services/keyboardInset'
import { useAppUpdateStore } from './stores/appUpdate'
import { useDatabaseStore } from './stores/database'
import { useGpsStore } from './stores/gps'
import { useLayersStore } from './stores/layers'
import { useMapStore } from './stores/map'
import { useNavigationStore } from './stores/navigation'
import { usePrefsStore } from './stores/prefs'
import { useToastStore } from './stores/toast'
import { useTrackPlayerStore } from './stores/trackPlayer'
import { useTracksStore } from './stores/tracks'
import { useWaypointsStore } from './stores/waypoints'
import { useWindStore } from './stores/wind'
import './style.css'

// `beforeinstallprompt` puede dispararse apenas carga la página: se escucha antes de montar nada.
startPwaInstall()
// Teclado en pantalla: las hojas dejan subir los últimos campos por encima (iPhone no achica la página).
startKeyboardInset()

const app = createApp(App)
app.use(createPinia()).use(i18n)

const prefs = usePrefsStore()
watch(
  () => prefs.locale,
  (locale) => {
    i18n.global.locale.value = locale
    document.documentElement.lang = locale
    document.title = i18n.global.t('app.title')
  },
  { immediate: true },
)

// La base local se abre en paralelo al primer render; los stores esperan `database.ready()`.
const database = useDatabaseStore()
const navigation = useNavigationStore()
const waypoints = useWaypointsStore()
const gps = useGpsStore()
const mapStore = useMapStore()
const layers = useLayersStore()
const wind = useWindStore()
const tracks = useTracksStore()
const player = useTrackPlayerStore()
void database
  .open()
  .then(() => Promise.all([navigation.load(), waypoints.load(), mapStore.load(), layers.load(), wind.load(), tracks.load()]))
  .catch((e) => console.error('[db]', e))

// Los datos solo viven en el teléfono: se pide almacenamiento persistente para que el navegador no los borre al
// necesitar espacio (Safari en iPhone borra los datos de los sitios que no se usan en 7 días si no está instalada).
void (async () => {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    /* sin soporte: nada que hacer */
  }
})()

// Como la app Flutter, el GPS arranca solo al abrir... si el permiso ya estaba concedido (no se pide sin un gesto).
void gps.autoStart()

// Solo en desarrollo: acceso desde la consola y buque simulado (el navegador integrado no tiene GPS real).
if (import.meta.env.DEV) {
  void import('./services/simulatedGeo').then(({ createSimulatedSource }) => {
    ;(window as unknown as { __gpsm: unknown }).__gpsm = {
      database,
      gps,
      navigation,
      waypoints,
      map: mapStore,
      layers,
      wind,
      tracks,
      player,
      /** `__gpsm.simulate({ lat: -38, lon: -57.5, speedKn: 8, courseDeg: 135 })` → devuelve el control (`.set({...})`). */
      simulate(opts: Parameters<typeof createSimulatedSource>[0]) {
        const src = createSimulatedSource(opts)
        gps.useSource(src)
        return src
      },
    }
  })
}

app.mount('#app')

// Tras restaurar una copia la app se recarga: el aviso se muestra al volver
const restored = sessionStorage.getItem('gpsm.restored')
if (restored) {
  sessionStorage.removeItem('gpsm.restored')
  useToastStore().push(i18n.global.t(restored === 'done' ? 'backup.restored' : 'restore.nothingNew'), { tone: 'success', timeoutMs: 8000 })
}

// Busca versiones nuevas de la app y las instala sola cuando es seguro (solo con service worker: producción).
if (import.meta.env.PROD) useAppUpdateStore().start()
