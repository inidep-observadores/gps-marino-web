<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from '@lucide/vue'
import { GEOMETRY_TYPES, type FigureType } from '@gpsm/cubicador'
import { useCubicadorStore } from '@/stores/cubicador'
import FigureDiagram from './FigureDiagram.vue'
import { CATEGORIES } from './figures'

/** Paleta de figuras: cada tarjeta se agrega a la escena como pieza que suma. */
const emit = defineEmits<{ added: [] }>()
const { t } = useI18n()
const store = useCubicadorStore()

const category = ref<(typeof CATEGORIES)[number]>('basic')
const figures = computed(() =>
  Object.values(GEOMETRY_TYPES).filter((d) => category.value === 'all' || d.category === category.value),
)

function add(figure: FigureType) {
  store.addBlock(figure)
  emit('added')
}
</script>

<template>
  <div class="@container flex flex-col gap-2.5 p-2.5">
    <div class="flex flex-wrap gap-1.5">
      <button v-for="c in CATEGORIES" :key="c" type="button" class="chip" :aria-pressed="category === c" @click="category = c">
        {{ t(`cubicador.category.${c}`) }}
      </button>
    </div>

    <ul class="grid grid-cols-2 gap-2 @md:grid-cols-3 @2xl:grid-cols-4">
      <li v-for="def in figures" :key="def.id" class="flex">
        <button
          type="button"
          class="flex w-full flex-col gap-1 rounded-2xl border border-line bg-surface p-2 text-left transition hover:border-accent active:scale-95"
          :title="t(`cubicador.figure.${def.id}.description`)"
          @click="add(def.id)"
        >
          <FigureDiagram :figure="def.id" />
          <span class="text-xs leading-tight font-semibold">{{ t(`cubicador.figure.${def.id}.name`) }}</span>
          <span class="numeric text-[0.65rem] text-ink-subtle">{{ def.formula }}</span>
          <span class="mt-auto flex items-center justify-center gap-1 rounded-lg bg-accent/12 py-1.5 text-xs font-semibold text-accent">
            <Plus class="size-3.5" aria-hidden="true" />{{ t('cubicador.pieces.add') }}
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
