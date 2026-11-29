<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Table2, X } from '@lucide/vue'
import { convertLevel, verticalRange, volumeBelow, type LevelMesh, type LevelReference } from '@gpsm/cubicador'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'
import DecimalInput from './DecimalInput.vue'
import VerticalSlider from './VerticalSlider.vue'

/** Nivel de carga: cuánto hay en el pozo según hasta dónde está lleno. `level` nulo = lleno. */
const level = defineModel<number | null>('level', { required: true })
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

const volume = computed(() => (props.geometry ? volumeBelow(props.geometry, range.value.min + height.value) : 0))
const full = computed(() => (props.geometry ? volumeBelow(props.geometry, range.value.max) : 0))
const share = computed(() => (full.value > 0 ? Math.round((volume.value / full.value) * 100) : 0))
const tons = computed(() => (volume.value * store.captureFactor) / 1000)
const inputLabel = computed(() => t(reference.value === 'fondo' ? 'cubicador.level.height' : 'cubicador.level.missing'))
const valueText = computed(() => `${formatNumber(shown.value, 2)} ${t('units.m')}, ${formatNumber(volume.value, 2)} m³`)

const setFromReference = (value: number) => (level.value = convertLevel(value, reference.value, depth.value))
</script>

<template>
  <div class="flex flex-col gap-2 p-2.5">
    <div class="flex items-center gap-2">
      <h3 class="eyebrow mr-auto">{{ t('cubicador.level.title') }}</h3>
      <button type="button" class="icon-btn" :aria-label="t('common.close')" @click="emit('close')"><X class="size-4" /></button>
    </div>

    <p v-if="!geometry" class="text-caption py-3">{{ t('cubicador.level.noSolid') }}</p>
    <template v-else>
      <SegmentedControl v-model="reference" :options="references" :label="t('cubicador.level.reference')" />

      <div class="flex gap-3">
        <VerticalSlider :model-value="height" :max="depth" :label="t('cubicador.level.title')" :value-text="valueText" class="my-2.5 min-h-36" @update:model-value="level = $event" />
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <dl class="flex flex-col gap-1.5" aria-live="polite">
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
            <span class="text-caption">{{ t('cubicador.level.of', { depth: `${formatNumber(depth, 2)} ${t('units.m')}` }) }}</span>
          </div>
        </div>
      </div>

      <p v-if="!store.volumeIsReal" class="text-xs text-caution">⚠ {{ t('cubicador.level.approximate') }}</p>
      <p v-else class="text-caption">{{ t('cubicador.level.flat') }}</p>

      <button type="button" class="btn-secondary" @click="emit('table')">
        <Table2 class="size-4" aria-hidden="true" />{{ t('cubicador.calibration.title') }}
      </button>
    </template>
  </div>
</template>
