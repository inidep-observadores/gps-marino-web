/**
 * Cuándo es seguro aplicar una versión nueva de la app (recarga la página): no mientras se graba una derrota ni mientras
 * hay una hoja abierta (un formulario a medio llenar se perdería).
 */
export function canApplyUpdate(state: { recording: boolean; sheetOpen: boolean }): boolean {
  return !state.recording && !state.sheetOpen
}

/** Cada cuánto se busca una versión nueva con la app abierta (ms). */
export const UPDATE_CHECK_MS = 60 * 60 * 1000
