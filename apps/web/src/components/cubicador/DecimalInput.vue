<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Minus, Plus } from '@lucide/vue'
import { formatDecimal, parseDecimal } from '@gpsm/cubicador'

/**
 * Campo numérico (portado de Cubicador): es de texto para aceptar coma o punto. Mientras se escribe solo se aplican
 * valores válidos; uno vacío, no numérico o menor al mínimo marca el campo y no se emite. Al salir vuelve el último
 * válido. Con `stepper` suma botones − y + (para usar con guantes).
 */
const props = withDefaults(
  defineProps<{ modelValue: number; label: string; min?: number; step?: number; stepper?: boolean; disabled?: boolean }>(),
  { min: undefined, step: 1, stepper: false, disabled: false },
)
const emit = defineEmits<{ 'update:modelValue': [number] }>()
const { t, locale } = useI18n()

const comma = computed(() => new Intl.NumberFormat(locale.value).format(1.1).includes(','))
const format = (v: number) => (comma.value ? formatDecimal(v) : formatDecimal(v).replace(',', '.'))

const text = ref(format(props.modelValue))
const invalid = ref(false)

const allowed = (v: number | null): v is number => v !== null && (props.min === undefined || v >= props.min)

function reset() {
  text.value = format(props.modelValue)
  invalid.value = false
}

// Cambios hechos desde afuera (gizmo, deshacer, otra pieza). Si el texto ya vale eso, se respeta lo escrito ("2,")
watch(
  () => props.modelValue,
  (value) => {
    const current = parseDecimal(text.value)
    if (current === null || Math.abs(current - value) > 1e-4) reset()
  },
)
watch(comma, reset)

function apply(value: string) {
  text.value = value
  const n = parseDecimal(value)
  invalid.value = !allowed(n)
  if (allowed(n)) emit('update:modelValue', n)
}

function nudge(direction: 1 | -1) {
  const base = parseDecimal(text.value) ?? props.modelValue
  let next = Number((base + direction * props.step).toFixed(4))
  if (props.min !== undefined) next = Math.max(props.min, next)
  apply(format(next))
}

function onKeyDown(e: KeyboardEvent) {
  const input = e.target as HTMLInputElement
  // El punto del teclado numérico escribe la coma (se mira `key`: sin Bloq Num esa tecla es Supr)
  if (comma.value && e.code === 'NumpadDecimal' && (e.key === '.' || e.key === 'Decimal')) {
    e.preventDefault()
    input.setRangeText(',', input.selectionStart ?? 0, input.selectionEnd ?? 0, 'end')
    apply(input.value)
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    nudge(e.key === 'ArrowUp' ? 1 : -1)
  } else if (e.key === 'Enter') {
    input.blur()
  }
}
</script>

<template>
  <div class="flex min-w-0 items-center gap-1">
    <button v-if="stepper" type="button" class="icon-btn border border-line" :disabled="disabled" :aria-label="t('cubicador.edit.less', { name: label })" @click="nudge(-1)">
      <Minus class="size-4" />
    </button>
    <input
      type="text"
      class="input numeric min-w-0 flex-1 px-2 text-center"
      :inputmode="min !== undefined && min >= 0 ? 'decimal' : 'text'"
      autocomplete="off"
      spellcheck="false"
      :value="text"
      :disabled="disabled"
      :aria-label="label"
      :aria-invalid="invalid"
      @input="apply(($event.target as HTMLInputElement).value)"
      @keydown="onKeyDown"
      @blur="reset"
    />
    <button v-if="stepper" type="button" class="icon-btn border border-line" :disabled="disabled" :aria-label="t('cubicador.edit.more', { name: label })" @click="nudge(1)">
      <Plus class="size-4" />
    </button>
  </div>
</template>
