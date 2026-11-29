<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Box, Redo2, Ruler, Undo2 } from '@lucide/vue'
import type { Axis } from '@gpsm/cubicador'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { pendingConfirm, useConfirm } from '@/composables/useConfirm'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import { useCubicadorPrefsStore } from '@/stores/cubicadorPrefs'
import { useUiStore } from '@/stores/ui'
import Viewer3D from './Viewer3D.vue'
import ViewerToolbar from './ViewerToolbar.vue'

/** Pantalla del Cubicador: buque y pozo, volumen, visor 3D y sus controles. */
const { t } = useI18n()
const store = useCubicadorStore()
const { prefs } = useCubicadorPrefsStore()
const ui = useUiStore()
const confirm = useConfirm()

const viewer = ref<InstanceType<typeof Viewer3D> | null>(null)
const toolbar = ref<InstanceType<typeof ViewerToolbar> | null>(null)
const mirrorOpen = ref(false)
const loadError = ref('')

const modelModes = computed(() => [
  { value: 'edicion' as const, label: t('cubicador.mode.edit') },
  { value: 'solidoFinal' as const, label: t('cubicador.mode.preview') },
])
const viewModes = ['solido', 'rayosX', 'alambrico'] as const

const volumeText = computed(() => `${formatNumber(store.volume, 2)} m³`)
const tonsText = computed(() => `${formatNumber(store.captureTons, 2)} t`)
const csgMessage = computed(() =>
  (store.csgErrors ?? []).map((e) => t(`cubicador.csg.${e.code}`, { name: e.detail ?? '' })).join(' · '),
)

// Provisorio hasta los formularios de buque y pozo
const createVessel = () => store.saveVessel(null, { name: t('cubicador.defaultVesselName', { n: 1 }), captureFactor: 800 })
const createHold = () => store.saveHold(null, { name: t('cubicador.defaultHoldName', { n: store.holds.length + 1 }), notes: '' })

// --- Teclado (solo con la pestaña a la vista) ---

const isEditable = (el: EventTarget | null) =>
  el instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)

async function confirmDelete() {
  const block = store.block
  if (!block) return
  const ok = await confirm({
    title: t('cubicador.deleteBlock.title'),
    message: t('cubicador.deleteBlock.message', { name: block.nombre }),
    confirmLabel: t('cubicador.deleteBlock.confirm'),
    tone: 'danger',
  })
  if (ok) store.removeBlock(block.id)
}

function onKeyDown(e: KeyboardEvent) {
  // Con un diálogo o una hoja abiertos, o escribiendo en un campo, el teclado no es del visor
  if (pendingConfirm.value || ui.sheet || isEditable(e.target) || !store.holdId) return
  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z' && !e.shiftKey) {
      e.preventDefault()
      store.undo()
    } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
      e.preventDefault()
      store.redo()
    }
    return
  }
  if (e.altKey) return

  if (key === 'r' || key === 'e') toolbar.value?.setMode('rotate')
  else if (key === 'w' || key === 'g') toolbar.value?.setMode('translate')
  else if (key === 's') toolbar.value?.setMode('stretch')
  else if (key === 'd') store.toggleMeasureMode()
  else if (key === ' ') {
    e.preventDefault()
    store.transformMode = store.transformMode === 'translate' ? 'rotate' : 'translate'
  } else if (key === 'm') mirrorOpen.value = !mirrorOpen.value
  else if (mirrorOpen.value && ['x', 'y', 'z'].includes(key)) toolbar.value?.mirror(key as Axis)
  else if (key === 'escape') {
    if (store.measureMode) {
      if (!viewer.value?.cancelMeasurePoint()) store.measureMode = false
    } else if (mirrorOpen.value) mirrorOpen.value = false
    else store.transformMode = 'translate'
  } else if (key === 'delete') void confirmDelete()
}

const listen = () => window.addEventListener('keydown', onKeyDown)
const unlisten = () => window.removeEventListener('keydown', onKeyDown)
onMounted(() => {
  listen()
  store.init().catch((err: unknown) => (loadError.value = err instanceof Error ? err.message : String(err)))
})
onActivated(listen)
onDeactivated(unlisten)
onBeforeUnmount(unlisten)
</script>

<template>
  <div class="flex size-full flex-col">
    <p v-if="loadError" class="m-auto max-w-sm p-6 text-center text-sm text-stop">{{ t('cubicador.loadError') }} {{ loadError }}</p>
    <div v-else-if="!store.loaded" class="skeleton size-full rounded-none"></div>

    <!-- Sin buque o sin pozo no hay dónde modelar -->
    <div v-else-if="!store.holdId" class="m-auto flex max-w-xs flex-col items-center gap-3 p-6 text-center">
      <Box class="size-10 text-ink-subtle" aria-hidden="true" />
      <p class="text-sm">{{ t(store.vesselId ? 'cubicador.empty.hold' : 'cubicador.empty.vessel') }}</p>
      <button type="button" class="btn-primary" @click="store.vesselId ? createHold() : createVessel()">
        {{ t(store.vesselId ? 'cubicador.empty.createHold' : 'cubicador.empty.createVessel') }}
      </button>
    </div>

    <template v-else>
      <div class="flex flex-col gap-1.5 border-b border-line bg-surface px-2.5 py-1.5">
        <div class="grid grid-cols-2 gap-2">
          <select
            class="input h-10 min-w-0"
            :aria-label="t('cubicador.vessel')"
            :value="store.vesselId"
            @change="store.selectVessel(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="v in store.vessels" :key="v.id" :value="v.id">{{ v.name }}</option>
          </select>
          <select
            class="input h-10 min-w-0"
            :aria-label="t('cubicador.hold')"
            :value="store.holdId"
            @change="store.selectHold(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="h in store.holds" :key="h.id" :value="h.id">{{ h.name }}</option>
          </select>
        </div>

        <div class="flex items-center gap-2">
          <p class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 font-mono" aria-live="polite">
            <strong class="text-xl" data-testid="cubicador-volume">{{ volumeText }}</strong>
            <span class="text-ink-muted">{{ tonsText }}</span>
            <span v-if="store.csgPending" class="text-caption">{{ t('cubicador.calculating') }}</span>
            <span v-else-if="!store.volumeIsReal" class="text-sm text-caution" :title="csgMessage">⚠ {{ t('cubicador.approximate') }}</span>
          </p>
          <div class="flex shrink-0 gap-1">
            <button
              type="button"
              class="icon-btn"
              :aria-label="t('cubicador.tools.dimensions')"
              :title="t('cubicador.tools.dimensions')"
              :aria-pressed="prefs.showDimensions"
              :class="{ 'text-accent': prefs.showDimensions }"
              @click="store.setShowDimensions(!prefs.showDimensions)"
            >
              <Ruler class="size-5" />
            </button>
            <button type="button" class="icon-btn" :aria-label="t('cubicador.tools.undo')" :title="t('cubicador.tools.undo')" :disabled="!store.canUndo && !store.historyPending" @click="store.undo()">
              <Undo2 class="size-5" />
            </button>
            <button type="button" class="icon-btn" :aria-label="t('cubicador.tools.redo')" :title="t('cubicador.tools.redo')" :disabled="!store.canRedo" @click="store.redo()">
              <Redo2 class="size-5" />
            </button>
          </div>
        </div>
        <p v-if="csgMessage" class="text-sm text-caution">{{ csgMessage }}</p>

        <div class="flex items-center gap-2">
          <SegmentedControl v-model="store.modelMode" :options="modelModes" :label="t('cubicador.mode.label')" class="min-w-0 flex-1 md:!w-72 md:flex-none" />
          <select v-model="store.viewMode" class="input h-11 w-auto shrink-0" :aria-label="t('cubicador.viewMode.label')">
            <option v-for="m in viewModes" :key="m" :value="m">{{ t(`cubicador.viewMode.${m}`) }}</option>
          </select>
        </div>
      </div>

      <div class="min-h-0 flex-1">
        <Viewer3D ref="viewer" />
      </div>
      <ViewerToolbar ref="toolbar" v-model:mirror-open="mirrorOpen" @view="viewer?.setView($event)" />
    </template>
  </div>
</template>
