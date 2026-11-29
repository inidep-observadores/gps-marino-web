<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CopyPlus, Replace, TriangleAlert } from '@lucide/vue'
import { countData, type CubicadorData } from '@gpsm/cubicador/data'
import { newRecordsForMerge, type ParsedBackup } from '@gpsm/shared'
import { useConfirm } from '@/composables/useConfirm'
import { importCubicador } from '@/services/cubicadorBackup'
import { useDatabaseStore } from '@/stores/database'
import { useToastStore } from '@/stores/toast'
import { useWaypointsStore } from '@/stores/waypoints'

/**
 * Restaurar una copia (de esta app o de la app Flutter). La app original siempre borraba todo antes de
 * importar; aquí se elige: combinar (agrega solo lo que no está) o reemplazar (con confirmación).
 */
const props = defineProps<{ fileName: string; backup: ParsedBackup; cubicador: CubicadorData | null }>()
const emit = defineEmits<{ done: [] }>()

const { t } = useI18n()
const store = useWaypointsStore()
const database = useDatabaseStore()
const toast = useToastStore()
const confirm = useConfirm()
const busy = ref(false)

const total = computed(() => props.backup.records.length)
const newOnes = computed(() => newRecordsForMerge(store.items, props.backup.records).length)

async function run(mode: 'merge' | 'replace') {
  // Sin ubicaciones en la copia, reemplazar no borra las actuales
  const waypoints = total.value > 0
  const warnings = [
    waypoints && store.items.length ? t('restore.replaceMessage', { current: store.items.length, incoming: total.value }) : '',
    props.cubicador ? t('restore.cubicadorReplace') : '',
  ].filter(Boolean)
  if (
    mode === 'replace' &&
    warnings.length &&
    !(await confirm({
      title: t('restore.replaceTitle'),
      message: warnings.join(' '),
      confirmLabel: t('restore.replace'),
      tone: 'danger',
    }))
  )
    return
  busy.value = true
  try {
    if (waypoints) toast.push(t('restore.done', await store.restore(props.backup.records, mode)), { tone: 'success' })
    if (props.cubicador) {
      const added = await importCubicador((await database.ready()).cubicador, props.cubicador, mode, props.fileName)
      toast.push(t(added.holds || added.vessels ? 'cubicador.copies.done' : 'cubicador.copies.nothingNew', added), { tone: 'success' })
    }
    emit('done')
  } catch (err) {
    console.error('No se pudo restaurar la copia', err)
    toast.push(t('restore.failed'), { tone: 'warning', timeoutMs: 8000 })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="readout gap-1.5">
      <span class="readout-label">{{ fileName }}</span>
      <span class="text-sm">{{ t('restore.found', total) }}</span>
      <span v-if="cubicador" class="text-sm">{{ t('cubicador.title') }}: {{ t('cubicador.copies.summary', countData(cubicador)) }}</span>
      <span v-if="backup.skipped.length" class="flex items-center gap-1.5 text-xs text-caution">
        <TriangleAlert class="size-3.5" aria-hidden="true" />{{ t('restore.skipped', backup.skipped.length) }}
      </span>
    </div>

    <button type="button" class="flex items-start gap-3 rounded-2xl border border-line p-3.5 text-left transition hover:border-accent disabled:opacity-50" :disabled="busy || (!newOnes && !cubicador)" @click="run('merge')">
      <CopyPlus class="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-semibold">{{ t('restore.merge') }}</span>
        <span class="text-caption">{{ newOnes ? t('restore.mergeHint', newOnes) : t(cubicador ? 'cubicador.copies.mergeHint' : 'restore.nothingNew') }}</span>
      </span>
    </button>

    <button type="button" class="flex items-start gap-3 rounded-2xl border border-line p-3.5 text-left transition hover:border-stop disabled:opacity-50" :disabled="busy || (!total && !cubicador)" @click="run('replace')">
      <Replace class="mt-0.5 size-5 shrink-0 text-stop" aria-hidden="true" />
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-semibold">{{ t('restore.replace') }}</span>
        <span class="text-caption">{{ total ? t('restore.replaceHint', store.items.length) : t('cubicador.copies.replaceHint') }}</span>
      </span>
    </button>

    <button type="button" class="btn-ghost" @click="emit('done')">{{ t('common.cancel') }}</button>
  </div>
</template>
