<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Eye, EyeOff, Pin, RotateCcw } from '@lucide/vue'
import { GEOMETRY_TYPES } from '@gpsm/cubicador'
import { useConfirm } from '@/composables/useConfirm'
import { formatNumber } from '@/i18n/numbers'
import type { HoldBlock } from '@/repositories/cubicador'
import { useCubicadorStore } from '@/stores/cubicador'

/** Piezas del pozo: elegir, ocultar en el visor, fijar y reiniciar el pozo. */
const emit = defineEmits<{ picked: [] }>()
const { t } = useI18n()
const store = useCubicadorStore()
const confirm = useConfirm()

const isHidden = (id: string) => store.hiddenIds.includes(id)
const hiddenCount = computed(() => store.blocks.filter((b) => isHidden(b.id)).length)
const volume = (b: HoldBlock) => `${formatNumber(GEOMETRY_TYPES[b.tipo_figura]?.calculateVolume(b) ?? 0, 2)} m³`

function pick(id: string) {
  store.blockId = id
  emit('picked')
}

async function reset() {
  const ok = await confirm({
    title: t('cubicador.resetHold.title'),
    message: t('cubicador.resetHold.message'),
    confirmLabel: t('cubicador.resetHold.confirm'),
    tone: 'danger',
  })
  if (ok) store.resetHold()
}
</script>

<template>
  <div class="flex flex-col gap-2 p-2.5">
    <div class="flex flex-wrap items-center gap-1.5">
      <p class="eyebrow mr-auto">{{ t('cubicador.pieces.title', { n: store.blocks.length }) }}</p>
      <button type="button" class="chip" :disabled="hiddenCount === 0" @click="store.showAll()">
        <Eye class="size-4" aria-hidden="true" />{{ t('cubicador.pieces.showAll') }}
      </button>
      <button type="button" class="chip" :disabled="hiddenCount === store.blocks.length" @click="store.hideAll()">
        <EyeOff class="size-4" aria-hidden="true" />{{ t('cubicador.pieces.hideAll') }}
      </button>
    </div>

    <p v-if="hiddenCount" class="text-xs text-caution">
      {{ t(store.modelMode === 'solidoFinal' ? 'cubicador.pieces.hiddenPreview' : 'cubicador.pieces.hiddenEdit', { n: hiddenCount }) }}
    </p>

    <p v-if="!store.blocks.length" class="text-caption py-3 text-center">{{ t('cubicador.pieces.none') }}</p>
    <ul v-else class="list shrink-0">
      <li v-for="b in store.blocks" :key="b.id" class="flex items-center" :class="{ 'bg-accent/12': b.id === store.blockId }">
        <button
          type="button"
          class="icon-btn ml-1"
          :aria-label="t(isHidden(b.id) ? 'cubicador.pieces.show' : 'cubicador.pieces.hide', { name: b.nombre })"
          :aria-pressed="isHidden(b.id)"
          @click="store.toggleHidden(b.id)"
        >
          <component :is="isHidden(b.id) ? EyeOff : Eye" class="size-4" />
        </button>
        <button
          type="button"
          class="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left text-sm"
          :aria-current="b.id === store.blockId ? 'true' : undefined"
          :class="{ 'opacity-45': isHidden(b.id) }"
          @click="pick(b.id)"
        >
          <span class="w-3 font-mono font-bold" :class="b.operacion === 'UNION' ? 'text-accent' : 'text-stop'">
            {{ b.operacion === 'UNION' ? '+' : '−' }}
          </span>
          <span class="min-w-0 flex-1 truncate font-medium">{{ b.nombre }}</span>
          <span class="numeric text-xs text-ink-muted">{{ volume(b) }}</span>
        </button>
        <button
          type="button"
          class="icon-btn mr-1"
          :class="{ 'text-caution': b.fijada }"
          :aria-label="t(b.fijada ? 'cubicador.pieces.unlock' : 'cubicador.pieces.lock', { name: b.nombre })"
          :aria-pressed="b.fijada"
          @click="store.toggleLock(b.id)"
        >
          <Pin class="size-4" :class="b.fijada ? 'fill-current' : 'rotate-45'" />
        </button>
      </li>
    </ul>

    <button type="button" class="btn-ghost self-start" @click="reset">
      <RotateCcw class="size-4" aria-hidden="true" />{{ t('cubicador.resetHold.title') }}
    </button>
  </div>
</template>
