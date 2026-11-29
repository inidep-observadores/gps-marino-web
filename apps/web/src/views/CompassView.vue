<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Compass, Info, Lock, Navigation, Target, X } from '@lucide/vue'
import { bearingDeg, cardinal16, signedAngle } from '@gpsm/shared'
import CompassRose, { type RoseMarker } from '@/components/compass/CompassRose.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import { useCompass } from '@/composables/useCompass'
import { useFormat } from '@/composables/useFormat'
import { useWakeLock } from '@/composables/useWakeLock'
import { useGpsStore } from '@/stores/gps'
import { useNavigationStore } from '@/stores/navigation'
import type { Status } from '@/types'

/**
 * Brújula magnética con el sensor del dispositivo: rumbo, nivel de burbuja, un rumbo fijado como referencia y, si el GPS
 * está activo, el rumbo al destino de la ruta y el rumbo sobre el fondo. El sensor solo se escucha con la vista a la vista.
 */
const { t } = useI18n()
const fmt = useFormat()
const gps = useGpsStore()
const navigation = useNavigationStore()
const compass = useCompass()
const { state, heading, tilt, accuracyDeg } = compass

const visible = ref(false)
function show() {
  visible.value = true
  compass.start()
}
function hide() {
  visible.value = false
  compass.stop()
}
const onVisibility = () => visible.value && (document.visibilityState === 'visible' ? compass.start() : compass.stop())
onActivated(show)
onDeactivated(hide)
onMounted(() => document.addEventListener('visibilitychange', onVisibility))
onUnmounted(() => document.removeEventListener('visibilitychange', onVisibility))

useWakeLock(computed(() => visible.value && state.value === 'active'))

const rounded = computed(() => (heading.value == null ? null : Math.round(heading.value) % 360))
const cardinal = computed(() => (rounded.value == null ? '' : cardinal16(rounded.value, t('units.west'))))

/** Rumbo fijado (marcación o rumbo a mantener). Se conserva mientras la app está abierta. */
const locked = ref<number | null>(null)
const toggleLock = () => {
  locked.value = locked.value == null ? rounded.value : null
}

const targetDeg = computed(() => (navigation.next && gps.current ? bearingDeg(gps.current, navigation.next) : null))
const markers = computed<RoseMarker[]>(() =>
  (
    [
      { id: 'locked', deg: locked.value },
      { id: 'target', deg: targetDeg.value },
      { id: 'course', deg: gps.courseDeg },
    ] as const
  ).flatMap((m) => (m.deg == null ? [] : [{ id: m.id, deg: m.deg }])),
)

/** Cuánto girar para quedar apuntando a `deg`. */
function turnTo(deg: number): string {
  if (rounded.value == null) return ''
  const d = Math.round(signedAngle(rounded.value, deg))
  if (d === 0) return t('compass.onBearing')
  return t(d > 0 ? 'compass.toStarboard' : 'compass.toPort', { n: Math.abs(d) })
}

const references = computed(() =>
  [
    { id: 'locked', icon: Lock, tone: 'text-caution', label: t('compass.locked'), deg: locked.value },
    { id: 'target', icon: Target, tone: 'text-go', label: t('compass.target'), deg: targetDeg.value },
    { id: 'course', icon: Navigation, tone: 'text-ink', label: t('compass.course'), deg: gps.courseDeg },
  ].flatMap((r) => (r.deg == null ? [] : [{ ...r, deg: r.deg }])),
)

const pill = computed<{ status: Status; label: string }>(() => {
  if (state.value === 'active') {
    if (tilt.value && tilt.value.total > 35) return { status: 'yellow', label: t('compass.status.tilted') }
    if (accuracyDeg.value != null && accuracyDeg.value > 20) return { status: 'yellow', label: t('compass.status.poor') }
    return { status: 'green', label: t('compass.status.active') }
  }
  if (state.value === 'unsupported') return { status: 'red', label: t('compass.status.unsupported') }
  if (state.value === 'denied') return { status: 'red', label: t('compass.status.denied') }
  return { status: 'none', label: t(state.value === 'permission' ? 'compass.status.permission' : 'compass.status.waiting') }
})

const roseLabel = computed(() => (rounded.value == null ? pill.value.label : `${t('compass.heading')}: ${fmt.bearing(rounded.value)} ${cardinal.value}`))
</script>

<template>
  <div class="dashboard mx-auto max-w-5xl">
    <h1 class="sr-only">{{ t('compass.title') }}</h1>

    <div class="dashboard-aside lg:col-span-7 short:col-span-full">
      <!-- Apaisado en el teléfono: la rosa a un lado y las lecturas y el botón al otro -->
      <section class="card card-reveal flex flex-col items-center gap-3 p-4 sm:p-5 short:grid short:grid-cols-[auto_minmax(0,1fr)] short:content-center short:justify-items-center short:gap-x-6">
        <div class="flex w-full items-center justify-between gap-2 short:col-start-2">
          <StatusPill :status="pill.status" :label="pill.label" />
          <span class="eyebrow">{{ t('compass.magnetic') }}</span>
        </div>

        <p class="flex items-baseline justify-center gap-3 font-mono short:col-start-2" data-testid="compass-heading">
          <strong class="text-6xl leading-none font-semibold tracking-tight tabular-nums sm:text-7xl">{{ fmt.bearing(rounded) }}</strong>
          <span class="w-14 text-2xl font-semibold text-accent">{{ cardinal }}</span>
        </p>

        <!-- La altura de la pantalla también limita: la rosa y el botón entran juntos -->
        <div class="aspect-square w-full max-w-[min(26rem,52dvh)] min-w-60 short:col-start-1 short:row-span-4 short:row-start-1 short:w-[calc(100dvh-7rem)] short:max-w-none short:min-w-0">
          <CompassRose :heading="heading" :markers="markers" :tilt="tilt" :label="roseLabel" />
        </div>

        <p v-if="state === 'unsupported'" class="max-w-sm text-center text-sm text-ink-muted short:col-start-2">{{ t('compass.unsupportedHelp') }}</p>
        <p v-else-if="state === 'denied'" class="max-w-sm text-center text-sm text-ink-muted short:col-start-2">{{ t('compass.deniedHelp') }}</p>

        <button v-if="state === 'permission' || state === 'denied'" type="button" class="btn-primary h-14 w-full max-w-sm text-base short:col-start-2" @click="compass.request()">
          <Compass class="size-5" aria-hidden="true" />{{ t('compass.enable') }}
        </button>
        <button v-else type="button" class="h-14 w-full max-w-sm text-base short:col-start-2" :class="locked == null ? 'btn-primary' : 'btn-secondary'" :disabled="locked == null && rounded == null" @click="toggleLock">
          <component :is="locked == null ? Lock : X" class="size-5" aria-hidden="true" />{{ t(locked == null ? 'compass.lock' : 'compass.unlock') }}
        </button>
      </section>
    </div>

    <div class="dashboard-main lg:col-span-5 short:col-span-full">
      <section v-if="references.length" class="card card-reveal flex flex-col gap-2.5 p-4">
        <div v-for="r in references" :key="r.id" class="readout flex-row items-center gap-3" :data-reference="r.id">
          <component :is="r.icon" class="size-5 shrink-0" :class="r.tone" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="readout-label">{{ r.label }}</span>
            <span class="readout-meta">{{ turnTo(r.deg) }}</span>
          </span>
          <span class="readout-value">{{ fmt.bearing(r.deg) }}</span>
        </div>
      </section>

      <section class="card card-reveal flex gap-3 p-4">
        <Info class="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div class="min-w-0 space-y-2 text-sm text-ink-muted">
          <h2 class="card-title">{{ t('compass.tips.title') }}</h2>
          <ul class="list-disc space-y-1 pl-4">
            <li>{{ t('compass.tips.flat') }}</li>
            <li>{{ t('compass.tips.metal') }}</li>
            <li>{{ t('compass.tips.calibrate') }}</li>
          </ul>
          <p class="font-semibold text-caution">{{ t('compass.tips.warning') }}</p>
        </div>
      </section>
    </div>
  </div>
</template>
