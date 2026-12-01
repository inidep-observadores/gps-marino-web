<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, FileUp, ShieldAlert, ShieldCheck, Share2 } from '@lucide/vue'
import { BackupFormatError, FullBackupError } from '@gpsm/shared'
import { buildBackupFile, readAnyBackup } from '@/services/fullBackup'
import { canShareFile, downloadFile, shareOrDownload, MIME } from '@/services/files'
import { useBackupStore } from '@/stores/backup'
import { useDatabaseStore } from '@/stores/database'
import { useToastStore } from '@/stores/toast'
import { useUiStore } from '@/stores/ui'

/** Copia de seguridad de TODA la app: guardarla (o compartirla) y restaurarla en este u otro dispositivo. */
const { t, d } = useI18n()
const backup = useBackupStore()
const database = useDatabaseStore()
const toast = useToastStore()
const ui = useUiStore()
const busy = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const shareable = canShareFile(new File([''], 'copia.zip', { type: MIME.zip }))
const last = computed(() => (backup.lastAt ? t('backup.last', { date: d(backup.lastAt, { dateStyle: 'medium' }) }) : t('backup.never')))

async function save(share: boolean) {
  busy.value = true
  try {
    const file = await buildBackupFile(await database.ready())
    let result: 'shared' | 'cancelled' | 'downloaded'
    if (share) result = await shareOrDownload(file, t('backup.title'))
    else {
      downloadFile(file)
      result = 'downloaded'
    }
    if (result === 'cancelled') return
    await backup.mark()
    toast.push(t(result === 'shared' ? 'export.shared' : 'export.downloaded', { name: file.name }), { tone: 'success' })
  } catch (err) {
    console.error('No se pudo hacer la copia', err)
    toast.push(t('backup.failed'), { tone: 'warning', timeoutMs: 8000 })
  } finally {
    busy.value = false
  }
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // permitir volver a elegir el mismo archivo
  if (!file) return
  try {
    const read = await readAnyBackup(file)
    if (read.kind === 'full') ui.openFullRestore(file.name, read)
    else if (!read.backup.records.length && !read.cubicador) toast.push(t('restore.empty'), { tone: 'warning' })
    else ui.openRestore(file.name, read.backup, read.cubicador)
  } catch (err) {
    const key = err instanceof FullBackupError ? (err.code === 'newer' ? 'backup.newer' : 'restore.invalid') : err instanceof BackupFormatError ? 'restore.invalid' : 'restore.unreadable'
    toast.push(t(key), { tone: 'warning', timeoutMs: 8000 })
  }
}
</script>

<template>
  <section class="panel-section" data-testid="backup-section">
    <h3 class="eyebrow flex items-center gap-1.5"><ShieldCheck class="size-3.5" aria-hidden="true" />{{ t('backup.title') }}</h3>
    <p class="text-caption">{{ t('backup.intro') }}</p>
    <p v-if="backup.due" class="flex items-start gap-2 rounded-2xl bg-caution/10 px-3.5 py-2.5 text-sm" data-status="yellow">
      <ShieldAlert class="mt-0.5 size-4 shrink-0 text-status" aria-hidden="true" />{{ last }} {{ t('backup.due') }}
    </p>
    <p v-else class="text-sm">{{ last }}</p>
    <div class="grid gap-2.5" :class="shareable ? 'grid-cols-2' : 'grid-cols-1'">
      <button type="button" :class="shareable ? 'btn-secondary' : 'btn-primary'" :disabled="busy" @click="save(false)">
        <Download class="size-4" aria-hidden="true" />{{ t('backup.save') }}
      </button>
      <button v-if="shareable" type="button" class="btn-primary" :disabled="busy" @click="save(true)">
        <Share2 class="size-4" aria-hidden="true" />{{ t('export.share') }}
      </button>
    </div>
    <button type="button" class="btn-secondary" :disabled="busy" @click="fileInput?.click()">
      <FileUp class="size-4" aria-hidden="true" />{{ t('backup.restore') }}
    </button>
    <!-- Sin `accept`: en Android filtra mal los .json y .zip -->
    <input ref="fileInput" type="file" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
  </section>
</template>
