<script setup lang="ts">
import { computed } from 'vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import AppNav from '@/components/layout/AppNav.vue'
import AppSheets from '@/components/layout/AppSheets.vue'
import ConnectionBanner from '@/components/layout/ConnectionBanner.vue'
import { useTheme } from '@/composables/useTheme'
import { useUiStore, type ViewId } from '@/stores/ui'
import BeaufortView from '@/views/BeaufortView.vue'
import ConverterView from '@/views/ConverterView.vue'
import CubicadorView from '@/views/CubicadorView.vue'
import GpsView from '@/views/GpsView.vue'
import MapView from '@/views/MapView.vue'
import ToolsView from '@/views/ToolsView.vue'
import TracksView from '@/views/TracksView.vue'
import WaypointsView from '@/views/WaypointsView.vue'

useTheme()

const ui = useUiStore()
const VIEWS = { gps: GpsView, waypoints: WaypointsView, map: MapView, tracks: TracksView, tools: ToolsView, converter: ConverterView, beaufort: BeaufortView, cubicador: CubicadorView } satisfies Record<ViewId, unknown>
const current = computed(() => VIEWS[ui.view])
const isMap = computed(() => ui.view === 'map')
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <AppHeader />
    <ConnectionBanner />
    <!-- El mapa ocupa todo el ancho y el alto disponibles (sin márgenes ni pie). -->
    <main :class="isMap ? 'flex-1' : 'app-container flex-1 pt-4 sm:pt-6'">
      <KeepAlive>
        <component :is="current" />
      </KeepAlive>
    </main>
    <AppFooter v-if="!isMap" />
    <AppNav variant="bar" />
    <AppSheets />
  </div>
</template>
