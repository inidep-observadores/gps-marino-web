<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Box } from '@lucide/vue'
import CardSection from '@/components/ui/CardSection.vue'

/** Módulo Cubicador (en construcción, ver PLAN.md §9). */
const { t } = useI18n()
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <CardSection :title="t('cubicador.title')" :icon="Box">
      <p class="text-caption">{{ t('cubicador.comingSoon') }}</p>
    </CardSection>
  </div>
</template>
