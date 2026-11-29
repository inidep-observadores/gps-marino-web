<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, DatabaseBackup, Pencil, Plus } from '@lucide/vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import { formatNumber } from '@/i18n/numbers'
import { useCubicadorStore } from '@/stores/cubicador'
import CopiesPanel from './CopiesPanel.vue'
import RecordForm from './RecordForm.vue'

export type RecordTarget = { kind: 'vessel' | 'hold'; id: string | null }

/** Buques y pozos: elegir, crear y editar; y las copias. Con `form` abre directo en ese formulario o en las copias. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ form: RecordTarget | 'copies' | null }>()
const { t } = useI18n()
const store = useCubicadorStore()

const editing = ref<RecordTarget | 'copies' | null>(null)
watch(open, (value) => value && (editing.value = props.form))

/** El formulario abierto, si lo que se edita es un buque o un pozo. */
const record = computed(() => (editing.value && editing.value !== 'copies' ? editing.value : null))

const title = computed(() => {
  const target = editing.value
  if (!target) return t('cubicador.records.title')
  if (target === 'copies') return t('cubicador.copies.title')
  const what = target.kind === 'vessel' ? 'Vessel' : 'Hold'
  return t(`cubicador.form.${target.id ? 'edit' : 'new'}${what}`)
})

/** Al terminar un formulario abierto directo (desde el volumen o la pantalla vacía) se cierra la hoja. */
function back() {
  if (props.form) open.value = false
  else editing.value = null
}

async function pickHold(id: string) {
  await store.selectHold(id)
  open.value = false
}

const sections = computed(() => [
  {
    kind: 'vessel' as const,
    label: t('cubicador.vessel'),
    add: t('cubicador.form.newVessel'),
    selected: store.vesselId,
    items: store.vessels.map((v) => ({ id: v.id, name: v.name, detail: `${formatNumber(v.captureFactor / 1000, 3)} t/m³` })),
    pick: (id: string): void => void store.selectVessel(id),
  },
  {
    kind: 'hold' as const,
    label: t('cubicador.hold'),
    add: t('cubicador.form.newHold'),
    selected: store.holdId,
    items: store.holds.map((h) => ({ id: h.id, name: h.name, detail: `${formatNumber(h.volumeM3 ?? 0, 2)} m³` })),
    pick: (id: string): void => void pickHold(id),
  },
])
</script>

<template>
  <BaseSheet v-model:open="open" :title="title">
    <template v-if="open && editing === 'copies'">
      <CopiesPanel @done="open = false" />
      <button v-if="!props.form" type="button" class="btn-ghost mt-2 w-full" @click="editing = null">{{ t('cubicador.records.title') }}</button>
    </template>
    <RecordForm
      v-else-if="open && record"
      :key="`${record.kind}-${record.id}`"
      :kind="record.kind"
      :id="record.id"
      @done="back"
      @cancel="back"
    />
    <div v-else-if="open" class="flex flex-col gap-4">
      <section v-for="s in sections" :key="s.kind" class="panel-section">
        <h3 class="eyebrow">{{ s.label }}</h3>
        <ul v-if="s.items.length" class="list">
          <li v-for="item in s.items" :key="item.id" class="flex items-center">
            <button type="button" class="list-row min-w-0 flex-1" :aria-current="item.id === s.selected ? 'true' : undefined" @click="s.pick(item.id)">
              <Check class="size-4 shrink-0 text-accent" :class="{ invisible: item.id !== s.selected }" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate font-medium">{{ item.name }}</span>
              <span class="numeric text-xs text-ink-muted">{{ item.detail }}</span>
            </button>
            <button type="button" class="icon-btn mr-1" :aria-label="t('cubicador.records.edit', { name: item.name })" @click="editing = { kind: s.kind, id: item.id }">
              <Pencil class="size-4" />
            </button>
          </li>
        </ul>
        <button type="button" class="btn-secondary" :disabled="s.kind === 'hold' && !store.vesselId" @click="editing = { kind: s.kind, id: null }">
          <Plus class="size-4" aria-hidden="true" />{{ s.add }}
        </button>
      </section>
      <button type="button" class="btn-ghost" @click="editing = 'copies'">
        <DatabaseBackup class="size-4" aria-hidden="true" />{{ t('cubicador.copies.title') }}
      </button>
    </div>
  </BaseSheet>
</template>
