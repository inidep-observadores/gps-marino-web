<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2, X } from '@lucide/vue'
import { manualDimension, type Axis } from '@gpsm/cubicador'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useConfirm } from '@/composables/useConfirm'
import type { HoldDimension } from '@/repositories/cubicador'
import { useCubicadorStore } from '@/stores/cubicador'

/** Herramienta Medir: qué se mide y las cotas puestas a mano en el pozo. */
const props = defineProps<{ pending: boolean; formatLength: (m: number) => string }>()

const { t } = useI18n()
const store = useCubicadorStore()
const confirm = useConfirm()
const listOpen = ref(false)

// SegmentedControl no admite el valor vacío: 'direct' = distancia directa
const axis = computed({
  get: () => store.measureAxis || 'direct',
  set: (value: Axis | 'direct') => (store.measureAxis = value === 'direct' ? '' : value),
})
const options = computed(() => (['direct', 'x', 'y', 'z'] as const).map((value) => ({ value, label: t(`cubicador.axis.${value}`) })))
const value = (d: HoldDimension) => props.formatLength(manualDimension({ a: d.a, b: d.b, eje: d.axis }).value)

async function clearAll() {
  const ok = await confirm({
    title: t('cubicador.measure.clearTitle'),
    message: t('cubicador.measure.clearMessage'),
    confirmLabel: t('cubicador.measure.clear'),
    tone: 'danger',
  })
  if (ok) void store.clearDimensions()
}
</script>

<template>
  <div class="card flex flex-col gap-2 p-3">
    <div class="flex items-center gap-2">
      <p class="min-w-0 flex-1 text-sm" aria-live="polite">{{ t(pending ? 'cubicador.measure.second' : 'cubicador.measure.first') }}</p>
      <button v-if="store.dimensions.length" type="button" class="chip" :aria-expanded="listOpen" @click="listOpen = !listOpen">
        {{ t('cubicador.measure.list', { n: store.dimensions.length }) }}
      </button>
      <button type="button" class="icon-btn" :aria-label="t('cubicador.measure.exit')" :title="t('cubicador.measure.exit')" @click="store.measureMode = false">
        <X class="size-4" />
      </button>
    </div>

    <SegmentedControl v-model="axis" :options="options" :label="t('cubicador.measure.axis')" />

    <template v-if="listOpen && store.dimensions.length">
      <ul class="list max-h-40 overflow-y-auto">
        <li v-for="(d, i) in store.dimensions" :key="d.id" class="list-row">
          <span class="text-caption">{{ i + 1 }}. {{ t(`cubicador.axis.${d.axis || 'direct'}`) }}</span>
          <strong class="ml-auto font-mono">{{ value(d) }}</strong>
          <button type="button" class="icon-btn" :aria-label="t('cubicador.measure.delete', { n: i + 1 })" @click="store.removeDimension(d.id)">
            <Trash2 class="size-4" />
          </button>
        </li>
      </ul>
      <button v-if="store.dimensions.length > 1" type="button" class="btn-ghost" @click="clearAll">{{ t('cubicador.measure.clearAll') }}</button>
    </template>
  </div>
</template>
