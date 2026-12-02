<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Compass, Info, Maximize, Share, Smartphone, WifiOff } from '@lucide/vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import { usePwaInstall } from '@/composables/usePwaInstall'

/**
 * Sugerencia de instalar la app. Las reglas de cuándo aparece y cuándo vuelve a aparecer están en `usePwaInstall`.
 * Cerrar con la X, el fondo o Escape cuenta como "Ahora no" (se vuelve a sugerir en 24 horas).
 */
const { t } = useI18n()
const { isOpen, isIos, iosBrowser, muted, setMuted, install, dismiss } = usePwaInstall()

const open = computed({
  get: () => isOpen.value,
  // Solo se llama cuando el usuario cierra la hoja; `install()` cierra tocando el estado directamente.
  set: (value: boolean) => {
    if (!value && isOpen.value) dismiss()
  },
})

const benefits = computed(() => [
  { icon: Smartphone, text: t('install.benefitHome') },
  { icon: Maximize, text: t('install.benefitFullscreen') },
  { icon: WifiOff, text: t('install.benefitOffline') },
])
</script>

<template>
  <BaseSheet v-model:open="open" :title="t('install.title')">
    <div class="flex flex-col gap-4">
      <p class="text-sm text-secondary">{{ t('install.description') }}</p>

      <!-- iOS no permite instalar desde código: se muestran los pasos (o cómo salir del navegador de otra app). -->
      <div v-if="isIos && iosBrowser === 'inApp'" class="panel-section">
        <h3 class="eyebrow flex items-center gap-2"><Compass class="size-4" aria-hidden="true" />{{ t('install.iosInAppTitle') }}</h3>
        <p class="text-sm">{{ t('install.iosInApp') }}</p>
      </div>
      <template v-else-if="isIos">
        <ol class="list">
          <li class="flex items-center gap-3 px-4 py-3 text-sm">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink">1</span>
            <span>
              {{ t('install.iosStep1Before') }} <Share class="inline size-4 align-text-bottom text-accent" aria-hidden="true" />
              <strong>{{ t('install.iosShare') }}</strong>
              {{ iosBrowser === 'safari' ? t('install.iosStep1After') : t('install.iosStep1AfterOther') }}
            </span>
          </li>
          <li class="flex items-center gap-3 px-4 py-3 text-sm">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink">2</span>
            <span>{{ t('install.iosStep2') }} <strong>{{ t('install.iosAdd') }}</strong> {{ t('install.iosAddHint') }}</span>
          </li>
          <li class="flex items-center gap-3 px-4 py-3 text-sm">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-ink">3</span>
            <span>{{ t('install.iosStep3') }}</span>
          </li>
        </ol>
        <p v-if="iosBrowser === 'other'" class="text-sm text-secondary">{{ t('install.iosOtherHint') }}</p>
      </template>
      <p v-if="isIos" class="flex gap-2 text-caption">
        <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{{ t('install.iosDataNote') }}</span>
      </p>
      <ul v-if="!isIos" class="list">
        <li v-for="b in benefits" :key="b.text" class="flex items-center gap-3 px-4 py-3 text-sm">
          <component :is="b.icon" class="size-5 shrink-0 text-accent" aria-hidden="true" />
          {{ b.text }}
        </li>
      </ul>

      <div class="flex flex-col gap-2">
        <button v-if="!isIos" type="button" class="btn-primary" @click="install()">{{ t('install.install') }}</button>
        <button type="button" :class="isIos ? 'btn-primary' : 'btn-secondary'" @click="dismiss()">
          {{ isIos ? t('install.understood') : t('install.notNow') }}
        </button>
      </div>

      <label class="flex min-h-11 items-center gap-3 text-sm text-secondary">
        <input type="checkbox" class="size-5 accent-[var(--ds-accent)]" :checked="muted" @change="setMuted(($event.target as HTMLInputElement).checked)" />
        {{ t('install.dontShowAgain') }}
      </label>
    </div>
  </BaseSheet>
</template>
