<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import DestinationPicker from '@/components/gps/DestinationPicker.vue'
import ConfirmHost from '@/components/layout/ConfirmHost.vue'
import InstallPrompt from '@/components/layout/InstallPrompt.vue'
import ToastHost from '@/components/layout/ToastHost.vue'
import PointForecastPanel from '@/components/forecast/PointForecastPanel.vue'
import LayersPanel from '@/components/map/LayersPanel.vue'
import MapSettingsPanel from '@/components/map/MapSettingsPanel.vue'
import SettingsPanel from '@/components/panels/SettingsPanel.vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import ExportPanel from '@/components/waypoints/ExportPanel.vue'
import RestorePanel from '@/components/waypoints/RestorePanel.vue'
import WaypointForm from '@/components/waypoints/WaypointForm.vue'
import { useUiStore, type SheetId } from '@/stores/ui'

// El manual (texto, imágenes y lector de Markdown) se carga recién al abrirlo
const ManualContent = defineAsyncComponent(() => import('@/components/manual/ManualContent.vue'))
const FullRestorePanel = defineAsyncComponent(() => import('@/components/backup/FullRestorePanel.vue'))
const ChangelogContent = defineAsyncComponent(() => import('@/components/changelog/ChangelogContent.vue'))

/** Todas las hojas modales de la app, controladas por `ui.sheet`, más los avisos y el diálogo de confirmación. */
const { t } = useI18n()
const ui = useUiStore()

const bind = (id: SheetId) =>
  computed({
    get: () => ui.sheet === id,
    set: (open: boolean) => (open ? ui.open(id) : ui.close()),
  })

const settings = bind('settings')
const waypoint = bind('waypoint')
const destination = bind('destination')
const exportSheet = bind('export')
const restore = bind('restore')
const mapSettings = bind('mapSettings')
const layersSheet = bind('layers')
const forecastSheet = bind('pointForecast')
const manual = bind('manual')
const changelog = bind('changelog')
const fullRestore = bind('fullRestore')

// F1 abre o cierra el manual desde cualquier pantalla (salvo con otra hoja o diálogo abiertos)
function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'F1') return
  e.preventDefault()
  if (ui.sheet === 'manual') ui.close()
  else if (!ui.sheet && !document.querySelector('dialog[open]')) ui.open('manual')
}
onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))

const waypointTitle = computed(() =>
  ui.editing?.kind === 'edit' ? t('waypointForm.editTitle') : ui.editing?.blank ? t('waypointForm.newTitle') : t('savePosition.title'),
)
/** Clave que fuerza un formulario nuevo por cada ubicación o posición capturada. */
const waypointKey = computed(() =>
  ui.editing?.kind === 'edit' ? ui.editing.id : ui.editing ? `new-${ui.editing.input.recordedAt}-${ui.editing.input.lat}` : '',
)
</script>

<template>
  <BaseSheet v-model:open="settings" :title="t('settings.title')">
    <SettingsPanel v-if="settings" />
  </BaseSheet>
  <BaseSheet v-model:open="waypoint" :title="waypointTitle">
    <WaypointForm v-if="waypoint && ui.editing" :key="waypointKey" :target="ui.editing" @done="ui.close()" />
  </BaseSheet>
  <BaseSheet v-model:open="destination" :title="t('destination.title')">
    <DestinationPicker v-if="destination" @done="ui.close()" />
  </BaseSheet>
  <BaseSheet v-model:open="exportSheet" :title="t('export.title')">
    <ExportPanel v-if="exportSheet" :ids="ui.exportRequest.ids" @done="ui.close()" />
  </BaseSheet>
  <BaseSheet v-model:open="restore" :title="t('restore.title')">
    <RestorePanel
      v-if="restore && ui.pendingRestore"
      :file-name="ui.pendingRestore.fileName"
      :backup="ui.pendingRestore.backup"
      :cubicador="ui.pendingRestore.cubicador"
      @done="ui.close()"
    />
  </BaseSheet>
  <BaseSheet v-model:open="mapSettings" :title="t('mapSettings.title')">
    <MapSettingsPanel v-if="mapSettings" />
  </BaseSheet>
  <BaseSheet v-model:open="layersSheet" :title="t('layers.title')">
    <LayersPanel v-if="layersSheet" />
  </BaseSheet>
  <BaseSheet v-model:open="forecastSheet" :title="t('pointForecast.title')">
    <!-- La clave recrea el panel (y su pedido) para cada punto. -->
    <PointForecastPanel v-if="forecastSheet && ui.forecastPoint" :key="`${ui.forecastPoint.lat},${ui.forecastPoint.lon}`" :lat="ui.forecastPoint.lat" :lon="ui.forecastPoint.lon" />
  </BaseSheet>
  <BaseSheet v-model:open="fullRestore" :title="t('backup.restore')">
    <FullRestorePanel v-if="fullRestore && ui.pendingFull" :file-name="ui.pendingFull.fileName" :read="ui.pendingFull.read" @done="ui.close()" />
  </BaseSheet>
  <BaseSheet v-model:open="changelog" :title="t('changelog.title')" size="xl">
    <ChangelogContent v-if="changelog" />
  </BaseSheet>
  <BaseSheet v-model:open="manual" :title="t('manual.title')" size="xl">
    <ManualContent v-if="manual" />
  </BaseSheet>
  <InstallPrompt />
  <ConfirmHost />
  <ToastHost />
</template>
