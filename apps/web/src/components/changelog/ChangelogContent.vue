<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { changelogForApp } from '@/logic/changelogText'
import { manualHtml } from '@/logic/manualHtml'
// El mismo archivo que se mantiene en la raíz del repositorio
import source from '../../../../../CHANGELOG.md?raw'

/** Historial de versiones (como el manual, solo en español). */
const { t, locale } = useI18n()
// Sin título ni la nota sobre el versionado; «## [0.11.0] - 2026-11-30» se muestra como «0.11.0 · 30/11/2026»
const html = computed(() => manualHtml(changelogForApp(source)))
</script>

<template>
  <div class="flex flex-col gap-3">
    <p v-if="locale !== 'es'" class="text-caption">{{ t('manual.spanishOnly') }}</p>
    <!-- Texto propio de la app, nunca de un usuario -->
    <div class="manual" lang="es" v-html="html"></div>
  </div>
</template>
