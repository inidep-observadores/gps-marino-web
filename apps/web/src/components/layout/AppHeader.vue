<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CircleHelp, Settings2 } from '@lucide/vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import AppNav from '@/components/layout/AppNav.vue'
import { useBackupStore } from '@/stores/backup'
import { useUiStore } from '@/stores/ui'

const { t } = useI18n()
const ui = useUiStore()
const backup = useBackupStore()
</script>

<template>
  <header class="app-bar">
    <div class="app-container flex h-16 items-center gap-2 sm:gap-3 short:h-13">
      <div class="flex min-w-0 flex-1 items-center gap-2.5">
        <AppLogo class="size-8 shrink-0" />
        <span class="flex min-w-0 flex-col leading-none">
          <span class="truncate text-sm font-semibold tracking-tight">{{ t('app.title') }}</span>
          <span class="eyebrow mt-1 truncate text-[0.6rem] !tracking-[0.02em] md:max-lg:hidden">{{ t('app.tagline') }}</span>
        </span>
      </div>

      <AppNav variant="tabs" class="shrink-0" />

      <div class="flex shrink-0 items-center justify-end md:flex-1">
        <button
          type="button"
          class="icon-btn"
          :aria-label="t('manual.title')"
          :title="t('manual.title')"
          @click="ui.open('manual')"
        >
          <CircleHelp class="size-5" />
        </button>
        <button
          type="button"
          class="icon-btn relative"
          :aria-label="backup.due ? `${t('settings.title')}: ${t('backup.pending')}` : t('settings.title')"
          :title="backup.due ? t('backup.pending') : t('settings.title')"
          @click="ui.open('settings')"
        >
          <Settings2 class="size-[1.15rem]" />
          <!-- Aviso de copia pendiente (el texto va en la etiqueta del botón) -->
          <span v-if="backup.due" class="absolute top-2 right-2 size-2 rounded-full bg-caution" aria-hidden="true"></span>
        </button>
      </div>
    </div>
  </header>
</template>
