<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Calculator } from '@lucide/vue'
import { captureFactor, parseDecimal, parseKg } from '@gpsm/cubicador'

/** Factor de captura a partir de una captura conocida: kilos ÷ volumen que ocuparon. */
const props = defineProps<{ volume: { name: string; value: number } | null }>()
const emit = defineEmits<{ use: [number] }>()
const { t, locale } = useI18n()

const open = ref(false)
const kgText = ref('')
const m3Text = ref('')
const kg = computed(() => parseKg(kgText.value))
const m3 = computed(() => parseDecimal(m3Text.value))
const factor = computed(() => captureFactor(kg.value, m3.value))

const short = (v: number) => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 3, useGrouping: false }).format(v)

function useVolume() {
  if (props.volume) m3Text.value = short(Math.round(props.volume.value * 100) / 100)
}

function apply() {
  if (!factor.value) return
  emit('use', factor.value)
  open.value = false
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <button type="button" class="btn-ghost self-start" :aria-expanded="open" @click="open = !open">
      <Calculator class="size-4" aria-hidden="true" />{{ t('cubicador.factor.open') }}
    </button>
    <!-- Intro dentro de la calculadora usa el resultado; no guarda el formulario -->
    <div v-if="open" class="panel-section" @keydown.enter.prevent="apply">
      <div class="grid grid-cols-2 gap-2">
        <label class="flex flex-col gap-1">
          <span class="field-label">{{ t('cubicador.factor.kg') }}</span>
          <input v-model="kgText" type="text" inputmode="decimal" autocomplete="off" class="input" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="field-label">{{ t('cubicador.factor.volume') }}</span>
          <input v-model="m3Text" type="text" inputmode="decimal" autocomplete="off" class="input" />
        </label>
      </div>
      <button v-if="volume" type="button" class="chip h-auto min-h-9 self-start py-1.5 text-left" @click="useVolume">
        {{ t('cubicador.factor.useVolume', { name: volume.name, value: short(Math.round(volume.value * 100) / 100) }) }}
      </button>
      <p class="text-caption">{{ t('cubicador.factor.hint') }}</p>
      <div class="flex items-center justify-between gap-2" aria-live="polite">
        <span v-if="factor && kg && m3" class="numeric text-sm">
          {{ short(kg / 1000) }} t ÷ {{ short(m3) }} m³ = <strong>{{ short(factor) }} t/m³</strong>
        </span>
        <span v-else class="text-caption">{{ t('cubicador.factor.incomplete') }}</span>
        <button type="button" class="btn-primary shrink-0" :disabled="!factor" @click="apply">{{ t('cubicador.factor.use') }}</button>
      </div>
    </div>
  </div>
</template>
