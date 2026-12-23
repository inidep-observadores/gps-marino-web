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
import CompassView from '@/views/CompassView.vue'
import ConverterView from '@/views/ConverterView.vue'
import CubicadorView from '@/views/CubicadorView.vue'
import GpsView from '@/views/GpsView.vue'
import MapView from '@/views/MapView.vue'
import SeaBagView from '@/views/SeaBagView.vue'
import ToolsView from '@/views/ToolsView.vue'
import TracksView from '@/views/TracksView.vue'
import WaypointsView from '@/views/WaypointsView.vue'

useTheme()

const ui = useUiStore()
const VIEWS = { gps: GpsView, waypoints: WaypointsView, map: MapView, tracks: TracksView, tools: ToolsView, compass: CompassView, converter: ConverterView, beaufort: BeaufortView, cubicador: CubicadorView, seabag: SeaBagView } satisfies Record<ViewId, unknown>
const current = computed(() => VIEWS[ui.view])
// El mapa y el Cubicador usan toda la pantalla (sin márgenes ni pie)
const fullScreen = computed(() => ui.view === 'map' || ui.view === 'cubicador')
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <AppHeader />
    <ConnectionBanner />
    <main :class="fullScreen ? 'flex-1' : 'app-container flex-1 pt-4 sm:pt-6'">
      <KeepAlive>
        <component :is="current" />
      </KeepAlive>
    </main>
    <AppFooter v-if="!fullScreen" />
    <AppNav variant="bar" />
    <AppSheets />
  </div>
</template>
