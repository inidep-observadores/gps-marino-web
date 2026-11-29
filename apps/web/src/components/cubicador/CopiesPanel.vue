<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CopyPlus, Download, FileArchive, FileUp, History, Replace } from '@lucide/vue'
import { CubiError } from '@gpsm/cubicador'
import { countData, type CubicadorData } from '@gpsm/cubicador/data'
import { useConfirm } from '@/composables/useConfirm'
import type { ImportMode } from '@/repositories/cubicador'
import { copyData, importCubicador, listCopies, type AutoCopy } from '@/services/cubicadorBackup'
import { makeCubiFile, readCubicadorFile } from '@/services/cubiFiles'
import { shareOrDownload } from '@/services/files'
import { useCubicadorStore } from '@/stores/cubicador'
import { useDatabaseStore } from '@/stores/database'
import { useToastStore } from '@/stores/toast'
import { useUiStore } from '@/stores/ui'

/** Copias del Cubicador: archivos `.cubi`, la copia completa de GPS Marino y las copias automáticas. */
const emit = defineEmits<{ done: [] }>()
const { t, locale } = useI18n()
const store = useCubicadorStore()
const database = useDatabaseStore()
const ui = useUiStore()
const toast = useToastStore()
const confirm = useConfirm()

const repo = async () => (await database.ready()).cubicador
const busy = ref(false)
const error = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
/** Archivo ya leído, esperando que se elija combinar o reemplazar. */
const pending = ref<{ name: string; data: CubicadorData } | null>(null)
const copies = ref<AutoCopy[]>(listCopies())

const summary = (data: CubicadorData) => t('cubicador.copies.summary', countData(data))
const date = (ms: number) => new Date(ms).toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'short', hour12: false })

const message = (err: unknown) => {
  if (err instanceof CubiError) return t(`cubicador.copies.error.${err.code}`, { table: err.detail.table ?? '' })
  return t('cubicador.copies.error.invalid')
}

async function run(task: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch (err) {
    console.error('Cubicador: copia', err)
    error.value = message(err)
  } finally {
    busy.value = false
  }
}

const exportCubi = () =>
  run(async () => {
    await store.flush()
    const file = await makeCubiFile(await (await repo()).exportData())
    const result = await shareOrDownload(file, file.name)
    if (result !== 'cancelled') toast.push(t(result === 'shared' ? 'export.shared' : 'export.downloaded', { name: file.name }), { tone: 'success' })
  })

function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // permitir volver a elegir el mismo archivo
  if (!file) return
  pending.value = null
  void run(async () => {
    const data = await readCubicadorFile(file)
    if (!data.vessels.length) error.value = t('cubicador.copies.empty')
    else pending.value = { name: file.name, data }
  })
}

async function apply(mode: ImportMode) {
  const source = pending.value
  if (!source) return
  if (
    mode === 'replace' &&
    store.vessels.length &&
    !(await confirm({
      title: t('cubicador.copies.replaceTitle'),
      message: t('cubicador.copies.replaceMessage', { name: source.name }),
      confirmLabel: t('restore.replace'),
      tone: 'danger',
    }))
  )
    return
  await run(async () => {
    await store.flush()
    const added = await importCubicador(await repo(), source.data, mode, source.name)
    toast.push(t(added.holds || added.vessels ? 'cubicador.copies.done' : 'cubicador.copies.nothingNew', added), { tone: 'success' })
    emit('done')
  })
}

async function restore(copy: AutoCopy) {
  const ok = await confirm({
    title: t('cubicador.copies.restoreTitle'),
    message: t('cubicador.copies.restoreMessage', { date: date(copy.at) }),
    confirmLabel: t('cubicador.copies.restore'),
    tone: 'danger',
  })
  if (!ok) return
  await run(async () => {
    await store.flush()
    await importCubicador(await repo(), copyData(copy), 'replace', date(copy.at), 'restore')
    toast.push(t('cubicador.copies.restored'), { tone: 'success' })
    emit('done')
  })
}

function fullBackup() {
  emit('done')
  ui.openExport([], true)
}

const hasData = computed(() => store.vessels.length > 0)
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="error" class="text-sm text-stop" role="alert">{{ error }}</p>

    <section v-if="pending" class="panel-section">
      <h3 class="eyebrow">{{ pending.name }}</h3>
      <p class="text-sm">{{ summary(pending.data) }}</p>
      <button type="button" class="btn-primary" :disabled="busy" @click="apply('merge')">
        <CopyPlus class="size-4" aria-hidden="true" />{{ t('restore.merge') }}
      </button>
      <p class="text-caption">{{ t('cubicador.copies.mergeHint') }}</p>
      <button type="button" class="btn-secondary text-stop" :disabled="busy" @click="apply('replace')">
        <Replace class="size-4" aria-hidden="true" />{{ t('restore.replace') }}
      </button>
      <p class="text-caption">{{ t('cubicador.copies.replaceHint') }}</p>
      <button type="button" class="btn-ghost" @click="pending = null">{{ t('common.cancel') }}</button>
    </section>

    <template v-else>
      <section class="panel-section">
        <h3 class="eyebrow">{{ t('cubicador.copies.cubi') }}</h3>
        <p class="text-caption">{{ t('cubicador.copies.cubiHint') }}</p>
        <button type="button" class="btn-primary" :disabled="busy" @click="fileInput?.click()">
          <FileUp class="size-4" aria-hidden="true" />{{ t('cubicador.copies.import') }}
        </button>
        <button type="button" class="btn-secondary" :disabled="busy || !hasData" @click="exportCubi">
          <Download class="size-4" aria-hidden="true" />{{ t('cubicador.copies.export') }}
        </button>
        <!-- Sin `accept`: Android y iOS suelen deshabilitar las extensiones propias -->
        <input ref="fileInput" type="file" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
      </section>

      <section class="panel-section">
        <h3 class="eyebrow">{{ t('cubicador.copies.full') }}</h3>
        <p class="text-caption">{{ t('cubicador.copies.fullHint') }}</p>
        <button type="button" class="btn-secondary" :disabled="!hasData" @click="fullBackup">
          <FileArchive class="size-4" aria-hidden="true" />{{ t('cubicador.copies.fullButton') }}
        </button>
      </section>

      <section class="panel-section">
        <h3 class="eyebrow">{{ t('cubicador.copies.auto') }}</h3>
        <p class="text-caption">{{ t('cubicador.copies.autoHint') }}</p>
        <p v-if="!copies.length" class="text-caption">{{ t('cubicador.copies.none') }}</p>
        <ul v-else class="list shrink-0">
          <li v-for="c in copies" :key="c.at" class="flex items-center gap-2 py-2 pr-2 pl-3">
            <History class="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="numeric text-sm">{{ date(c.at) }}</span>
              <span class="text-caption">{{ t(`cubicador.copies.reason.${c.reason}`, { name: c.name }) }}</span>
            </span>
            <button type="button" class="chip" :disabled="busy" @click="restore(c)">{{ t('cubicador.copies.restore') }}</button>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
