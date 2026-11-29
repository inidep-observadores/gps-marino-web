import { onScopeDispose, ref, shallowRef } from 'vue'
import { compassFix, screenTilt, smoothAngle, type OrientationReading } from '@gpsm/shared'

/**
 * Sensor magnético del dispositivo.
 * - `permission`: iOS exige pedirlo con un toque (`request()`).
 * - `waiting`: escuchando, sin lectura todavía.
 * - `unsupported`: no hay sensor (computadoras, algunas tabletas) o no llegó ninguna lectura útil.
 */
export type CompassState = 'idle' | 'permission' | 'denied' | 'waiting' | 'active' | 'unsupported'

/** Tiempo sin lecturas para dar por hecho que no hay sensor. */
const NO_SENSOR_AFTER_MS = 2500
/** Constante de tiempo del filtro: quita el temblor sin que la rosa se sienta pesada. */
const SMOOTHING_MS = 180

type PermissionRequester = { requestPermission?: () => Promise<'granted' | 'denied'> }

const screenAngle = (): number => screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0

export function useCompass() {
  const state = ref<CompassState>('idle')
  const heading = ref<number | null>(null)
  const accuracyDeg = ref<number | null>(null)
  const tilt = shallowRef<{ x: number; y: number; total: number } | null>(null)
  let listening = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastAt = 0

  function onOrientation(event: Event) {
    const e = event as DeviceOrientationEvent & OrientationReading
    // En Android `deviceorientation` es relativo y llega `deviceorientationabsolute` aparte
    const fix = compassFix(
      {
        alpha: e.alpha,
        beta: e.beta,
        gamma: e.gamma,
        absolute: e.absolute || event.type === 'deviceorientationabsolute',
        webkitCompassHeading: e.webkitCompassHeading,
        webkitCompassAccuracy: e.webkitCompassAccuracy,
      },
      screenAngle(),
    )
    if (!fix) return
    clearTimeout(timer)
    const now = performance.now()
    const weight = heading.value == null ? 1 : 1 - Math.exp(-(now - lastAt) / SMOOTHING_MS)
    lastAt = now
    heading.value = smoothAngle(heading.value ?? fix.heading, fix.heading, weight)
    accuracyDeg.value = fix.accuracyDeg
    tilt.value = e.beta == null || e.gamma == null ? null : screenTilt(e.beta, e.gamma, screenAngle())
    state.value = 'active'
  }

  function waitForReading() {
    clearTimeout(timer)
    state.value = 'waiting'
    timer = setTimeout(() => {
      if (state.value === 'waiting') state.value = 'unsupported'
    }, NO_SENSOR_AFTER_MS)
  }

  function listen() {
    if (listening) return
    listening = true
    window.addEventListener('deviceorientationabsolute', onOrientation)
    window.addEventListener('deviceorientation', onOrientation)
    waitForReading()
  }

  function stop() {
    clearTimeout(timer)
    if (listening) {
      window.removeEventListener('deviceorientationabsolute', onOrientation)
      window.removeEventListener('deviceorientation', onOrientation)
      listening = false
    }
    heading.value = null
    accuracyDeg.value = null
    tilt.value = null
    state.value = 'idle'
  }

  /**
   * Pide acceso a los sensores donde el navegador lo exige. iOS solo lo concede desde un toque: sin él la llamada falla
   * y queda `permission` (hay que mostrar un botón que llame a `request`). Otros navegadores responden sin preguntar.
   */
  async function request() {
    const api = window.DeviceOrientationEvent as unknown as PermissionRequester
    if (!api.requestPermission) return
    const fromButton = state.value === 'permission' || state.value === 'denied'
    try {
      const answer = await api.requestPermission()
      if (!listening) return
      if (answer !== 'granted') {
        clearTimeout(timer)
        state.value = 'denied'
      } else if (fromButton) waitForReading()
    } catch {
      if (!listening || state.value === 'active') return
      clearTimeout(timer)
      state.value = 'permission'
    }
  }

  function start() {
    if (listening) return
    if (!window.DeviceOrientationEvent) {
      state.value = 'unsupported'
      return
    }
    listen()
    void request()
  }

  onScopeDispose(stop)

  return { state, heading, accuracyDeg, tilt, start, stop, request }
}
