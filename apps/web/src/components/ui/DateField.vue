<script setup lang="ts">
import { computed, onDeactivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from '@lucide/vue'
import { addMonths, maskDate, monthGrid, readDate, writeDate } from '@gpsm/shared'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import { localDay } from '@/logic/localDay'

/**
 * Fecha escrita como `dd/mm/aaaa` (las barras se ponen solas) o elegida en un calendario propio: el del
 * navegador no respeta el tema nocturno. El valor es `AAAA-MM-DD` o vacío; si lo escrito no es una fecha,
 * se entrega tal cual para que quien lo use lo rechace.
 */
const model = defineModel<string>({ required: true })
defineProps<{ id: string; label: string; invalid?: boolean; clearable?: boolean }>()
const { t, locale } = useI18n()

const text = ref(writeDate(model.value))
const wrong = ref(false)
watch(model, (value) => {
  const typed = readDate(text.value) ?? text.value
  // Lo que se está escribiendo (o quedó mal escrito) no se pisa
  if (value === typed || (wrong.value && !value)) return
  text.value = writeDate(value)
  wrong.value = false
})

function emit(value: string) {
  if (value !== model.value) model.value = value
}

function onInput(e: Event) {
  const input = e.target as HTMLInputElement
  text.value = input.value = maskDate(input.value)
  wrong.value = false
  const day = readDate(text.value)
  if (day) emit(day)
}

function commit() {
  const day = readDate(text.value)
  wrong.value = !day && text.value !== ''
  emit(day ?? text.value)
}

const open = ref(false)
const shown = ref(localDay())
const today = ref(localDay())
const grid = computed(() => monthGrid(shown.value))
const utc = (day: string) => new Date(`${day}T00:00:00Z`)
const month = computed(() => new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(shown.value)))
const weekdays = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' })
  // 2024-01-01 fue lunes
  return Array.from({ length: 7 }, (_, i) => format.format(utc(`2024-01-0${i + 1}`)).replace('.', ''))
})
const fullName = (day: string) => new Intl.DateTimeFormat(locale.value, { dateStyle: 'full', timeZone: 'UTC' }).format(utc(day))
const selected = computed(() => readDate(text.value))
const move = (months: number) => (shown.value = addMonths(shown.value, months))

function show() {
  today.value = localDay()
  shown.value = selected.value ?? today.value
  open.value = true
}

function pick(day: string) {
  text.value = writeDate(day)
  wrong.value = false
  emit(day)
  open.value = false
}

onDeactivated(() => (open.value = false))

const NAV = [
  { months: -12, icon: ChevronsLeft, key: 'previousYear' },
  { months: -1, icon: ChevronLeft, key: 'previousMonth' },
  { months: 1, icon: ChevronRight, key: 'nextMonth' },
  { months: 12, icon: ChevronsRight, key: 'nextYear' },
] as const
</script>

<template>
  <div class="min-w-0">
    <div class="input-group">
      <input
        :id="id"
        :value="text"
        class="input numeric h-12 pr-10 pl-2.5 text-[0.9rem]!"
        inputmode="numeric"
        maxlength="10"
        autocomplete="off"
        enterkeyhint="done"
        :placeholder="t('dateTime.datePlaceholder')"
        :aria-invalid="invalid || wrong"
        @focus="($event.target as HTMLInputElement).select()"
        @input="onInput"
        @blur="commit"
        @keydown.enter="commit"
      />
      <button type="button" class="icon-btn absolute right-0.5" :aria-label="t('dateTime.openCalendar', { field: label })" @click="show">
        <CalendarDays class="size-5" aria-hidden="true" />
      </button>
    </div>
    <p v-if="wrong && !invalid" class="mt-1 text-xs text-stop" role="alert">{{ t('dateTime.invalidDate') }}</p>

    <Teleport to="body">
      <BaseSheet v-if="open" v-model:open="open" :title="label">
        <div class="flex flex-col gap-3 select-none">
          <div class="flex items-center gap-1">
            <button v-for="n in NAV.slice(0, 2)" :key="n.key" type="button" class="icon-btn size-11" :aria-label="t(`dateTime.${n.key}`)" @click="move(n.months)">
              <component :is="n.icon" class="size-5" aria-hidden="true" />
            </button>
            <p class="flex-1 text-center text-sm font-semibold first-letter:uppercase" aria-live="polite">{{ month }}</p>
            <button v-for="n in NAV.slice(2)" :key="n.key" type="button" class="icon-btn size-11" :aria-label="t(`dateTime.${n.key}`)" @click="move(n.months)">
              <component :is="n.icon" class="size-5" aria-hidden="true" />
            </button>
          </div>
          <div class="grid grid-cols-7 gap-1">
            <span v-for="w in weekdays" :key="w" class="eyebrow py-1 text-center" aria-hidden="true">{{ w }}</span>
            <button
              v-for="d in grid"
              :key="d.day"
              type="button"
              class="calendar-day"
              :class="{ 'calendar-day-outside': d.outside, 'calendar-day-today': d.day === today }"
              :aria-pressed="d.day === selected"
              :aria-label="fullName(d.day)"
              @click="pick(d.day)"
            >
              {{ d.number }}
            </button>
          </div>
          <div class="grid gap-2" :class="clearable ? 'grid-cols-2' : 'grid-cols-1'">
            <button v-if="clearable" type="button" class="btn-secondary h-12" @click="pick('')">{{ t('dateTime.clear') }}</button>
            <button type="button" class="btn-secondary h-12" @click="pick(today)">{{ t('dateTime.today') }}</button>
          </div>
        </div>
      </BaseSheet>
    </Teleport>
  </div>
</template>
