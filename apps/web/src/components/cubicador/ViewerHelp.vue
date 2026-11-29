<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronDown, CircleHelp } from '@lucide/vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'

/** Ayuda plegable del visor: controles y orientación de los ejes. */
const { t } = useI18n()
const { prefs } = useCubicadorPrefsStore()
const touch = useMediaQuery('(pointer: coarse)')
</script>

<template>
  <div class="card max-w-64 text-xs">
    <button type="button" class="flex h-10 w-full items-center gap-2 px-3 font-semibold" :aria-expanded="prefs.viewerHelp" @click="prefs.viewerHelp = !prefs.viewerHelp">
      <CircleHelp class="size-4 text-accent" aria-hidden="true" />{{ t('cubicador.help.title') }}
      <ChevronDown class="ml-auto size-4 transition-transform" :class="{ '-rotate-90': !prefs.viewerHelp }" aria-hidden="true" />
    </button>
    <div v-if="prefs.viewerHelp" class="flex flex-col gap-1 border-t border-line px-3 py-2">
      <p class="text-ink-muted">{{ t(touch ? 'cubicador.help.touch' : 'cubicador.help.mouse') }}</p>
      <p v-for="axis in ['x', 'y', 'z'] as const" :key="axis" class="font-mono">
        <strong :style="{ color: `var(--ds-cube-axis-${axis})` }">{{ axis.toUpperCase() }}</strong> {{ t(`cubicador.help.${axis}`) }}
      </p>
    </div>
  </div>
</template>
