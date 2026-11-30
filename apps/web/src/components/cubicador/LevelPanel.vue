<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Minus, Plus, Table2, X } from '@lucide/vue'
import { MAX_TILT, cargoVolume, convertLevel, verticalRange, volumeBelow, type LevelMesh, type LevelReference } from '@gpsm/cubicador'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'
import DecimalInput from './DecimalInput.vue'
import VerticalSlider from './VerticalSlider.vue'

/**
 * Nivel de carga: cuánto hay en el pozo según hasta dónde está lleno. `level` es la altura del punto más alto de la carga
 * sobre el fondo (nulo = lleno) y `tilt` su inclinación a lo largo del buque: negativa, alta en popa; positiva, en proa.
 */
const level = defineModel<number | null>('level', { required: true })
const tilt = defineModel<number>('tilt', { required: true })
const props = defineProps<{ geometry: LevelMesh | null }>()
const emit = defineEmits<{ close: []; table: [] }>()
const { t } = useI18n()
const store = useCubicadorStore()
const { prefs } = useCubicadorPrefsStore()

const reference = computed({
  get: () => prefs.levelReference,
  set: (value: LevelReference) => (prefs.levelReference = value),
})
const references = computed(() => [
  { value: 'fondo' as const, label: t('cubicador.level.fromBottom') },
  { value: 'arriba' as const, label: t('cubicador.level.fromTop') },
])

const range = computed(() => (props.geometry ? verticalRange(props.geometry) : { min: 0, max: 0 }))
const depth = computed(() => range.value.max - range.value.min)
const height = computed(() => Math.min(level.value ?? depth.value, depth.value))
const round = (v: number) => Math.round(v * 100) / 100
const shown = computed(() => round(convertLevel(height.value, reference.value, depth.value)))

const volume = computed(() => (props.geometry ? cargoVolume(props.geometry, range.value.min + height.value, tilt.value) : 0))
const full = computed(() => (props.geometry ? volumeBelow(props.geometry, range.value.max) : 0))
const share = computed(() => (full.value > 0 ? Math.round((volume.value / full.value) * 100) : 0))
const tons = computed(() => (volume.value * store.captureFactor) / 1000)
const inputLabel = computed(() => t(reference.value === 'fondo' ? 'cubicador.level.height' : 'cubicador.level.missing'))
const valueText = computed(() => `${formatNumber(shown.value, 2)} ${t('units.m')}, ${formatNumber(volume.value, 2)} m³`)

const setFromReference = (value: number) => (level.value = convertLevel(value, reference.value, depth.value))

const setTilt = (value: number) => (tilt.value = Math.min(MAX_TILT, Math.max(-MAX_TILT, Math.round(value))))
const tiltShown = computed(() => `${tilt.value > 0 ? '+' : ''}${tilt.value}°`)
const tiltText = computed(() => (tilt.value ? t(tilt.value < 0 ? 'cubicador.level.tiltStern' : 'cubicador.level.tiltBow', { n: Math.abs(tilt.value) }) : t('cubicador.level.leveled')))
</script>

<template>
  <div class="flex flex-col gap-2 p-2.5">
    <!-- En el teléfono el título no se muestra: cada fila cuenta para que la inclinación entre sin desplazarse -->
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="eyebrow max-lg:sr-only lg:mr-auto">{{ t('cubicador.level.title') }}</h3>
      <SegmentedControl v-if="geometry" v-model="reference" :options="references" :label="t('cubicador.level.reference')" class="min-w-0 flex-1 lg:order-last lg:!w-full lg:flex-none" />
      <button type="button" class="icon-btn ml-auto lg:ml-0" :aria-label="t('common.close')" @click="emit('close')"><X class="size-4" /></button>
    </div>

    <p v-if="!geometry" class="text-caption py-3">{{ t('cubicador.level.noSolid') }}</p>
    <!-- Con el teléfono apaisado, en dos columnas: así la inclinación no queda escondida -->
    <div v-else class="flex flex-col gap-2 short:grid short:grid-cols-2 short:items-start short:gap-3">
      <div class="flex flex-col gap-2">
      <div class="flex gap-3">
        <VerticalSlider :model-value="height" :max="depth" :label="t('cubicador.level.title')" :value-text="valueText" class="my-2.5 min-h-28" @update:model-value="level = $event" />
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <dl class="grid grid-cols-2 items-start gap-2 short:grid-cols-1 short:gap-1" aria-live="polite">
            <div>
              <dt class="field-label">{{ t('cubicador.level.catch') }}</dt>
              <dd class="numeric text-2xl font-semibold text-accent" data-testid="cubicador-level-tons">{{ formatNumber(tons, 2) }} t</dd>
            </div>
            <div>
              <dt class="field-label">{{ t('cubicador.level.volume') }}</dt>
              <dd class="numeric text-lg font-semibold">{{ formatNumber(volume, 2) }} m³ <span class="text-xs font-normal text-ink-muted">{{ share }} %</span></dd>
            </div>
          </dl>
          <div class="flex flex-col gap-1">
            <span class="field-label">{{ inputLabel }} ({{ t('units.m') }})</span>
            <DecimalInput stepper :label="inputLabel" :min="0" :step="0.05" :model-value="shown" @update:model-value="setFromReference" />
            <span class="text-caption">
              {{ tilt ? t(tilt < 0 ? 'cubicador.level.peakStern' : 'cubicador.level.peakBow') : t('cubicador.level.of', { depth: `${formatNumber(depth, 2)} ${t('units.m')}` }) }}
            </span>
          </div>
        </div>
      </div>
      </div>

      <div class="flex flex-col gap-2">
        <!-- Inclinación de la carga: el extremo más alto es el del lado del control -->
        <div class="flex flex-col gap-1 border-t border-line pt-2 short:border-t-0 short:pt-0">
          <div class="flex items-center gap-2">
            <label for="cargo-tilt" class="field-label mr-auto">{{ t('cubicador.level.tilt') }}: <strong class="numeric text-base text-accent" data-testid="cubicador-tilt">{{ tiltShown }}</strong></label>
            <button type="button" class="btn-ghost" :disabled="!tilt" @click="setTilt(0)">{{ t('cubicador.level.reset') }}</button>
          </div>
          <div class="flex items-center gap-1">
            <button type="button" class="icon-btn shrink-0" :aria-label="t('cubicador.level.moreStern')" :title="t('cubicador.level.moreStern')" :disabled="tilt <= -MAX_TILT" @click="setTilt(tilt - 1)"><Minus class="size-4" /></button>
            <input
              id="cargo-tilt"
              type="range"
              class="wind-slider h-11 min-w-0 flex-1 cursor-ew-resize"
              :min="-MAX_TILT"
              :max="MAX_TILT"
              step="1"
              :value="tilt"
              :aria-valuetext="tiltText"
              @input="setTilt(Number(($event.target as HTMLInputElement).value))"
            />
            <button type="button" class="icon-btn shrink-0" :aria-label="t('cubicador.level.moreBow')" :title="t('cubicador.level.moreBow')" :disabled="tilt >= MAX_TILT" @click="setTilt(tilt + 1)"><Plus class="size-4" /></button>
          </div>
          <div class="text-caption flex justify-between">
            <span :class="{ 'font-semibold text-accent': tilt < 0 }">{{ t('cubicador.level.highStern') }}</span>
            <span :class="{ 'font-semibold text-accent': tilt > 0 }">{{ t('cubicador.level.highBow') }}</span>
          </div>
        </div>

        <p v-if="!store.volumeIsReal" class="text-xs text-caution">⚠ {{ t('cubicador.level.approximate') }}</p>
        <p v-else class="text-caption">{{ t(tilt ? 'cubicador.level.surface' : 'cubicador.level.flat') }}</p>

        <button type="button" class="btn-secondary" @click="emit('table')">
          <Table2 class="size-4" aria-hidden="true" />{{ t('cubicador.calibration.title') }}
        </button>
      </div>
    </div>
  </div>
</template>
