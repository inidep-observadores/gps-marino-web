<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FigureType } from '@gpsm/cubicador'
import { DIAGRAMS } from './figures'

defineProps<{ figure: FigureType }>()
const { t } = useI18n()
</script>

<template>
  <svg viewBox="0 0 160 100" class="h-20 w-full font-mono" aria-hidden="true">
    <path
      v-for="(s, i) in DIAGRAMS[figure].shapes"
      :key="i"
      :d="s.d"
      class="stroke-accent"
      :class="s.fill ? 'fill-accent/25' : 'fill-accent/8'"
      :stroke-dasharray="s.dashed ? '3 3' : undefined"
      :stroke-opacity="s.faint ? 0.5 : 1"
    />
    <text v-for="(l, i) in DIAGRAMS[figure].labels" :key="'t' + i" :x="l.x" :y="l.y" class="fill-ink text-[9px] font-bold">
      {{ l.key ? t(`cubicador.diagram.${l.key}`) : l.text }}
    </text>
  </svg>
</template>
