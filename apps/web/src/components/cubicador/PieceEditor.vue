<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Pin, PinOff, RotateCw, Trash2 } from '@lucide/vue'
import { EJES_ESPEJO, GEOMETRY_TYPES, type Operation } from '@gpsm/cubicador'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import DecimalInput from './DecimalInput.vue'
import FigureDiagram from './FigureDiagram.vue'

/** Pieza elegida: nombre, rol, medidas, ubicación, giro, cálculo y acciones. */
const emit = defineEmits<{ delete: [] }>()
const { t } = useI18n()
const store = useCubicadorStore()

const block = computed(() => store.block)
const def = computed(() => (block.value ? GEOMETRY_TYPES[block.value.tipo_figura] : null))

const operation = computed({
  get: () => block.value?.operacion ?? 'UNION',
  set: (value: Operation) => block.value && store.setOperation(block.value.id, value),
})
const operations = computed(() => [
  { value: 'UNION' as const, label: t('cubicador.edit.add') },
  { value: 'SUBSTRACCION' as const, label: t('cubicador.edit.subtract') },
])

const POSITION = [
  { key: 'pos_x', axis: 'x' },
  { key: 'pos_y', axis: 'y' },
  { key: 'pos_z', axis: 'z' },
] as const
const ROTATION = [
  { key: 'rot_x', axis: 'x' },
  { key: 'rot_y', axis: 'y' },
  { key: 'rot_z', axis: 'z' },
] as const

type RotationKey = (typeof ROTATION)[number]['key']

const degrees = (key: RotationKey) => Math.round((((block.value?.[key] ?? 0) * 180) / Math.PI) * 10000) / 10000
const radians = (deg: number) => (deg * Math.PI) / 180

const rotate90 = (key: RotationKey) => block.value && store.setValues(block.value.id, { [key]: radians((degrees(key) + 90) % 360) })
const resetRotation = () => block.value && store.setValues(block.value.id, { rot_x: 0, rot_y: 0, rot_z: 0 })

const explanation = computed(() => (block.value && def.value ? def.value.explainCalculation(block.value, (v) => formatNumber(v, 2)) : ''))
const volume = computed(() => (block.value && def.value ? formatNumber(def.value.calculateVolume(block.value), 2) : ''))
</script>

<template>
  <p v-if="!block || !def" class="text-caption p-6 text-center">{{ t('cubicador.edit.none') }}</p>
  <div v-else :key="block.id" class="flex flex-col gap-3 p-2.5">
    <div class="flex flex-col gap-2">
      <label class="field-label" for="cube-piece-name">{{ t(`cubicador.figure.${block.tipo_figura}.name`) }}</label>
      <input id="cube-piece-name" class="input" type="text" :value="block.nombre" @input="store.rename(block.id, ($event.target as HTMLInputElement).value)" />
      <SegmentedControl v-model="operation" :options="operations" :label="t('cubicador.edit.role')" />
    </div>

    <p v-if="block.fijada" class="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-caution">
      <Pin class="size-4 shrink-0" aria-hidden="true" />{{ t('cubicador.edit.locked') }}
    </p>

    <section class="panel-section">
      <h3 class="eyebrow">{{ t('cubicador.edit.measures') }} ({{ t('units.m') }})</h3>
      <div v-for="p in def.params" :key="p.key" class="flex flex-col gap-1">
        <span class="field-label">{{ t(`cubicador.params.${block.tipo_figura}.${p.key}`) }}</span>
        <DecimalInput
          stepper
          :label="t(`cubicador.params.${block.tipo_figura}.${p.key}`)"
          :min="p.min"
          :step="p.step"
          :disabled="block.fijada"
          :model-value="block[p.key] ?? 0"
          @update:model-value="store.setValue(block.id, p.key, $event)"
        />
      </div>
      <FigureDiagram :figure="block.tipo_figura" />
    </section>

    <section class="panel-section">
      <h3 class="eyebrow">{{ t('cubicador.edit.position') }} ({{ t('units.m') }})</h3>
      <div class="grid grid-cols-3 gap-2">
        <div v-for="p in POSITION" :key="p.key" class="flex min-w-0 flex-col gap-1">
          <span class="field-label truncate text-center">{{ t(`cubicador.axis.${p.axis}`) }}</span>
          <DecimalInput :label="t(`cubicador.axis.${p.axis}`)" :step="0.05" :disabled="block.fijada" :model-value="block[p.key]" @update:model-value="store.setValue(block.id, p.key, $event)" />
        </div>
      </div>
    </section>

    <section class="panel-section">
      <h3 class="eyebrow">{{ t('cubicador.edit.rotation') }} (°)</h3>
      <div class="grid grid-cols-3 gap-2">
        <div v-for="p in ROTATION" :key="p.key" class="flex min-w-0 flex-col gap-1">
          <span class="field-label truncate text-center">{{ t(`cubicador.axis.${p.axis}`) }}</span>
          <DecimalInput
            :label="`${t('cubicador.edit.rotation')} ${t(`cubicador.axis.${p.axis}`)}`"
            :step="15"
            :disabled="block.fijada"
            :model-value="degrees(p.key)"
            @update:model-value="store.setValue(block.id, p.key, radians($event))"
          />
        </div>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="chip" :disabled="block.fijada" @click="rotate90('rot_y')">
          <RotateCw class="size-4" aria-hidden="true" />{{ t('cubicador.edit.rotateFloor') }}
        </button>
        <button type="button" class="chip" :disabled="block.fijada" @click="rotate90('rot_x')">
          <RotateCw class="size-4" aria-hidden="true" />{{ t('cubicador.edit.rotateFront') }}
        </button>
        <button type="button" class="chip" :disabled="block.fijada" @click="resetRotation">0°</button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="field-label">{{ t('cubicador.mirror.title') }}</span>
        <button v-for="e in EJES_ESPEJO" :key="e.axis" type="button" class="chip" :disabled="block.fijada" @click="store.mirrorBlock(block.id, e.axis)">
          <strong class="font-mono" :style="{ color: `var(--ds-cube-axis-${e.axis})` }">{{ e.label }}</strong>
          {{ t(`cubicador.axis.${e.axis}`) }}
        </button>
      </div>
    </section>

    <section class="panel-section">
      <h3 class="eyebrow">{{ t('cubicador.edit.volume') }}</h3>
      <p class="numeric text-xs text-ink-muted">{{ def.formula }}</p>
      <p class="numeric text-xs break-words">{{ explanation }}</p>
      <p class="numeric text-right text-xl font-semibold">{{ volume }} m³</p>
    </section>

    <div class="grid grid-cols-3 gap-2">
      <button type="button" class="btn-secondary px-2" @click="store.toggleLock(block.id)">
        <component :is="block.fijada ? PinOff : Pin" class="size-4" aria-hidden="true" />{{ t(block.fijada ? 'cubicador.edit.unlock' : 'cubicador.edit.lock') }}
      </button>
      <button type="button" class="btn-secondary px-2" @click="store.duplicateBlock(block.id)">
        <Copy class="size-4" aria-hidden="true" />{{ t('cubicador.edit.duplicate') }}
      </button>
      <button type="button" class="btn-secondary px-2 text-stop" @click="emit('delete')">
        <Trash2 class="size-4" aria-hidden="true" />{{ t('cubicador.edit.delete') }}
      </button>
    </div>
  </div>
</template>
