<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Compass, FlipHorizontal2, Grid3x3, ImageDown, Magnet, Move3d, MoveDiagonal, PencilRuler, RotateCw, Rows3, X } from '@lucide/vue'
import { EJES_ESPEJO, type Axis } from '@gpsm/cubicador'
import { useCubicadorStore, type TransformMode } from '@/stores/cubicador'
import type { CameraView } from './viewer/engine'

/**
 * Controles del visor, abajo y al alcance del pulgar. En Edición: mover / rotar / estirar, espejo e imán; en Vista previa:
 * nivel de carga e imagen. Siempre: medir, cámara y cuadrícula.
 */
defineProps<{ levelOpen: boolean }>()
const mirrorOpen = defineModel<boolean>('mirrorOpen', { required: true })
const emit = defineEmits<{ view: [CameraView]; level: []; image: [] }>()

const { t } = useI18n()
const store = useCubicadorStore()

const MODES: { id: TransformMode; icon: typeof Move3d }[] = [
  { id: 'translate', icon: Move3d },
  { id: 'rotate', icon: RotateCw },
  { id: 'stretch', icon: MoveDiagonal },
]
const VIEWS: CameraView[] = ['top', 'front', 'side']

function setMode(mode: TransformMode) {
  store.measureMode = false
  store.transformMode = mode
}

const mirrorBlocked = computed(() => {
  if (store.measureMode) return t('cubicador.mirror.measuring')
  if (store.modelMode !== 'edicion') return t('cubicador.mirror.onlyEdit')
  if (!store.block) return t('cubicador.mirror.pick')
  return store.block.fijada ? t('cubicador.mirror.locked') : ''
})

function mirror(axis: Axis) {
  if (!mirrorBlocked.value && store.block) store.mirrorBlock(store.block.id, axis)
}

defineExpose({ mirror, setMode })
</script>

<template>
  <div class="flex flex-col gap-1.5 border-t border-line bg-surface py-1.5">
    <div v-if="mirrorOpen && store.modelMode === 'edicion'" class="flex flex-wrap items-center justify-center gap-2 px-2.5">
      <span class="text-caption">{{ mirrorBlocked || t('cubicador.mirror.title') }}</span>
      <button v-for="e in EJES_ESPEJO" :key="e.axis" type="button" class="map-chip" :disabled="!!mirrorBlocked" @click="mirror(e.axis)">
        <strong class="font-mono" :style="{ color: `var(--ds-cube-axis-${e.axis})` }">{{ e.label }}</strong>
        {{ t(`cubicador.axis.${e.axis}`) }}
      </button>
      <button type="button" class="icon-btn" :aria-label="t('common.close')" @click="mirrorOpen = false"><X class="size-4" /></button>
    </div>

    <div class="chip-strip">
      <div class="chip-strip-inner">
        <template v-if="store.modelMode === 'solidoFinal'">
          <button type="button" class="map-chip" :aria-pressed="levelOpen" @click="emit('level')">
            <Rows3 class="size-4" aria-hidden="true" />{{ t('cubicador.level.title') }}
          </button>
          <button type="button" class="map-chip" @click="emit('image')">
            <ImageDown class="size-4" aria-hidden="true" />{{ t('cubicador.image.button') }}
          </button>
        </template>
        <button
          v-for="m in store.modelMode === 'edicion' ? MODES : []"
          :key="m.id"
          type="button"
          class="map-chip"
          :aria-pressed="!store.measureMode && store.transformMode === m.id"
          @click="setMode(m.id)"
        >
          <component :is="m.icon" class="size-4" aria-hidden="true" />{{ t(`cubicador.tools.${m.id}`) }}
        </button>
        <button
          v-if="store.modelMode === 'edicion'"
          type="button"
          class="map-chip"
          :aria-pressed="mirrorOpen"
          :aria-expanded="mirrorOpen"
          @click="mirrorOpen = !mirrorOpen"
        >
          <FlipHorizontal2 class="size-4" aria-hidden="true" />{{ t('cubicador.tools.mirror') }}
        </button>
        <button type="button" class="map-chip" :aria-pressed="store.measureMode" @click="store.toggleMeasureMode()">
          <PencilRuler class="size-4" aria-hidden="true" />{{ t('cubicador.tools.measure') }}
        </button>
        <button type="button" class="map-chip" @click="emit('view', 'home')">
          <Compass class="size-4" aria-hidden="true" />{{ t('cubicador.tools.home') }}
        </button>
        <button v-for="v in VIEWS" :key="v" type="button" class="map-chip" @click="emit('view', v)">{{ t(`cubicador.views.${v}`) }}</button>
        <button v-if="store.modelMode === 'edicion'" type="button" class="map-chip" :aria-pressed="store.snapToGrid" @click="store.snapToGrid = !store.snapToGrid">
          <Magnet class="size-4" aria-hidden="true" />{{ t('cubicador.tools.snap') }}
        </button>
        <button type="button" class="map-chip" :aria-pressed="store.showGrid" @click="store.showGrid = !store.showGrid">
          <Grid3x3 class="size-4" aria-hidden="true" />{{ t('cubicador.tools.grid') }}
        </button>
      </div>
    </div>
  </div>
</template>
