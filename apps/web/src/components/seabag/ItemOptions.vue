<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Ban, CircleSlash, Trash2, Undo2 } from '@lucide/vue'
import { excludeItem, removeCustomItem, setQuantity, type SeaBagItem } from '@gpsm/shared'
import { useConfirm } from '@/composables/useConfirm'
import { useSeaBagStore } from '@/stores/seaBag'

/** Opciones de un elemento: cantidad, dejar de llevarlo (esta marea o nunca) y quitar si es propio. */
const props = defineProps<{ item: SeaBagItem }>()
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const bag = useSeaBagStore()
const confirm = useConfirm()

const qty = ref(props.item.qty)

function saveQuantity() {
  bag.apply((s) => setQuantity(s, props.item.id, qty.value, bag.lang))
  emit('done')
}
function exclude(mode: 'trip' | 'never' | null) {
  bag.apply((s) => excludeItem(s, props.item.id, mode))
  emit('done')
}
async function remove() {
  if (!(await confirm({ title: t('seabag.removeTitle'), message: props.item.name, confirmLabel: t('seabag.remove'), tone: 'danger' }))) return
  bag.apply((s) => removeCustomItem(s, props.item.id))
  emit('done')
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div>
      <p class="card-title">{{ item.name }}</p>
      <p v-if="item.note" class="text-caption">{{ item.note }}</p>
    </div>

    <form class="field" @submit.prevent="saveQuantity">
      <label class="field-label" for="seabag-qty">{{ t('seabag.quantity') }}</label>
      <div class="flex gap-2">
        <input id="seabag-qty" v-model="qty" class="input" maxlength="40" />
        <button type="submit" class="btn-secondary">{{ t('common.save') }}</button>
      </div>
    </form>

    <div class="flex flex-col gap-2">
      <button v-if="item.excluded" type="button" class="btn-primary h-12" @click="exclude(null)">
        <Undo2 class="size-4" aria-hidden="true" />{{ t('seabag.restore') }}
      </button>
      <template v-else>
        <button type="button" class="btn-secondary h-12" @click="exclude('trip')">
          <CircleSlash class="size-4" aria-hidden="true" />{{ t('seabag.skipTrip') }}
        </button>
        <button type="button" class="btn-secondary h-12" @click="exclude('never')">
          <Ban class="size-4" aria-hidden="true" />{{ t('seabag.skipNever') }}
        </button>
      </template>
      <button v-if="item.custom" type="button" class="btn-ghost h-12 text-stop" @click="remove">
        <Trash2 class="size-4" aria-hidden="true" />{{ t('seabag.remove') }}
      </button>
    </div>
  </div>
</template>
