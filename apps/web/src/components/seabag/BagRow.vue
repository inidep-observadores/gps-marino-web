<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { EllipsisVertical, Plane } from '@lucide/vue'
import type { SeaBagItem } from '@gpsm/shared'
import CheckMark from './CheckMark.vue'

// Una sola unidad se sobreentiende: no se muestra, para no llenar la lista de "1"
/** Un elemento: tocar la fila lo marca como guardado; el botón de la derecha abre sus opciones. */
defineProps<{ item: SeaBagItem; flying: boolean }>()
defineEmits<{ toggle: []; options: [] }>()
const { t } = useI18n()
</script>

<template>
  <li class="flex items-stretch">
    <button type="button" role="checkbox" class="list-row min-h-14 min-w-0 flex-1 pr-1" :aria-checked="item.packed" @click="$emit('toggle')">
      <CheckMark :checked="item.packed" />
      <span class="flex min-w-0 flex-1 flex-col gap-1">
        <span class="text-sm font-medium" :class="item.packed ? 'text-ink-subtle line-through' : 'text-ink'">{{ item.name }}</span>
        <span v-if="(item.qty && item.qty !== '1') || item.provider || item.consult || item.custom" class="flex flex-wrap items-center gap-1.5 text-xs">
          <span v-if="item.qty && item.qty !== '1'" class="numeric rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-muted">{{ item.qty }}</span>
          <span v-if="item.consult" class="rounded-md bg-caution/15 px-1.5 py-0.5 font-semibold text-caution">{{ t('seabag.consult') }}</span>
          <span v-if="item.provider" class="rounded-md bg-accent/12 px-1.5 py-0.5 font-medium text-accent">{{ t(`seabag.providers.${item.provider}`) }}</span>
          <span v-if="item.custom" class="rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-muted">{{ t('seabag.own') }}</span>
        </span>
        <span v-if="flying && item.flight" class="flex items-center gap-1.5 text-xs font-medium text-caution">
          <Plane class="size-3.5 shrink-0" aria-hidden="true" />{{ t(`seabag.flightNote.${item.flight}`) }}
        </span>
        <span v-if="item.note" class="text-caption">{{ item.note }}</span>
      </span>
    </button>
    <button type="button" class="icon-btn mr-1 self-center" :aria-label="t('seabag.options', { name: item.name })" @click="$emit('options')">
      <EllipsisVertical class="size-5" />
    </button>
  </li>
</template>
