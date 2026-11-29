<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { Printer } from '@lucide/vue'
import { calibrationRows, calibrationTitle, PASOS_CM, type LevelMesh } from '@gpsm/cubicador'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'
import CalibrationTable from './CalibrationTable.vue'

/** Tabla de calibración del pozo, para imprimir o guardar como PDF desde el diálogo del sistema. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ geometry: LevelMesh | null }>()
const { t, locale } = useI18n()
const store = useCubicadorStore()
const { prefs } = useCubicadorPrefsStore()

const rows = computed(() => (open.value && props.geometry ? calibrationRows(props.geometry, prefs.calibrationStepCm, store.captureFactor) : []))
const vessel = computed(() => store.vessel?.name ?? '')
const hold = computed(() => store.hold?.name ?? '')
const factor = computed(() => `${formatNumber(store.captureFactor / 1000, 3)} t/m³`)
const heading = computed(() => `${vessel.value} · ${hold.value} · ${factor.value}`)

const details = computed(() => {
  const full = rows.value.at(-1)
  return [
    { label: t('cubicador.vessel'), value: vessel.value },
    { label: t('cubicador.hold'), value: hold.value },
    { label: t('cubicador.calibration.totalVolume'), value: full ? `${formatNumber(full.volume, 2)} m³` : '—' },
    { label: t('cubicador.calibration.totalHeight'), value: full ? `${formatNumber(full.height, 2)} ${t('units.m')}` : '—' },
    { label: t('cubicador.calibration.factor'), value: factor.value },
    { label: t('cubicador.calibration.date'), value: new Date().toLocaleDateString(locale.value) },
  ]
})

// Al imprimir, el título de la página es el nombre sugerido para el PDF
let originalTitle: string | null = null
const setTitle = () => {
  if (!open.value) return
  originalTitle ??= document.title
  document.title = calibrationTitle(vessel.value, hold.value)
}
const restoreTitle = () => {
  if (originalTitle !== null) document.title = originalTitle
  originalTitle = null
}
const print = () => window.print()

onMounted(() => {
  window.addEventListener('beforeprint', setTitle)
  window.addEventListener('afterprint', restoreTitle)
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeprint', setTitle)
  window.removeEventListener('afterprint', restoreTitle)
  restoreTitle()
})
</script>

<template>
  <BaseSheet v-model:open="open" :title="t('cubicador.calibration.title')" size="xl">
    <template v-if="open">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <label class="flex items-center gap-2 text-sm">
          {{ t('cubicador.calibration.every') }}
          <select v-model.number="prefs.calibrationStepCm" class="input w-auto">
            <option v-for="p in PASOS_CM" :key="p" :value="p">{{ p }} cm</option>
          </select>
        </label>
        <button type="button" class="btn-primary ml-auto" :disabled="!rows.length" @click="print">
          <Printer class="size-4" aria-hidden="true" />{{ t('cubicador.calibration.print') }}
        </button>
      </div>
      <div class="overflow-x-auto">
        <CalibrationTable :rows="rows" :details="details" :heading="heading" :approximate="!store.volumeIsReal" />
      </div>
    </template>
  </BaseSheet>

  <!-- Copia fuera de la aplicación: al imprimir solo queda esta hoja -->
  <Teleport v-if="open" to="body">
    <div class="print-sheet">
      <h1 class="mb-2 text-base font-bold">{{ t('cubicador.calibration.title') }}</h1>
      <CalibrationTable :rows="rows" :details="details" :heading="heading" :approximate="!store.volumeIsReal" />
    </div>
  </Teleport>
</template>
