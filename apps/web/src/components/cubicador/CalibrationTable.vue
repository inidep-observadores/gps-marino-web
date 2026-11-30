<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { CalibrationRow } from '@gpsm/cubicador'
import { formatNumber } from '@/i18n/numbers'

/** La hoja de calibración: en pantalla y, con los mismos datos, impresa. */
defineProps<{
  rows: CalibrationRow[]
  details: { label: string; value: string }[]
  heading: string
  approximate: boolean
}>()
const { t } = useI18n()
const n = (v: number) => formatNumber(v, 2)
</script>

<template>
  <div>
    <dl class="mb-3 grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs">
      <div v-for="d in details" :key="d.label" class="flex gap-1">
        <dt class="opacity-70">{{ d.label }}:</dt>
        <dd class="font-semibold">{{ d.value }}</dd>
      </div>
    </dl>
    <p class="mb-2 rounded border-2 border-current px-2 py-1.5 text-xs font-bold">{{ t('cubicador.calibration.horizontal') }}</p>
    <p v-if="approximate" class="mb-2 text-xs font-semibold">⚠ {{ t('cubicador.calibration.approximate') }}</p>

    <table class="calibration-table">
      <thead>
        <!-- Solo impreso: se repite en cada hoja, por si se separan -->
        <tr class="calibration-heading">
          <th colspan="5">{{ heading }} · {{ t('cubicador.calibration.horizontalShort') }}</th>
        </tr>
        <tr>
          <th>{{ t('cubicador.calibration.height') }} ({{ t('units.m') }})</th>
          <th>{{ t('cubicador.calibration.missing') }} ({{ t('units.m') }})</th>
          <th>{{ t('cubicador.calibration.volume') }} (m³)</th>
          <th>{{ t('cubicador.calibration.catch') }} (t)</th>
          <th>{{ t('cubicador.calibration.full') }} (%)</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(f, i) in rows" :key="i">
          <td class="font-bold">{{ n(f.height) }}</td>
          <td>{{ n(f.missing) }}</td>
          <td>{{ n(f.volume) }}</td>
          <td class="font-bold">{{ n(f.tons) }}</td>
          <td>{{ Math.round(f.percent) }}</td>
        </tr>
      </tbody>
    </table>
    <p class="mt-3 text-[11px] opacity-70">{{ t('cubicador.calibration.note') }}</p>
  </div>
</template>
