<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PartyPopper } from '@lucide/vue'
import { togglePacked } from '@gpsm/shared'
import { useSeaBagStore } from '@/stores/seaBag'
import CheckMark from './CheckMark.vue'

/** Último vistazo antes de cerrar el bolso: solo lo que faltaba al abrirlo, en grande. Lo marcado queda a la vista. */
defineEmits<{ done: [] }>()
const { t } = useI18n()
const bag = useSeaBagStore()

// Foto de lo pendiente al abrir: así un toque por error se puede deshacer
const ids = new Set(bag.items.filter((x) => !x.excluded && !x.packed).map((x) => x.id))
const rows = computed(() => bag.items.filter((x) => ids.has(x.id) && !x.excluded))
const left = computed(() => rows.value.filter((x) => !x.packed).length)
const tasks = computed(() => bag.tasks.filter((x) => x.moment === 'before' && !x.done).length)
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="display text-2xl" aria-live="polite">{{ left ? t('seabag.missing', left) : t('seabag.ready') }}</p>
    <p v-if="!left" class="flex items-center gap-2 text-sm text-go"><PartyPopper class="size-5" aria-hidden="true" />{{ t('seabag.lastLook.done') }}</p>
    <p v-if="tasks" class="text-caption">{{ t('seabag.lastLook.tasks', tasks) }}</p>
    <ul v-if="rows.length" class="list">
      <li v-for="item in rows" :key="item.id">
        <button type="button" role="checkbox" class="list-row min-h-16" :aria-checked="item.packed" @click="bag.apply((s) => togglePacked(s, item.id))">
          <CheckMark :checked="item.packed" />
          <span class="min-w-0 flex-1 text-base font-medium" :class="item.packed ? 'text-ink-subtle line-through' : 'text-ink'">{{ item.name }}</span>
          <span v-if="item.qty && item.qty !== '1'" class="numeric text-xs text-ink-muted">{{ item.qty }}</span>
        </button>
      </li>
    </ul>
    <button type="button" class="btn-secondary h-12" @click="$emit('done')">{{ t('common.close') }}</button>
  </div>
</template>
