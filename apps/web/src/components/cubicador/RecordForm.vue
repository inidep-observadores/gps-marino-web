<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2 } from '@lucide/vue'
import { useConfirm } from '@/composables/useConfirm'
import { DEFAULT_CAPTURE_FACTOR, useCubicadorStore } from '@/stores/cubicador'
import DecimalInput from './DecimalInput.vue'
import FactorCalculator from './FactorCalculator.vue'

/** Alta, edición y baja de un buque o un pozo. `id` nulo = nuevo. */
const props = defineProps<{ kind: 'vessel' | 'hold'; id: string | null }>()
const emit = defineEmits<{ done: []; cancel: [] }>()
const { t } = useI18n()
const store = useCubicadorStore()
const confirm = useConfirm()

const vessel = props.kind === 'vessel' ? store.vessels.find((v) => v.id === props.id) : undefined
const hold = props.kind === 'hold' ? store.holds.find((h) => h.id === props.id) : undefined

const defaultName = () =>
  props.kind === 'vessel'
    ? t('cubicador.defaultVesselName', { n: store.vessels.length + 1 })
    : t('cubicador.defaultHoldName', { n: store.holds.length + 1 })
const name = ref(vessel?.name ?? hold?.name ?? defaultName())
/** En pantalla t/m³; se guarda en kg/m³. */
const factor = ref((vessel?.captureFactor || DEFAULT_CAPTURE_FACTOR) / 1000)
const notes = ref(hold?.notes ?? '')
const saving = ref(false)
const error = ref('')

// El volumen del pozo abierto solo sirve si se edita su buque
const openVolume = computed(() =>
  props.id && props.id === store.vesselId && store.hold && store.volume > 0 ? { name: store.hold.name, value: store.volume } : null,
)

const fail = (key: string, err: unknown) => {
  error.value = `${t(key)} ${err instanceof Error ? err.message : String(err)}`
  saving.value = false
}

async function save() {
  if (!name.value.trim() || saving.value) return
  saving.value = true
  try {
    if (props.kind === 'vessel') {
      await store.saveVessel(props.id, { name: name.value, captureFactor: Math.round(factor.value * 1e6) / 1000 })
    } else {
      await store.saveHold(props.id, { name: name.value, notes: notes.value })
    }
    emit('done')
  } catch (err) {
    fail('cubicador.form.saveError', err)
  }
}

async function remove() {
  const id = props.id
  if (!id) return
  try {
    const message =
      props.kind === 'vessel'
        ? t('cubicador.form.deleteVesselMessage', { name: vessel?.name ?? '', ...(await store.vesselContents(id)) })
        : t('cubicador.form.deleteHoldMessage', { name: hold?.name ?? '', blocks: await store.holdBlockCount(id) })
    const label = t(props.kind === 'vessel' ? 'cubicador.form.deleteVessel' : 'cubicador.form.deleteHold')
    if (!(await confirm({ title: label, message, confirmLabel: label, tone: 'danger' }))) return
    await (props.kind === 'vessel' ? store.removeVessel(id) : store.removeHold(id))
    emit('done')
  } catch (err) {
    fail('cubicador.form.deleteError', err)
  }
}
</script>

<template>
  <form class="flex flex-col gap-3.5" @submit.prevent="save">
    <label class="flex flex-col gap-1">
      <span class="field-label">{{ t('cubicador.form.name') }}</span>
      <input v-model="name" type="text" class="input" @focus="($event.target as HTMLInputElement).select()" />
    </label>

    <template v-if="kind === 'vessel'">
      <div class="flex flex-col gap-1">
        <span class="field-label">{{ t('cubicador.form.factor') }}</span>
        <DecimalInput v-model="factor" stepper :label="t('cubicador.form.factor')" :min="0.001" :step="0.01" />
        <span class="text-caption">{{ t('cubicador.form.factorHint') }}</span>
      </div>
      <FactorCalculator :volume="openVolume" @use="factor = $event" />
    </template>

    <label v-else class="flex flex-col gap-1">
      <span class="field-label">{{ t('cubicador.form.notes') }}</span>
      <textarea v-model="notes" rows="3" class="input h-auto py-2"></textarea>
    </label>

    <p v-if="error" class="text-sm text-stop" role="alert">{{ error }}</p>

    <div class="flex gap-2">
      <button type="button" class="btn-ghost" @click="emit('cancel')">{{ t('common.cancel') }}</button>
      <button type="submit" class="btn-primary flex-1" :disabled="!name.trim() || saving">
        {{ t(id ? 'common.save' : 'cubicador.form.create') }}
      </button>
    </div>
    <button v-if="id" type="button" class="btn-ghost self-center text-stop" @click="remove">
      <Trash2 class="size-4" aria-hidden="true" />{{ t(kind === 'vessel' ? 'cubicador.form.deleteVessel' : 'cubicador.form.deleteHold') }}
    </button>
  </form>
</template>
