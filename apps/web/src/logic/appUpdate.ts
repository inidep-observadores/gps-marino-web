/**
 * Cuándo es seguro aplicar una versión nueva de la app (recarga la página): no mientras se graba una derrota, hay una
 * hoja abierta (un formulario a medio llenar se perdería) o quedan cambios sin guardar en la base.
 */
export function canApplyUpdate(state: { recording: boolean; sheetOpen: boolean; unsaved?: boolean }): boolean {
  return !state.recording && !state.sheetOpen && !state.unsaved
}

/** Cada cuánto se busca una versión nueva con la app abierta (ms). */
export const UPDATE_CHECK_MS = 60 * 60 * 1000
