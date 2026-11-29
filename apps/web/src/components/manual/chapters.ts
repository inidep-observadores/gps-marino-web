import type { ViewId } from '@/stores/ui'

/** Ancla del capítulo que explica cada pantalla (ver `manual.es.md`; `tests/manual.test.ts` comprueba que existan). */
export const VIEW_CHAPTERS: Record<ViewId, string> = {
  gps: '4-datos-gps-y-registro-de-posiciones',
  waypoints: '6-ubicaciones',
  map: '7-el-mapa',
  tracks: '10-derrotas',
  tools: '11-herramientas-brújula-conversor-y-beaufort',
  compass: '11-herramientas-brújula-conversor-y-beaufort',
  converter: '11-herramientas-brújula-conversor-y-beaufort',
  beaufort: '11-herramientas-brújula-conversor-y-beaufort',
  cubicador: '12-cubicador-primeros-pasos',
}

export const chapterOf = (view: ViewId): string | undefined => VIEW_CHAPTERS[view]
