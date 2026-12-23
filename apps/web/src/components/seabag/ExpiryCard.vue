<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { EXPIRY_DOCS, setExpiry, type ExpiryDoc, type ExpiryStatus, type SeaBagExpiry } from '@gpsm/shared'
import DateField from '@/components/ui/DateField.vue'
import { useSeaBagStore } from '@/stores/seaBag'

/** Vencimientos de los documentos de embarque, con aviso si no alcanzan hasta el regreso. */
defineProps<{ entries: SeaBagExpiry[]; returnText: string }>()
const { t } = useI18n()
const bag = useSeaBagStore()

const TONE: Record<ExpiryStatus, string> = { none: 'text-ink-subtle', expired: 'text-stop', trip: 'text-stop', soon: 'text-caution', ok: 'text-go' }
const set = (doc: ExpiryDoc, day: string) => bag.apply((s) => setExpiry(s, doc, day))
</script>

<template>
  <section class="card card-body flex flex-col gap-4">
    <div>
      <h2 class="card-title">{{ t('seabag.expiry.title') }}</h2>
      <p class="text-caption">{{ returnText }}</p>
    </div>
    <div v-for="(doc, i) in EXPIRY_DOCS" :key="doc" class="field">
      <label class="field-label" :for="`seabag-${doc}`">{{ t(`seabag.expiry.docs.${doc}`) }}</label>
      <DateField
        :id="`seabag-${doc}`"
        :label="t(`seabag.expiry.docs.${doc}`)"
        :model-value="entries[i]?.date ?? ''"
        clearable
        @update:model-value="set(doc, $event)"
      />
      <p class="text-xs font-semibold" :class="TONE[entries[i]?.status ?? 'none']">{{ t(`seabag.expiry.status.${entries[i]?.status ?? 'none'}`) }}</p>
    </div>
  </section>
</template>
