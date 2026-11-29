<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { IMAGE_THEMES, type ImageThemeId } from '@gpsm/cubicador'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'

/** Antes de guardar la imagen: qué incluir y con qué fondo. */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pick: [ImageThemeId] }>()
const { t } = useI18n()
const { prefs } = useCubicadorPrefsStore()

const OPTIONS: ImageThemeId[] = ['claro', 'oscuro']
</script>

<template>
  <BaseSheet v-model:open="open" :title="t('cubicador.image.title')">
    <div v-if="open" class="flex flex-col gap-4">
      <p class="text-sm">{{ t('cubicador.image.intro') }}</p>
      <fieldset class="panel-section">
        <legend class="eyebrow">{{ t('cubicador.image.include') }}</legend>
        <label class="flex min-h-10 items-center gap-3 text-sm">
          <input v-model="prefs.imageGrid" type="checkbox" class="size-5 accent-accent" />{{ t('cubicador.image.grid') }}
        </label>
        <label class="flex min-h-10 items-center gap-3 text-sm">
          <input v-model="prefs.imageAxes" type="checkbox" class="size-5 accent-accent" />{{ t('cubicador.image.axes') }}
        </label>
      </fieldset>
      <p class="text-sm">{{ t('cubicador.image.background') }}</p>
      <div class="grid grid-cols-2 gap-3">
        <button
          v-for="id in OPTIONS"
          :key="id"
          type="button"
          class="flex flex-col gap-2 rounded-2xl border border-line-strong p-2 transition hover:border-accent active:scale-95"
          @click="emit('pick', id)"
        >
          <!-- Muestra de los colores fijos de la imagen -->
          <span class="flex h-16 items-center justify-center rounded-lg border border-line" :style="{ background: IMAGE_THEMES[id].background }" aria-hidden="true">
            <span class="font-mono text-xs font-bold" :style="{ color: IMAGE_THEMES[id].dimensions.total }">{{ formatNumber(5, 2) }} {{ t('units.m') }}</span>
          </span>
          <span class="text-sm font-semibold">{{ t(`cubicador.image.${id}`) }}</span>
        </button>
      </div>
    </div>
  </BaseSheet>
</template>
