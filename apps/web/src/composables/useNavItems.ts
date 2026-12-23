import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { Map as MapIcon, MapPinned, Route as RouteIcon, Satellite, Wrench } from '@lucide/vue'
import type { ViewId } from '@/stores/ui'

export interface NavItem {
  id: ViewId
  label: string
  icon: Component
  /** Vistas que dejan marcada la pestaña (además de `id`). */
  also?: ViewId[]
}

/** Secciones principales (las tres pestañas de la app Flutter, derrotas y herramientas), compartidas por la barra inferior y las pestañas. */
/** Herramientas que se abren desde la pestaña "Herramientas". */
export const TOOL_VIEWS: ViewId[] = ['compass', 'converter', 'beaufort', 'cubicador', 'seabag']

export function isCurrentNav(item: NavItem, view: ViewId): boolean {
  return item.id === view || (item.also?.includes(view) ?? false)
}

export function useNavItems() {
  const { t } = useI18n()
  return computed<NavItem[]>(() => [
    { id: 'gps', label: t('nav.gps'), icon: Satellite },
    { id: 'waypoints', label: t('nav.waypoints'), icon: MapPinned },
    { id: 'map', label: t('nav.map'), icon: MapIcon },
    { id: 'tracks', label: t('nav.tracks'), icon: RouteIcon },
    { id: 'tools', label: t('nav.tools'), icon: Wrench, also: TOOL_VIEWS },
  ])
}
