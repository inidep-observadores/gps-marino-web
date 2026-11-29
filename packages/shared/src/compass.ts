/**
 * Brújula: rumbo magnético a partir del sensor de orientación del dispositivo (DeviceOrientation).
 *
 * Android entrega ángulos de Euler absolutos (alpha, beta, gamma; norma W3C, rotación Z-X'-Y'') en
 * `deviceorientationabsolute`; iOS entrega `webkitCompassHeading` en `deviceorientation`. Los ángulos relativos (sin
 * referencia al norte) se descartan.
 */
import { normalizeDeg } from './geo'

export interface OrientationReading {
  alpha: number | null
  beta: number | null
  gamma: number | null
  absolute?: boolean
  webkitCompassHeading?: number | null
  /** iOS: error estimado en grados; negativo = sin calibrar. */
  webkitCompassAccuracy?: number | null
}

export interface CompassFix {
  /** Hacia dónde apunta el borde superior de la pantalla, 0–360 desde el norte magnético. */
  heading: number
  /** Error estimado por el sistema (solo iOS). */
  accuracyDeg: number | null
}

const rad = (d: number) => (d * Math.PI) / 180

/**
 * Rumbo desde ángulos absolutos: la proyección horizontal de "arriba de la pantalla". A medida que el teléfono se levanta
 * esa proyección se acorta, y se le suma la de "la espalda del teléfono" (hacia donde se mira al sostenerlo de frente),
 * con un peso que depende de cuánto se levantó. Así el rumbo no salta al inclinarlo, y con el teléfono acostado la
 * inclinación lateral no lo desvía. `screenAngle` es el giro de la pantalla (`screen.orientation.angle`).
 * `null` si no queda una dirección horizontal clara (p. ej., apuntando hacia abajo).
 */
export function headingFromEuler(alpha: number, beta: number, gamma: number, screenAngle = 0): number | null {
  const [a, b, g, s] = [rad(alpha), rad(beta), rad(gamma), rad(screenAngle)]
  const [cA, sA, cB, sB, cG, sG] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)]
  // Matriz dispositivo → mundo (X = este, Y = norte, Z = cenit)
  const east = [cA * cG - sA * sB * sG, -sA * cB, cA * sG + sA * sB * cG] as const
  const north = [sA * cG + cA * sB * sG, cA * cB, sA * sG - cA * sB * cG] as const
  const up = [-cB * sG, sB, cB * cG] as const
  // Arriba de la pantalla, en ejes del dispositivo: (sen s, cos s, 0). La espalda es (0, 0, −1)
  const [x, y] = [Math.sin(s), Math.cos(s)]
  const raised = Math.max(0, up[0] * x + up[1] * y)
  const back = raised * raised
  const e = east[0] * x + east[1] * y - east[2] * back
  const n = north[0] * x + north[1] * y - north[2] * back
  if (Math.hypot(e, n) < 0.2) return null
  return normalizeDeg((Math.atan2(e, n) * 180) / Math.PI)
}

/** Lectura de un evento de orientación, o `null` si no permite saber dónde está el norte. */
export function compassFix(r: OrientationReading, screenAngle = 0): CompassFix | null {
  if (typeof r.webkitCompassHeading === 'number') {
    const accuracy = r.webkitCompassAccuracy ?? null
    if (accuracy != null && accuracy < 0) return null
    return { heading: normalizeDeg(r.webkitCompassHeading + screenAngle), accuracyDeg: accuracy }
  }
  if (!r.absolute || r.alpha == null || r.beta == null || r.gamma == null) return null
  const heading = headingFromEuler(r.alpha, r.beta, r.gamma, screenAngle)
  return heading == null ? null : { heading, accuracyDeg: null }
}

/**
 * Inclinación respecto de la horizontal, en los ejes de la pantalla: `x` positivo = baja el borde derecho,
 * `y` positivo = baja el borde inferior. `total` es el ángulo entre la pantalla y la horizontal.
 */
export function screenTilt(beta: number, gamma: number, screenAngle = 0): { x: number; y: number; total: number } {
  const s = rad(screenAngle)
  const x = gamma * Math.cos(s) + beta * Math.sin(s)
  const y = beta * Math.cos(s) - gamma * Math.sin(s)
  const total = (Math.acos(Math.cos(rad(beta)) * Math.cos(rad(gamma))) * 180) / Math.PI
  return { x, y, total }
}

/** Diferencia con signo para ir de `from` a `to`, en (−180, 180]: positiva = a estribor (sentido horario). */
export function signedAngle(from: number, to: number): number {
  const d = normalizeDeg(to - from)
  return d > 180 ? d - 360 : d
}

/** Filtro de la lectura: se acerca a `next` por el camino corto. `weight` en (0, 1]. */
export function smoothAngle(previous: number, next: number, weight: number): number {
  return normalizeDeg(previous + signedAngle(previous, next) * weight)
}
