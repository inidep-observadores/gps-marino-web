<script setup lang="ts">
import type { ScreenShape } from '@gpsm/cubicador'
import type { Marker } from './viewer/engine'

/** Cotas dibujadas sobre el visor: siempre se leen de frente y no tapan los toques. */
defineProps<{ shapes: ScreenShape[]; markers: Marker[] }>()

const TOKEN = { total: 'total', parcial: 'partial', manual: 'manual' } as const
const color = (kind: ScreenShape['kind']) => `var(--ds-cube-dim-${TOKEN[kind]})`
</script>

<template>
  <svg class="pointer-events-none absolute inset-0 size-full overflow-hidden" aria-hidden="true">
    <g v-for="(s, i) in shapes" :key="i" :style="{ color: color(s.kind) }">
      <line
        v-for="([p, q], j) in s.ext"
        :key="j"
        :x1="p.x"
        :y1="p.y"
        :x2="q.x"
        :y2="q.y"
        stroke="currentColor"
        stroke-width="1"
        stroke-opacity="0.45"
        :stroke-dasharray="s.kind === 'manual' ? '4 3' : undefined"
      />
      <line :x1="s.a.x" :y1="s.a.y" :x2="s.b.x" :y2="s.b.y" stroke="currentColor" stroke-width="1.3" />
      <polygon v-for="(points, j) in s.arrows" :key="'a' + j" :points="points" fill="currentColor" />
    </g>
    <!-- Los textos van encima de todas las líneas -->
    <text
      v-for="(s, i) in shapes"
      :key="'t' + i"
      :x="s.label.x"
      :y="s.label.y"
      :style="{ fill: color(s.kind), stroke: 'var(--ds-cube-bg)' }"
      stroke-width="4"
      stroke-linejoin="round"
      paint-order="stroke"
      text-anchor="middle"
      dominant-baseline="central"
      class="font-mono font-bold"
      :font-size="s.kind === 'parcial' ? 11 : 13"
    >
      {{ s.label.text }}
    </text>
    <circle
      v-for="(m, i) in markers"
      :key="'m' + i"
      :cx="m.x"
      :cy="m.y"
      :r="m.type === 'superficie' ? 4 : 6"
      fill="none"
      style="stroke: var(--ds-cube-edge-selected)"
      stroke-width="2"
    />
  </svg>
</template>
