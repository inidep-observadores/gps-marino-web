<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { manualHtml } from '@/logic/manualHtml'
// El mismo archivo que se mantiene en la raíz del repositorio
import source from '../../../../../CHANGELOG.md?raw'

/** Historial de versiones (como el manual, solo en español). */
const { t, locale } = useI18n()
// El título ya lo pone la hoja; «## [0.11.0] - 2026-11-30» se muestra como «0.11.0 · 30/11/2026»
const text = source.replace(/^# .*$/m, '').replace(/^## \[(.+?)\] - (\d{4})-(\d{2})-(\d{2})/gm, '## $1 · $4/$3/$2')
const html = computed(() => manualHtml(text))
</script>

<template>
  <div class="flex flex-col gap-3">
    <p v-if="locale !== 'es'" class="text-caption">{{ t('manual.spanishOnly') }}</p>
    <!-- Texto propio de la app, nunca de un usuario -->
    <div class="manual" lang="es" v-html="html"></div>
  </div>
</template>
