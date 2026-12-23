<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Share2 } from '@lucide/vue'
import { orderText, seaBagOrders, togglePacked, type OrderGroup } from '@gpsm/shared'
import { useCopy } from '@/composables/useCopy'
import { useSeaBagStore } from '@/stores/seaBag'
import BagRow from './BagRow.vue'

/** Lo pendiente que no depende solo del observador, agrupado por a quién pedirlo; cada grupo se comparte por separado. */
const emit = defineEmits<{ options: [string] }>()
const { t } = useI18n()
const bag = useSeaBagStore()
const copy = useCopy()

const groups = computed(() => seaBagOrders(bag.items))
const heading = (g: OrderGroup) => t(`seabag.order.groups.${g}`)

async function share(only?: OrderGroup) {
  const trip = bag.state.trip
  if (!trip) return
  const title = `${t('nav.seabag')} · ${t(`seabag.fisheries.${trip.fishery}`)} · ${t('seabag.daysCount', trip.days)}`
  const chosen = groups.value.filter((g) => !only || g.group === only)
  const text = orderText(title, chosen.map((g) => ({ heading: heading(g.group), items: g.items })))
  if (typeof navigator.share !== 'function') return copy(text)
  try {
    await navigator.share({ text })
  } catch (e) {
    // Cerrar el menú de compartir no es un error
    if (!(e instanceof Error && e.name === 'AbortError')) await copy(text)
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-caption">{{ t('seabag.order.hint') }}</p>
    <p v-if="!groups.length" class="card card-body text-center text-sm text-ink-muted">{{ t('seabag.order.empty') }}</p>
    <template v-else>
      <section v-for="g in groups" :key="g.group" class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="card-title">{{ heading(g.group) }} <span class="numeric text-xs text-ink-subtle">{{ g.items.length }}</span></h3>
          <button type="button" class="btn-secondary" :aria-label="t('seabag.order.shareGroup', { name: heading(g.group) })" @click="share(g.group)">
            <Share2 class="size-4" aria-hidden="true" />{{ t('seabag.order.share') }}
          </button>
        </div>
        <ul class="list">
          <BagRow
            v-for="item in g.items"
            :key="item.id"
            :item="item"
            :flying="false"
            @toggle="bag.apply((s) => togglePacked(s, item.id))"
            @options="emit('options', item.id)"
          />
        </ul>
      </section>
      <button type="button" class="btn-primary h-12 w-full" @click="share()"><Share2 class="size-4" aria-hidden="true" />{{ t('seabag.order.shareAll') }}</button>
    </template>
  </div>
</template>
