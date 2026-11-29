<script setup lang="ts">
import { defineAsyncComponent, h } from 'vue'

/**
 * Módulo Cubicador (PLAN.md §9). Three.js y el motor CSG van en su propio fragmento (se precachea igual que el resto):
 * no importar el store del Cubicador ni sus componentes desde módulos que se cargan al arrancar.
 */
const Workspace = defineAsyncComponent({
  loader: () => import('@/components/cubicador/CubicadorWorkspace.vue'),
  loadingComponent: { render: () => h('div', { class: 'skeleton size-full rounded-none' }) },
  delay: 0,
})
</script>

<template>
  <div class="map-screen">
    <Workspace />
  </div>
</template>
