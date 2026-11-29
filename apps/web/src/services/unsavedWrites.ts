import { ref } from 'vue'

/**
 * Hay cambios que todavía no llegaron a la base (guardado diferido o en curso). Lo consulta la actualización automática
 * para no recargar la app en ese momento, sin tener que cargar el módulo que escribe.
 */
export const unsavedWrites = ref(false)
