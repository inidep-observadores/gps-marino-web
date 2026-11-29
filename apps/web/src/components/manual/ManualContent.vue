<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Download, ListTree, Search, X } from '@lucide/vue'
import { manualHtml } from '@/logic/manualHtml'
import { highlightRuns, manualSections, searchManual, searchTerms, type ManualResult } from '@/logic/manualSearch'
import { downloadFile } from '@/services/files'
import { useToastStore } from '@/stores/toast'
import { useUiStore } from '@/stores/ui'
import { chapterOf } from './chapters'
// Se genera con `pnpm manual:pdf` desde el mismo texto que se ve aquí
import pdfUrl from './manual.es.pdf?url'
import source from './manual.es.md?raw'

/** Manual de toda la app, con buscador. Se abre en el capítulo de la pantalla desde la que se pidió. Solo en español. */
const { t, locale } = useI18n()
const ui = useUiStore()
const toast = useToastStore()

// Se pide con `fetch` (lo atiende el service worker, también sin conexión): un enlace con `download` no pasa por él
async function downloadPdf() {
  try {
    const response = await fetch(pdfUrl)
    if (!response.ok) throw new Error(String(response.status))
    downloadFile(new File([await response.blob()], 'Manual-Kit-a-Bordo.pdf', { type: 'application/pdf' }))
  } catch {
    toast.push(t('manual.pdfError'), { tone: 'warning' })
  }
}

const images = import.meta.glob<string>('./img/*', { eager: true, query: '?url', import: 'default' })
const html = manualHtml(source, (name) => images[`./img/${name}`])
const sections = manualSections(html)

const body = ref<HTMLElement | null>(null)
const query = ref('')
const reading = ref(false)
const searching = computed(() => query.value.trim().length > 1)
const results = computed(() => (searching.value ? searchManual(sections, query.value) : []))
const summary = computed(() => {
  const n = results.value.length
  if (!n) return t('manual.noResults')
  return t(results.value[0]!.partial ? 'manual.partial' : 'manual.results', { n })
})
const runs = (text: string) => highlightRuns(text, searchTerms(query.value))

function clearHits() {
  for (const mark of body.value?.querySelectorAll('mark.manual-hit') ?? []) {
    const parent = mark.parentNode!
    mark.replaceWith(mark.textContent ?? '')
    parent.normalize()
  }
}
watch(query, () => {
  reading.value = false
  clearHits()
})

/** El título del apartado y lo que le sigue, hasta el próximo título. */
function sectionElements(id: string): Element[] {
  const heading = body.value?.querySelector(`[id="${CSS.escape(id)}"]`)
  if (!heading) return []
  const elements: Element[] = [heading]
  for (let el = heading.nextElementSibling; el && !/^H[23]$/.test(el.tagName); el = el.nextElementSibling) elements.push(el)
  return elements
}

function highlight(element: Element, terms: string[]) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  for (const node of nodes) {
    const parts = highlightRuns(node.textContent ?? '', terms)
    if (!parts.some((p) => p.hit)) continue
    node.replaceWith(
      ...parts.map((p) => {
        if (!p.hit) return document.createTextNode(p.text)
        const mark = document.createElement('mark')
        mark.className = 'manual-hit'
        mark.textContent = p.text
        return mark
      }),
    )
  }
}

async function openResult(result: ManualResult) {
  reading.value = true
  ;(document.activeElement as HTMLElement | null)?.blur() // esconde el teclado del teléfono
  await nextTick()
  clearHits()
  const terms = searchTerms(query.value)
  const elements = sectionElements(result.id)
  if (!elements.length) return
  elements.forEach((el) => highlight(el, terms))
  // El bloque donde aparecen más palabras distintas; si no, el título
  const distinct = (el: Element) => new Set([...el.querySelectorAll('mark.manual-hit')].map((m) => m.textContent?.toLowerCase())).size
  const [heading, ...rest] = elements
  let target = heading!
  let best = distinct(target)
  for (const el of rest.flatMap((e) => (/^(UL|OL|TABLE)$/.test(e.tagName) ? [...e.querySelectorAll('li, tr')] : [e]))) {
    if (distinct(el) > best) {
      best = distinct(el)
      target = el
    }
  }
  target.scrollIntoView({ block: target === heading ? 'start' : 'center' })
}

onMounted(async () => {
  const chapter = chapterOf(ui.view)
  if (!chapter) return
  await nextTick()
  // La hoja termina de abrirse antes de poder desplazarla
  requestAnimationFrame(() => goTo(chapter))
})

const goTo = (id: string) => body.value?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' })

async function toTop() {
  query.value = ''
  await nextTick()
  body.value?.closest('.sheet-body')?.scrollTo({ top: 0 })
}

// Los enlaces del índice navegan dentro del manual, sin cambiar la dirección (la app usa el hash para las pestañas)
function onClick(e: MouseEvent) {
  const href = (e.target as HTMLElement).closest('a')?.getAttribute('href')
  if (!href?.startsWith('#')) return
  e.preventDefault()
  goTo(decodeURIComponent(href.slice(1)))
}
</script>

<template>
  <!-- Alto fijo: la hoja no salta al pasar del texto a los resultados -->
  <div class="min-h-[70dvh]">
    <!-- El buscador queda fijo arriba mientras se lee -->
    <div class="sticky -top-5 z-10 -mx-5 -mt-5 flex flex-col gap-1.5 border-b border-line bg-surface px-5 py-2.5">
      <div class="flex items-center gap-2">
        <div class="input-group min-w-0 flex-1">
          <Search class="input-icon" aria-hidden="true" />
          <input
            v-model="query"
            type="search"
            class="input pr-10 pl-10"
            enterkeyhint="search"
            autocomplete="off"
            :placeholder="t('manual.search')"
            :aria-label="t('manual.search')"
            @keydown.enter.prevent="results.length && openResult(results[0]!)"
          />
          <button v-if="query" type="button" class="icon-btn absolute right-0.5" :aria-label="t('manual.clear')" @click="query = ''">
            <X class="size-4" />
          </button>
        </div>
        <button type="button" class="chip h-11" :aria-label="t('manual.index')" :title="t('manual.index')" @click="toTop">
          <ListTree class="size-4" aria-hidden="true" /><span class="max-sm:hidden">{{ t('manual.index') }}</span>
        </button>
        <button type="button" class="chip h-11" :aria-label="t('manual.pdf')" :title="t('manual.pdf')" @click="downloadPdf">
          <Download class="size-4" aria-hidden="true" />PDF
        </button>
      </div>
      <button v-if="searching && reading" type="button" class="btn-ghost self-start" @click="((reading = false), clearHits())">
        <ArrowLeft class="size-4" aria-hidden="true" />{{ t('manual.back', { n: results.length }) }}
      </button>
    </div>

    <p v-if="locale !== 'es'" class="text-caption mt-3">{{ t('manual.spanishOnly') }}</p>

    <div v-if="searching && !reading" class="flex flex-col gap-2 pt-3">
      <p class="text-caption" aria-live="polite">{{ summary }}</p>
      <ul v-if="results.length" class="list shrink-0">
        <li v-for="r in results" :key="r.id">
          <button type="button" class="list-row flex-col !items-start !gap-0.5" @click="openResult(r)">
            <span class="text-sm font-semibold">
              <template v-for="(p, i) in runs(r.title)" :key="i"><mark v-if="p.hit" class="manual-hit">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template>
            </span>
            <span v-if="r.chapter !== r.title" class="text-xs text-accent">{{ r.chapter }}</span>
            <span class="text-caption">
              <template v-for="(p, i) in runs(r.snippet)" :key="i"><mark v-if="p.hit" class="manual-hit">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template>
            </span>
          </button>
        </li>
      </ul>
    </div>

    <!-- eslint-disable-next-line vue/no-v-html : texto propio de la app -->
    <article v-show="!searching || reading" ref="body" class="manual mx-auto max-w-3xl pt-3" lang="es" @click="onClick" v-html="html"></article>
  </div>
</template>
