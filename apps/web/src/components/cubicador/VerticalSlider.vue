<script setup lang="ts">
import { computed, ref } from 'vue'

/** Control vertical propio (el `range` vertical no se comporta igual en todos los navegadores). Arriba es más carga. */
const props = withDefaults(defineProps<{ modelValue: number; max: number; step?: number; label: string; valueText: string }>(), { step: 0.01 })
const emit = defineEmits<{ 'update:modelValue': [number] }>()

const track = ref<HTMLElement | null>(null)
const percent = computed(() => (props.max > 0 ? Math.min(100, Math.max(0, (props.modelValue / props.max) * 100)) : 0))

function set(value: number) {
  // Los extremos se pueden alcanzar aunque no caigan en un paso exacto
  const end = value >= props.max ? props.max : value <= 0 ? 0 : Math.round(value / props.step) * props.step
  emit('update:modelValue', Math.min(props.max, Math.max(0, end)))
}

function fromPointer(e: PointerEvent) {
  const r = track.value!.getBoundingClientRect()
  set(((r.bottom - e.clientY) / r.height) * props.max)
}

function onDown(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  track.value!.focus()
  track.value!.setPointerCapture(e.pointerId)
  fromPointer(e)
}

function onMove(e: PointerEvent) {
  if (track.value!.hasPointerCapture(e.pointerId)) fromPointer(e)
}

const KEYS: Record<string, number> = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.25, PageDown: -0.25 }

function onKey(e: KeyboardEvent) {
  let value: number
  if (e.key in KEYS) value = props.modelValue + KEYS[e.key]!
  else if (e.key === 'Home') value = 0
  else if (e.key === 'End') value = props.max
  else return
  e.preventDefault()
  e.stopPropagation()
  set(value)
}
</script>

<template>
  <div
    ref="track"
    role="slider"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="label"
    aria-valuemin="0"
    :aria-valuemax="Number(max.toFixed(2))"
    :aria-valuenow="Number(modelValue.toFixed(2))"
    :aria-valuetext="valueText"
    class="relative w-14 shrink-0 cursor-ns-resize touch-none rounded-xl outline-none select-none focus-visible:ring-4 focus-visible:ring-accent/30"
    @pointerdown="onDown"
    @pointermove="onMove"
    @keydown="onKey"
  >
    <div class="absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 overflow-hidden rounded-full border border-line-strong bg-surface-2">
      <div class="absolute inset-x-0 bottom-0 bg-accent/60" :style="{ height: `${percent}%` }"></div>
    </div>
    <div class="pointer-events-none absolute left-1/2 h-5 w-12 -translate-x-1/2 translate-y-1/2 rounded-lg border-2 border-surface bg-accent shadow-card" :style="{ bottom: `${percent}%` }"></div>
  </div>
</template>
