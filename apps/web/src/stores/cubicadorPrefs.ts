import { PASOS_CM, type LevelReference } from '@gpsm/cubicador'
import { defineStore } from 'pinia'
import { reactive, watch } from 'vue'
import { readJson, writeJson } from '@/composables/storage'

/** Preferencias del Cubicador propias de ESTE dispositivo (no se sincronizan). */
export const CUBICADOR_PREFS_KEY = 'gpsm.cubicador.prefs.v1'

export interface CubicadorPrefs {
  showDimensions: boolean
  /** Ayuda del visor desplegada. */
  viewerHelp: boolean
  levelReference: LevelReference
  calibrationStepCm: number
  /** Qué incluye la imagen exportada. */
  imageGrid: boolean
  imageAxes: boolean
}

export const useCubicadorPrefsStore = defineStore('cubicadorPrefs', () => {
  const saved = readJson<CubicadorPrefs>(CUBICADOR_PREFS_KEY)
  const step = saved.calibrationStepCm
  const prefs = reactive<CubicadorPrefs>({
    showDimensions: saved.showDimensions ?? true,
    viewerHelp: saved.viewerHelp ?? true,
    levelReference: saved.levelReference === 'arriba' ? 'arriba' : 'fondo',
    calibrationStepCm: step !== undefined && (PASOS_CM as readonly number[]).includes(step) ? step : 10,
    imageGrid: saved.imageGrid ?? true,
    imageAxes: saved.imageAxes ?? true,
  })

  watch(prefs, () => writeJson(CUBICADOR_PREFS_KEY, prefs))

  return { prefs }
})
