/** Deshacer / rehacer del Cubicador: cada entrada es una foto de las piezas (texto JSON). Sin Vue. */
export interface History {
  entries: string[]
  index: number
}

export const HISTORY_LIMIT = 50

export const newHistory = (snapshot: string): History => ({ entries: [snapshot], index: 0 })

/** Agrega una foto (descarta lo que había para rehacer). Sin cambios respecto de la actual, no hace nada. */
export function pushSnapshot(history: History, snapshot: string, limit = HISTORY_LIMIT): History {
  if (snapshot === history.entries[history.index]) return history
  const entries = [...history.entries.slice(0, history.index + 1), snapshot].slice(-limit)
  return { entries, index: entries.length - 1 }
}

export const canUndo = (h: History) => h.index > 0
export const canRedo = (h: History) => h.index < h.entries.length - 1

/** Mueve la posición `step` lugares (-1 deshacer, 1 rehacer); `null` si no se puede. */
export function stepHistory(history: History, step: -1 | 1): History | null {
  const index = history.index + step
  return index >= 0 && index < history.entries.length ? { entries: history.entries, index } : null
}
