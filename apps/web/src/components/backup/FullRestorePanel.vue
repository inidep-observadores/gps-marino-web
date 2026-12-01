<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CopyPlus, Replace, TriangleAlert } from '@lucide/vue'
import { countData } from '@gpsm/cubicador/data'
import { useConfirm } from '@/composables/useConfirm'
import type { ImportMode } from '@/repositories/cubicador'
import { restoreFullBackup, type ReadBackup } from '@/services/fullBackup'
import { useBackupStore } from '@/stores/backup'
import { useDatabaseStore } from '@/stores/database'
import { useToastStore } from '@/stores/toast'
import { useTracksStore } from '@/stores/tracks'

/** Qué trae una copia completa y cómo restaurarla. Después de restaurar la app se recarga para releer todo. */
const props = defineProps<{ fileName: string; read: Extract<ReadBackup, { kind: 'full' }> }>()
const emit = defineEmits<{ done: [] }>()

const { t, d } = useI18n()
const backup = useBackupStore()
const database = useDatabaseStore()
const tracks = useTracksStore()
const toast = useToastStore()
const confirm = useConfirm()
const busy = ref(false)

const full = computed(() => props.read.full)
const cube = computed(() => countData(props.read.cubicador))
const rows = computed(() => [
  { label: t('backup.waypoints'), n: full.value.waypoints.length },
  { label: t('backup.tracks'), n: full.value.tracks.length },
  { label: t('backup.layers'), n: full.value.layers.length },
  { label: t('backup.vessels'), n: cube.value.vessels },
  { label: t('backup.holds'), n: cube.value.holds },
])
/** Grabando no se puede, y sin base persistente lo restaurado se perdería al recargar. */
const blocked = computed(() => (tracks.recording ? t('backup.recording') : database.persistent ? '' : t('backup.notPersistent')))

async function run(mode: ImportMode) {
  if (
    mode === 'replace' &&
    backup.hasData &&
    !(await confirm({ title: t('restore.replaceTitle'), message: t('backup.replaceMessage'), confirmLabel: t('restore.replace'), tone: 'danger' }))
  )
    return
  busy.value = true
  try {
    const summary = await restoreFullBackup(await database.ready(), props.read, mode, props.fileName)
    const added = summary.waypoints + summary.tracks + summary.layers + summary.vessels + summary.holds
    sessionStorage.setItem('gpsm.restored', mode === 'replace' || added ? 'done' : 'nothing')
    location.reload()
  } catch (err) {
    console.error('No se pudo restaurar la copia', err)
    toast.push(t('restore.failed'), { tone: 'warning', timeoutMs: 8000 })
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="readout gap-2">
      <span class="readout-label">{{ fileName }}</span>
      <span class="text-caption">{{ t('backup.made', { date: d(full.createdAt, { dateStyle: 'medium', timeStyle: 'short', hour12: false }), version: full.appVersion }) }}</span>
      <dl class="grid grid-cols-2 gap-2 text-sm">
        <div v-for="r in rows" :key="r.label" class="flex flex-col gap-0.5">
          <dt class="text-caption">{{ r.label }}</dt>
          <dd class="numeric">{{ r.n }}</dd>
        </div>
      </dl>
    </div>

    <p v-if="blocked" class="flex items-start gap-2 text-sm text-caution" role="alert">
      <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ blocked }}
    </p>

    <button type="button" class="flex items-start gap-3 rounded-2xl border border-line p-3.5 text-left transition hover:border-accent disabled:opacity-50" :disabled="busy || !!blocked" data-testid="restore-all" @click="run('replace')">
      <Replace class="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-semibold">{{ t('backup.restoreAll') }}</span>
        <span class="text-caption">{{ t(backup.hasData ? 'backup.restoreAllHint' : 'backup.restoreAllEmpty') }}</span>
      </span>
    </button>

    <button v-if="backup.hasData" type="button" class="flex items-start gap-3 rounded-2xl border border-line p-3.5 text-left transition hover:border-accent disabled:opacity-50" :disabled="busy || !!blocked" @click="run('merge')">
      <CopyPlus class="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-semibold">{{ t('restore.merge') }}</span>
        <span class="text-caption">{{ t('backup.mergeHint') }}</span>
      </span>
    </button>

    <button type="button" class="btn-ghost" @click="emit('done')">{{ t('common.cancel') }}</button>
  </div>
</template>
