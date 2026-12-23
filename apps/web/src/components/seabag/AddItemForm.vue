<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { BAG_CATEGORIES, addCustomItem, uuidv7, type BagCategory } from '@gpsm/shared'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useSeaBagStore } from '@/stores/seaBag'

/** Elemento propio: queda para las próximas mareas. */
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const bag = useSeaBagStore()

const name = ref('')
const qty = ref('')
const category = ref<BagCategory>('clothing')
const scope = ref<'all' | 'fishery'>('all')
const missing = ref(false)

function save() {
  if (!name.value.trim()) {
    missing.value = true
    return
  }
  const fishery = scope.value === 'fishery' ? bag.state.trip?.fishery : undefined
  bag.apply((s) => addCustomItem(s, { id: uuidv7(), name: name.value, qty: qty.value, category: category.value, ...(fishery && { fishery }) }))
  emit('done')
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="save">
    <div class="field">
      <label class="field-label" for="seabag-name">{{ t('seabag.name') }}</label>
      <input id="seabag-name" v-model="name" class="input" maxlength="80" autocomplete="off" @input="missing = false" />
      <p v-if="missing" class="text-xs font-medium text-stop" role="alert">{{ t('seabag.nameMissing') }}</p>
    </div>
    <div class="field">
      <label class="field-label" for="seabag-category">{{ t('seabag.category') }}</label>
      <select id="seabag-category" v-model="category" class="input">
        <option v-for="c in BAG_CATEGORIES" :key="c" :value="c">{{ t(`seabag.categories.${c}`) }}</option>
      </select>
    </div>
    <div class="field">
      <label class="field-label" for="seabag-new-qty">{{ t('seabag.quantityOptional') }}</label>
      <input id="seabag-new-qty" v-model="qty" class="input" maxlength="40" autocomplete="off" />
    </div>
    <div v-if="bag.state.trip" class="field">
      <span class="field-label">{{ t('seabag.scope') }}</span>
      <SegmentedControl
        v-model="scope"
        :label="t('seabag.scope')"
        :options="[
          { value: 'all', label: t('seabag.scopeAll') },
          { value: 'fishery', label: t(`seabag.fisheries.${bag.state.trip.fishery}`) },
        ]"
      />
    </div>
    <button type="submit" class="btn-primary h-12 w-full">{{ t('seabag.add') }}</button>
  </form>
</template>
