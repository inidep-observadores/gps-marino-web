<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { supportsStretch, type ImageThemeId, type LevelMesh, type ScreenShape } from '@gpsm/cubicador'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useTheme } from '@/composables/useTheme'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'
import DimensionOverlay from './DimensionOverlay.vue'
import MeasurePanel from './MeasurePanel.vue'
import ViewerHelp from './ViewerHelp.vue'
import { createViewer, type CameraView, type LevelView, type Marker, type StretchLabel, type Viewer } from './viewer/engine'

/** Lienzo 3D con sus cotas, la medida en vivo al estirar, el panel de Medir y la ayuda. */
const props = defineProps<{ level: LevelView }>()
const emit = defineEmits<{ solid: [LevelMesh | null] }>()
const { t, locale } = useI18n()
const store = useCubicadorStore()
const { prefs } = useCubicadorPrefsStore()
const { resolved } = useTheme()
const touch = useMediaQuery('(pointer: coarse)')

const container = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const shapes = shallowRef<ScreenShape[]>([])
const markers = shallowRef<Marker[]>([])
const stretchLabel = shallowRef<StretchLabel | null>(null)
const measurePending = ref(false)
const failed = ref(false)
let viewer: Viewer | null = null

const formatLength = (meters: number) => `${formatNumber(meters, 2)} ${t('units.m')}`

const stretchText = computed(() => {
  const label = stretchLabel.value
  const figure = store.block?.tipo_figura
  return label && figure ? `${t(`cubicador.params.${figure}.${label.param}`)}: ${formatLength(label.value)}` : ''
})

const stretchHint = computed(() => {
  if (store.transformMode !== 'stretch' || store.modelMode !== 'edicion' || store.measureMode) return ''
  if (!store.block) return t('cubicador.stretch.pick')
  if (store.block.fijada) return t('cubicador.stretch.locked')
  return supportsStretch(store.block) ? '' : t('cubicador.stretch.unsupported')
})

onMounted(() => {
  try {
    viewer = createViewer(container.value!, canvas.value!, {
      store,
      showDimensions: () => prefs.showDimensions,
      isTouch: () => touch.value,
      formatLength,
      onOverlay: (s, m) => {
        if (s.length || shapes.value.length) shapes.value = s
        if (m.length || markers.value.length) markers.value = m
      },
      onStretchLabel: (label) => (stretchLabel.value = label),
      onMeasurePending: (pending) => (measurePending.value = pending),
      onSolid: (mesh) => emit('solid', mesh),
    })
    viewer.setLevel(props.level)
    viewer.setGridVisible(store.showGrid)
  } catch (err) {
    console.error('Cubicador: no se pudo iniciar el visor 3D', err)
    failed.value = true
  }
})
onBeforeUnmount(() => viewer?.dispose())
onActivated(() => viewer?.requestRender())

watch(() => props.level, (level) => viewer?.setLevel(level))
watch(() => store.blocks, () => viewer?.refresh(), { deep: true })
watch(
  () => [store.blockId, store.hiddenIds, store.viewMode, store.modelMode, store.transformMode],
  () => viewer?.refresh(),
)
watch(() => store.measureMode, () => {
  viewer?.resetMeasure()
  viewer?.refresh() // el gizmo y los tiradores no se usan mientras se mide
})
watch(() => store.holdId, () => viewer?.resetMeasure())
watch(() => [prefs.showDimensions, store.measureAxis, locale.value], () => viewer?.requestRender())
watch(() => store.dimensions, () => viewer?.requestRender(), { deep: true })
watch(() => store.showGrid, (visible) => viewer?.setGridVisible(visible))
// El atributo del tema se aplica antes de leer los colores
watch(resolved, () => nextTick(() => {
  viewer?.recolor()
  viewer?.setGridVisible(store.showGrid)
}))

defineExpose({
  setView: (view: CameraView) => viewer?.setView(view),
  snapshot: (theme: ImageThemeId, include: { grid: boolean; axes: boolean }) => viewer?.snapshot(theme, include) ?? null,
  /** Esc: primero descarta el punto marcado. */
  cancelMeasurePoint: () => {
    if (!viewer?.hasMeasureStart()) return false
    viewer.resetMeasure()
    return true
  },
})
</script>

<template>
  <div ref="container" class="relative size-full overflow-hidden">
    <!-- touch-none: los gestos son del visor, no de la página -->
    <canvas ref="canvas" class="block size-full cursor-grab touch-none outline-none active:cursor-grabbing" :aria-label="t('cubicador.viewer')"></canvas>
    <p v-if="failed" class="absolute inset-0 grid place-items-center p-6 text-center text-sm text-stop">{{ t('cubicador.noWebgl') }}</p>
    <DimensionOverlay :shapes="shapes" :markers="markers" />
    <ViewerHelp class="absolute top-2 left-2 z-10 max-md:hidden short:hidden" />

    <MeasurePanel
      v-if="store.measureMode"
      :pending="measurePending"
      :format-length="formatLength"
      class="absolute inset-x-2 bottom-2 z-10 md:inset-x-auto md:top-2 md:right-2 md:bottom-auto md:w-80"
    />

    <div
      v-if="stretchLabel && stretchText"
      class="map-chip pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full font-mono"
      :style="{ left: `${stretchLabel.x}px`, top: `${stretchLabel.y - 14}px` }"
    >
      {{ stretchText }}
    </div>
    <p v-else-if="stretchHint" class="card pointer-events-none absolute bottom-2 left-1/2 z-10 w-max max-w-[90%] -translate-x-1/2 px-3 py-1.5 text-center text-sm">
      {{ stretchHint }}
    </p>
  </div>
</template>
