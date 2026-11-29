<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { polar, shortestRotation } from '@/logic/geometry'

/**
 * Rosa de compás: la carta gira bajo la línea de fe fija (arriba), como en un compás de a bordo. Lleva marcas cada 2°,
 * graduación cada 30°, los cardinales, marcas de rumbos de interés sobre el borde y, en el centro, un nivel de burbuja.
 */
export interface RoseMarker {
  id: 'locked' | 'target' | 'course'
  deg: number
}

const props = defineProps<{
  heading: number | null
  markers: RoseMarker[]
  tilt: { x: number; y: number; total: number } | null
  label: string
}>()

const { t } = useI18n()
const C = 200
const R = 172

// La rosa gira al revés que el rumbo, siempre por el camino corto
const rotation = ref(0)
watch(
  () => props.heading,
  (h) => {
    if (h != null) rotation.value = shortestRotation(rotation.value, -h)
  },
  { immediate: true },
)

const line = (deg: number, from: number, to: number) => {
  const a = polar(C, C, from, deg)
  const b = polar(C, C, to, deg)
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`
}
// Tres trazos en lugar de 180 elementos: mismo dibujo con mucho menos trabajo al girar
const degrees = Array.from({ length: 180 }, (_, i) => i * 2)
const minorTicks = degrees.filter((d) => d % 10).map((d) => line(d, R, R - 7)).join('')
const midTicks = degrees.filter((d) => d % 10 === 0 && d % 30).map((d) => line(d, R, R - 12)).join('')
const majorTicks = degrees.filter((d) => d % 30 === 0).map((d) => line(d, R, R - 17)).join('')
const numbers = Array.from({ length: 12 }, (_, i) => i * 30)

const cardinals = computed(() => {
  const w = t('units.west')
  return [
    { deg: 0, text: 'N' },
    { deg: 45, text: 'NE' },
    { deg: 90, text: 'E' },
    { deg: 135, text: 'SE' },
    { deg: 180, text: 'S' },
    { deg: 225, text: `S${w}` },
    { deg: 270, text: w },
    { deg: 315, text: `N${w}` },
  ]
})

// Burbuja: sube hacia el lado más alto, como en un nivel real; llega al borde a los 30°
const LEVEL_R = 54
const bubble = computed(() => {
  if (!props.tilt) return null
  const { x, y, total } = props.tilt
  const length = Math.hypot(x, y)
  const travel = Math.min(length / 30, 1) * (LEVEL_R - 13)
  const k = length ? travel / length : 0
  return { x: C - x * k, y: C - y * k, level: total <= 5 }
})
</script>

<template>
  <svg viewBox="0 0 400 400" class="size-full select-none" role="img" :aria-label="label">
    <!-- Bisel -->
    <circle :cx="C" :cy="C" r="196" class="fill-surface-2 stroke-line-strong" stroke-width="1.5" />
    <circle :cx="C" :cy="C" r="184" class="fill-surface stroke-line" stroke-width="1" />

    <g class="card-rose" :class="{ 'opacity-30': heading == null }" :style="{ transform: `rotate(${rotation}deg)` }">
      <path :d="minorTicks" class="stroke-ink-subtle" stroke-width="1" opacity="0.55" />
      <path :d="midTicks" class="stroke-ink-muted" stroke-width="1.4" />
      <path :d="majorTicks" class="stroke-ink" stroke-width="2.4" stroke-linecap="round" />

      <g v-for="n in numbers" :key="n" :transform="`rotate(${n} ${C} ${C})`">
        <text :x="C" :y="C - R + 33" text-anchor="middle" class="fill-ink-muted font-mono text-[13px] font-medium">{{ String(n).padStart(3, '0') }}</text>
      </g>
      <g v-for="c in cardinals" :key="c.deg" :transform="`rotate(${c.deg} ${C} ${C})`">
        <text
          :x="C"
          :y="c.deg % 90 ? C - 100 : C - 94"
          text-anchor="middle"
          class="font-mono"
          :class="[c.deg % 90 ? 'fill-ink-subtle text-[14px] font-semibold' : 'text-[30px] font-semibold', c.deg % 90 ? '' : c.deg === 0 ? 'fill-stop' : 'fill-ink']"
        >
          {{ c.text }}
        </text>
      </g>
      <!-- Punta de norte -->
      <path :d="`M${C} ${C - 86}L${C + 7} ${C - 70}L${C - 7} ${C - 70}Z`" class="fill-stop" />

      <!-- Rumbos de interés, sobre el borde: se distinguen por forma además del color -->
      <g v-for="m in markers" :key="m.id" :transform="`rotate(${m.deg} ${C} ${C})`" :data-marker="m.id">
        <path v-if="m.id === 'locked'" :d="`M${C} ${C - R + 2}L${C - 11} ${C - 193}H${C + 11}Z`" class="fill-caution stroke-surface" stroke-width="1.5" />
        <circle v-else-if="m.id === 'target'" :cx="C" :cy="C - 184" r="9" class="fill-go stroke-surface" stroke-width="2" />
        <path v-else :d="`M${C} ${C - 195}l9 11l-9 11l-9 -11Z`" class="fill-ink stroke-surface" stroke-width="1.5" />
      </g>
    </g>

    <!-- Nivel de burbuja -->
    <g aria-hidden="true">
      <circle :cx="C" :cy="C" :r="LEVEL_R" class="fill-surface-2 stroke-line-strong" stroke-width="1.5" />
      <circle :cx="C" :cy="C" r="15" class="fill-none stroke-line-strong" stroke-width="1.5" />
      <path :d="`M${C - LEVEL_R} ${C}H${C - 18}M${C + 18} ${C}H${C + LEVEL_R}M${C} ${C - LEVEL_R}V${C - 18}M${C} ${C + 18}V${C + LEVEL_R}`" class="stroke-line-strong" stroke-width="1" />
      <circle v-if="bubble" :cx="bubble.x" :cy="bubble.y" r="12" :class="bubble.level ? 'fill-go' : 'fill-caution'" opacity="0.9" data-testid="level-bubble" />
    </g>

    <!-- Línea de fe: hacia donde apunta el teléfono -->
    <path :d="`M${C} ${C - 152}L${C - 11} 3H${C + 11}Z`" class="fill-accent stroke-surface" stroke-width="2" stroke-linejoin="round" />
  </svg>
</template>

<style scoped>
.card-rose {
  transform-origin: 200px 200px;
}
</style>
