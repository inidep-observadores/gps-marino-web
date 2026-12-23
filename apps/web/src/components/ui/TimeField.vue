<script setup lang="ts">
import { onDeactivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Clock, Minus, Plus } from '@lucide/vue'
import { maskTime, readTime } from '@gpsm/shared'
import BaseSheet from '@/components/ui/BaseSheet.vue'

/**
 * Hora escrita como `HH:MM:SS` (los dos puntos se ponen solos) o ajustada con botones grandes en un panel
 * propio, con los colores del tema. El valor es `HH:MM:SS`; lo que no es una hora se entrega tal cual.
 */
const model = defineModel<string>({ required: true })
defineProps<{ id: string; label: string; invalid?: boolean }>()
const { t } = useI18n()

const text = ref(model.value)
watch(model, (value) => {
  if (value !== (readTime(text.value) ?? text.value)) text.value = value
})

function emit(value: string) {
  if (value !== model.value) model.value = value
}

function onInput(e: Event) {
  const input = e.target as HTMLInputElement
  text.value = input.value = maskTime(input.value)
  if (text.value.length === 8) emit(readTime(text.value) ?? text.value)
}

function commit() {
  const time = readTime(text.value)
  if (time) text.value = time
  emit(time ?? text.value)
}

const PARTS = [
  { key: 'hours', max: 23 },
  { key: 'minutes', max: 59 },
  { key: 'seconds', max: 59 },
] as const
const two = (n: number) => String(n).padStart(2, '0')
const open = ref(false)
const parts = ref([0, 0, 0])

const now = () => {
  const d = new Date()
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
}

function show() {
  parts.value = readTime(text.value)?.split(':').map(Number) ?? now()
  open.value = true
}

/** Da la vuelta en los extremos: de 59 pasa a 00. */
function step(i: number, by: number) {
  const size = PARTS[i]!.max + 1
  parts.value[i] = (parts.value[i]! + by + size) % size
}

function type(i: number, e: Event) {
  const input = e.target as HTMLInputElement
  const digits = input.value.replace(/\D/g, '').slice(-2)
  parts.value[i] = Math.min(Number(digits), PARTS[i]!.max)
  input.value = digits
}

function accept() {
  text.value = parts.value.map(two).join(':')
  emit(text.value)
  open.value = false
}

onDeactivated(() => (open.value = false))
</script>

<template>
  <div class="min-w-0">
    <div class="input-group">
      <input
        :id="id"
        :value="text"
        class="input numeric h-12 pr-10 pl-2.5 text-[0.9rem]!"
        inputmode="numeric"
        maxlength="8"
        autocomplete="off"
        enterkeyhint="done"
        placeholder="hh:mm:ss"
        :aria-invalid="invalid"
        @focus="($event.target as HTMLInputElement).select()"
        @input="onInput"
        @blur="commit"
        @keydown.enter="commit"
      />
      <button type="button" class="icon-btn absolute right-0.5" :aria-label="t('dateTime.openTime', { field: label })" @click="show">
        <Clock class="size-5" aria-hidden="true" />
      </button>
    </div>

    <Teleport to="body">
      <BaseSheet v-if="open" v-model:open="open" :title="label">
        <div class="flex flex-col gap-4">
          <div class="grid grid-cols-3 gap-3">
            <div v-for="(p, i) in PARTS" :key="p.key" class="flex flex-col items-center gap-2">
              <span class="eyebrow">{{ t(`dateTime.${p.key}`) }}</span>
              <button type="button" class="btn-secondary h-14 w-full" :aria-label="t('dateTime.more', { part: t(`dateTime.${p.key}`) })" @click="step(i, 1)">
                <Plus class="size-6" aria-hidden="true" />
              </button>
              <input
                :value="two(parts[i]!)"
                class="input numeric h-16 text-center text-3xl!"
                inputmode="numeric"
                :aria-label="t(`dateTime.${p.key}`)"
                @focus="($event.target as HTMLInputElement).select()"
                @input="type(i, $event)"
                @blur="($event.target as HTMLInputElement).value = two(parts[i]!)"
              />
              <button type="button" class="btn-secondary h-14 w-full" :aria-label="t('dateTime.less', { part: t(`dateTime.${p.key}`) })" @click="step(i, -1)">
                <Minus class="size-6" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" class="btn-secondary h-12" @click="parts = now()">{{ t('dateTime.now') }}</button>
            <button type="button" class="btn-primary h-12" @click="accept">{{ t('dateTime.accept') }}</button>
          </div>
        </div>
      </BaseSheet>
    </Teleport>
  </div>
</template>
