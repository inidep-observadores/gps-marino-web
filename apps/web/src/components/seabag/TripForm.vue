<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Minus, Plus } from '@lucide/vue'
import { FISHERIES, TRIP_DAYS, clampDays, isDay, type Fishery, type SeaBagTrip } from '@gpsm/shared'
import DateField from '@/components/ui/DateField.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

/** Datos de la marea (pesquería, días y avión): para armar la lista o cambiarlos. */
const props = defineProps<{ trip: SeaBagTrip | null; submitLabel: string }>()
const emit = defineEmits<{ save: [SeaBagTrip] }>()
const { t } = useI18n()

const fishery = ref<Fishery | null>(props.trip?.fishery ?? null)
const days = ref(String(props.trip?.days ?? TRIP_DAYS.default))
const flight = ref<'yes' | 'no'>(props.trip?.flight ? 'yes' : 'no')
const departure = ref(props.trip?.departure ?? '')
const missing = ref(false)

const step = (by: number) => (days.value = String(clampDays(Number(days.value || TRIP_DAYS.default) + by)))

function save() {
  if (!fishery.value) {
    missing.value = true
    return
  }
  emit('save', { fishery: fishery.value, days: clampDays(Number(days.value || Number.NaN)), flight: flight.value === 'yes', ...(isDay(departure.value) && { departure: departure.value }) })
}
</script>

<template>
  <form class="flex flex-col gap-5" @submit.prevent="save">
    <fieldset class="field">
      <legend class="field-label mb-2">{{ t('seabag.fishery') }}</legend>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <button
          v-for="f in FISHERIES"
          :key="f"
          type="button"
          class="chip h-12 justify-center"
          :aria-pressed="fishery === f"
          @click="(fishery = f), (missing = false)"
        >
          {{ t(`seabag.fisheries.${f}`) }}
        </button>
      </div>
      <p v-if="missing" class="mt-1 text-xs font-medium text-stop" role="alert">{{ t('seabag.fisheryMissing') }}</p>
    </fieldset>

    <div class="field">
      <label class="field-label" for="seabag-days">{{ t('seabag.days') }}</label>
      <div class="flex items-center gap-2">
        <button type="button" class="btn-secondary size-12 px-0" :aria-label="t('seabag.lessDays')" @click="step(-1)"><Minus class="size-5" /></button>
        <input id="seabag-days" v-model="days" class="input numeric h-12 text-center" inputmode="numeric" maxlength="3" />
        <button type="button" class="btn-secondary size-12 px-0" :aria-label="t('seabag.moreDays')" @click="step(1)"><Plus class="size-5" /></button>
      </div>
    </div>

    <div class="field">
      <label class="field-label" for="seabag-departure">{{ t('seabag.departure') }}</label>
      <DateField id="seabag-departure" v-model="departure" :label="t('seabag.departure')" clearable />
    </div>

    <div class="field">
      <span class="field-label">{{ t('seabag.flight') }}</span>
      <SegmentedControl
        v-model="flight"
        :label="t('seabag.flight')"
        :options="[
          { value: 'yes', label: t('seabag.yes') },
          { value: 'no', label: t('seabag.no') },
        ]"
      />
    </div>

    <button type="submit" class="btn-primary h-12 w-full">{{ submitLabel }}</button>
  </form>
</template>
