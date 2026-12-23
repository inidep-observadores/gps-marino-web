<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Backpack, ChevronDown, Pencil, Plus, RotateCcw, ScanEye, Send, TriangleAlert } from '@lucide/vue'
import { BAG_CATEGORIES, newTide, returnDay, seaBagExpiry, seaBagOrders, setTrip, togglePacked, toggleTask, type BagCategory, type SeaBagItem, type SeaBagTrip, type TaskMoment } from '@gpsm/shared'
import AddItemForm from '@/components/seabag/AddItemForm.vue'
import BagRow from '@/components/seabag/BagRow.vue'
import CheckMark from '@/components/seabag/CheckMark.vue'
import ExpiryCard from '@/components/seabag/ExpiryCard.vue'
import ItemOptions from '@/components/seabag/ItemOptions.vue'
import LastLook from '@/components/seabag/LastLook.vue'
import OrderList from '@/components/seabag/OrderList.vue'
import TripForm from '@/components/seabag/TripForm.vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import { useConfirm } from '@/composables/useConfirm'
import { formatDay, localDay } from '@/logic/localDay'
import { useSeaBagStore } from '@/stores/seaBag'

/**
 * Bolso de marea: la lista para preparar el viaje según la pesquería, más las tareas de antes, a bordo y al volver.
 */
const { t, locale } = useI18n()
const bag = useSeaBagStore()
const confirm = useConfirm()

type Tab = TaskMoment | 'bag'
type Filter = 'missing' | 'all' | 'consult'
const tab = ref<Tab>('bag')
const filter = ref<Filter>('all')
const FILTERS: Filter[] = ['missing', 'all', 'consult']

/** Se renueva al volver a la vista: la app puede quedar abierta varios días. */
const today = ref(localDay())
onMounted(() => void bag.load())
onActivated(() => {
  today.value = localDay()
  void bag.load()
})

const trip = computed(() => bag.state.trip)
const going = computed(() => bag.items.filter((x) => !x.excluded))
const excluded = computed(() => bag.items.filter((x) => x.excluded))
const percent = computed(() => (bag.progress.total ? Math.round((bag.progress.packed / bag.progress.total) * 100) : 0))

const matches = (x: SeaBagItem) => (filter.value === 'all' ? true : filter.value === 'missing' ? !x.packed : x.consult)
const groups = computed(() =>
  BAG_CATEGORIES.map((category) => {
    const all = going.value.filter((x) => x.category === category)
    return { category, total: all.length, packed: all.filter((x) => x.packed).length, items: all.filter(matches) }
  }).filter((g) => g.items.length),
)

// Una categoría completa se pliega sola; lo que el usuario abre o cierra a mano manda.
const manual = ref<Partial<Record<BagCategory, boolean>>>({})
const isOpen = (g: { category: BagCategory; total: number; packed: number }) => manual.value[g.category] ?? (filter.value === 'consult' || g.packed < g.total)
const toggleGroup = (g: { category: BagCategory; total: number; packed: number }) => (manual.value = { ...manual.value, [g.category]: !isOpen(g) })

const tabTasks = computed(() => bag.tasks.filter((x) => x.moment === tab.value))

const expiry = computed(() => seaBagExpiry(bag.state, today.value))
const expiring = computed(() => expiry.value.filter((e) => e.status === 'expired' || e.status === 'trip'))
const returnText = computed(() => (trip.value ? t('seabag.expiry.return', { date: formatDay(returnDay(trip.value, today.value), locale.value) }) : ''))
const orders = computed(() => seaBagOrders(bag.items).reduce((n, g) => n + g.items.length, 0))

// Hojas
const orderOpen = ref(false)
const lastOpen = ref(false)
const optionsId = ref<string | null>(null)
const optionsItem = computed(() => bag.items.find((x) => x.id === optionsId.value) ?? null)
const optionsOpen = computed({ get: () => !!optionsItem.value, set: (v) => !v && (optionsId.value = null) })
const addOpen = ref(false)
const editOpen = ref(false)
onDeactivated(() => {
  optionsId.value = null
  addOpen.value = false
  editOpen.value = false
  orderOpen.value = false
  lastOpen.value = false
})

function start(value: SeaBagTrip) {
  bag.apply((s) => setTrip(s, value))
  editOpen.value = false
}
async function restart() {
  if (!(await confirm({ title: t('seabag.newTideTitle'), message: t('seabag.newTideMessage'), confirmLabel: t('seabag.newTide') }))) return
  bag.apply(newTide)
  manual.value = {}
  filter.value = 'all'
  tab.value = 'bag'
}
</script>

<template>
  <div class="mx-auto flex max-w-2xl flex-col gap-4">
    <h1 class="sr-only">{{ t('nav.seabag') }}</h1>

    <p v-if="!bag.loaded" class="text-caption text-center" role="status">{{ t('common.loading') }}</p>

    <section v-else-if="!trip" class="card card-reveal card-body flex flex-col gap-5">
      <div class="flex items-center gap-4">
        <span class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Backpack class="size-6" aria-hidden="true" /></span>
        <div>
          <h2 class="card-title">{{ t('seabag.setupTitle') }}</h2>
          <p class="text-caption">{{ t('seabag.setupHint') }}</p>
        </div>
      </div>
      <TripForm :trip="null" :submit-label="t('seabag.create')" @save="start" />
    </section>

    <template v-else>
      <section class="card card-body flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="eyebrow">{{ t(`seabag.fisheries.${trip.fishery}`) }} · {{ t('seabag.daysCount', trip.days) }}</p>
            <p class="display text-xl sm:text-2xl" aria-live="polite">
              {{ bag.progress.missing ? t('seabag.missing', bag.progress.missing) : t('seabag.ready') }}
            </p>
          </div>
          <div class="flex shrink-0">
            <button type="button" class="icon-btn" :aria-label="t('seabag.editTrip')" :title="t('seabag.editTrip')" @click="editOpen = true"><Pencil class="size-5" /></button>
            <button type="button" class="icon-btn" :aria-label="t('seabag.newTide')" :title="t('seabag.newTide')" @click="restart"><RotateCcw class="size-5" /></button>
          </div>
        </div>
        <div
          class="h-2.5 overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          :aria-label="t('seabag.progress')"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="percent"
        >
          <div class="h-full rounded-full bg-go transition-all" :style="{ width: `${percent}%` }"></div>
        </div>
        <p class="text-caption">{{ t('seabag.packedOf', { packed: bag.progress.packed, total: bag.progress.total }) }}</p>
        <button v-if="expiring.length" type="button" class="flex min-h-11 items-center gap-2 rounded-xl bg-stop/12 px-3 py-2 text-left text-sm font-semibold text-stop" @click="tab = 'before'">
          <TriangleAlert class="size-5 shrink-0" aria-hidden="true" />{{ t('seabag.expiry.warning', { names: expiring.map((e) => t(`seabag.expiry.docs.${e.doc}`)).join(', ') }) }}
        </button>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="btn-secondary h-12" @click="orderOpen = true">
            <Send class="size-4" aria-hidden="true" />{{ t('seabag.order.title') }}<span class="numeric text-xs text-ink-subtle">{{ orders }}</span>
          </button>
          <button type="button" class="btn-secondary h-12" @click="lastOpen = true"><ScanEye class="size-4" aria-hidden="true" />{{ t('seabag.lastLook.title') }}</button>
        </div>
      </section>

      <SegmentedControl
        v-model="tab"
        :label="t('seabag.moment')"
        :options="[
          { value: 'before', label: t('seabag.moments.before') },
          { value: 'bag', label: t('seabag.moments.bag') },
          { value: 'onboard', label: t('seabag.moments.onboard') },
          { value: 'return', label: t('seabag.moments.return') },
        ]"
      />

      <template v-if="tab === 'bag'">
        <!-- Queda a la vista al desplazarse: avance, filtros y alta -->
        <div class="sticky top-[calc(4rem+1px+env(safe-area-inset-top))] z-20 -mx-1 flex flex-col gap-2 bg-canvas px-1 py-2">
          <div class="h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <div class="h-full rounded-full bg-go transition-all" :style="{ width: `${percent}%` }"></div>
          </div>
          <div class="flex items-center gap-1.5">
            <button v-for="f in FILTERS" :key="f" type="button" class="chip h-11 px-3" :aria-pressed="filter === f" @click="filter = f">
              {{ t(`seabag.filters.${f}`) }}
            </button>
            <button type="button" class="chip ml-auto h-11 px-3" @click="addOpen = true"><Plus class="size-4" aria-hidden="true" />{{ t('seabag.add') }}</button>
          </div>
        </div>
        <p v-if="filter === 'consult'" class="text-caption">{{ t('seabag.consultHint') }}</p>

        <section v-for="g in groups" :key="g.category" class="flex flex-col gap-2">
          <h2>
            <button type="button" class="flex min-h-11 w-full items-center gap-2 px-1 text-left" :aria-expanded="isOpen(g)" @click="toggleGroup(g)">
              <ChevronDown class="size-4 shrink-0 text-ink-subtle transition" :class="!isOpen(g) && '-rotate-90'" aria-hidden="true" />
              <span class="card-title flex-1">{{ t(`seabag.categories.${g.category}`) }}</span>
              <span class="numeric text-xs" :class="g.packed === g.total ? 'font-semibold text-go' : 'text-ink-subtle'">{{ g.packed }}/{{ g.total }}</span>
            </button>
          </h2>
          <ul v-if="isOpen(g)" class="list">
            <BagRow
              v-for="item in g.items"
              :key="item.id"
              :item="item"
              :flying="trip.flight"
              @toggle="bag.apply((s) => togglePacked(s, item.id))"
              @options="optionsId = item.id"
            />
          </ul>
        </section>
        <p v-if="!groups.length" class="card card-body text-center text-sm text-ink-muted">{{ t(`seabag.empty.${filter === 'consult' ? 'consult' : 'missing'}`) }}</p>

        <section v-if="excluded.length" class="flex flex-col gap-2">
          <h2 class="eyebrow px-1">{{ t('seabag.excluded', excluded.length) }}</h2>
          <ul class="list">
            <li v-for="item in excluded" :key="item.id">
              <button type="button" class="list-row min-h-12" @click="optionsId = item.id">
                <span class="min-w-0 flex-1 text-sm text-ink-muted">{{ item.name }}</span>
                <span class="text-xs text-ink-subtle">{{ t(`seabag.excludedBy.${item.excluded}`) }}</span>
              </button>
            </li>
          </ul>
        </section>
      </template>

      <template v-else>
        <ExpiryCard v-if="tab === 'before'" :entries="expiry" :return-text="returnText" />
        <ul class="list">
          <li v-for="task in tabTasks" :key="task.id">
            <button type="button" role="checkbox" class="list-row min-h-14" :aria-checked="task.done" @click="bag.apply((s) => toggleTask(s, task.id))">
              <CheckMark :checked="task.done" />
              <span class="min-w-0 flex-1 text-sm font-medium" :class="task.done ? 'text-ink-subtle line-through' : 'text-ink'">{{ task.text }}</span>
            </button>
          </li>
        </ul>
        <button v-if="tab === 'return'" type="button" class="btn-secondary h-12" @click="addOpen = true">
          <Plus class="size-4" aria-hidden="true" />{{ t('seabag.addMissed') }}
        </button>
      </template>
    </template>

    <BaseSheet v-model:open="addOpen" :title="t('seabag.add')">
      <AddItemForm v-if="addOpen" @done="addOpen = false" />
    </BaseSheet>
    <BaseSheet v-model:open="editOpen" :title="t('seabag.editTrip')">
      <TripForm v-if="editOpen" :trip="trip" :submit-label="t('common.save')" @save="start" />
    </BaseSheet>
    <BaseSheet v-model:open="orderOpen" :title="t('seabag.order.title')">
      <OrderList v-if="orderOpen" @options="optionsId = $event" />
    </BaseSheet>
    <BaseSheet v-model:open="lastOpen" :title="t('seabag.lastLook.title')">
      <LastLook v-if="lastOpen" @done="lastOpen = false" />
    </BaseSheet>
    <BaseSheet v-model:open="optionsOpen" :title="t('seabag.itemTitle')">
      <ItemOptions v-if="optionsItem" :key="optionsItem.id" :item="optionsItem" @done="optionsId = null" />
    </BaseSheet>
  </div>
</template>
