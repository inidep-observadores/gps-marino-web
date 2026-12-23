<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, Backpack, Box, ChevronRight, Compass, Wind } from '@lucide/vue'
import { VIEW_HASH, useUiStore, type ViewId } from '@/stores/ui'

/** Pestaña "Herramientas": acceso a las herramientas que no necesitan una pestaña propia. Objetivos grandes, para guantes. */
const { t } = useI18n()
const ui = useUiStore()

const tools: { id: ViewId & ('compass' | 'converter' | 'beaufort' | 'cubicador' | 'seabag'); icon: Component }[] = [
  { id: 'seabag', icon: Backpack },
  { id: 'compass', icon: Compass },
  { id: 'converter', icon: ArrowLeftRight },
  { id: 'beaufort', icon: Wind },
  { id: 'cubicador', icon: Box },
]
</script>

<template>
  <div class="mx-auto flex max-w-2xl flex-col gap-3">
    <h1 class="sr-only">{{ t('tools.title') }}</h1>
    <a
      v-for="tool in tools"
      :key="tool.id"
      :href="VIEW_HASH[tool.id]"
      class="card card-reveal flex min-h-24 items-center gap-4 p-4 transition active:scale-[0.99] sm:p-5"
      @click.prevent="ui.go(tool.id)"
    >
      <span class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
        <component :is="tool.icon" class="size-6" aria-hidden="true" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="card-title block">{{ t(`nav.${tool.id}`) }}</span>
        <span class="text-caption block">{{ t(`tools.${tool.id}`) }}</span>
      </span>
      <ChevronRight class="size-5 shrink-0 text-ink-subtle" aria-hidden="true" />
    </a>
  </div>
</template>
