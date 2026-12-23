<script setup lang="ts">
import { Check } from '@lucide/vue'

/** Casilla grande de la lista (decorativa: el estado lo anuncia el botón que la contiene). */
defineProps<{ checked: boolean }>()
</script>

<template>
  <span
    class="flex size-7 shrink-0 items-center justify-center rounded-lg border-2 transition"
    :class="checked ? 'border-go bg-go text-canvas' : 'border-line-strong bg-surface'"
    aria-hidden="true"
  >
    <Check v-if="checked" class="size-5" />
  </span>
</template>
