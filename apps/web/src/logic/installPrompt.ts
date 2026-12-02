/**
 * Reglas de la sugerencia de instalar la app (PWA), sin Vue ni DOM para poder probarlas:
 * - "Ahora no" (o cerrar el aviso del navegador sin instalar) silencia la sugerencia 24 horas.
 * - "No volver a mostrar" la silencia para siempre; Ajustes sigue ofreciendo instalar.
 * - La sugerencia aparece unos segundos después de abrir la app, para no tapar la primera impresión.
 * Las dos marcas viven en localStorage del dispositivo (no viajan con la cuenta).
 */
export const INSTALL_SNOOZED_KEY = 'gpsm.install.snoozed'
export const INSTALL_MUTED_KEY = 'gpsm.install.muted'
export const INSTALL_SNOOZE_MS = 24 * 60 * 60 * 1000
export const INSTALL_SUGGEST_DELAY_MS = 3000

/** Subconjunto de `Storage` que usamos (se inyecta en los tests). */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function isInstallMuted(store: KeyValueStore): boolean {
  try {
    return store.getItem(INSTALL_MUTED_KEY) === '1'
  } catch {
    return false
  }
}

export function setInstallMuted(store: KeyValueStore, muted: boolean): void {
  try {
    if (muted) store.setItem(INSTALL_MUTED_KEY, '1')
    else store.removeItem(INSTALL_MUTED_KEY)
  } catch {
    // Sin almacenamiento (modo privado): vale solo para esta sesión.
  }
}

export function isInstallSnoozed(store: KeyValueStore, now: number): boolean {
  try {
    const until = Number(store.getItem(INSTALL_SNOOZED_KEY))
    return Number.isFinite(until) && until > now
  } catch {
    // Sin almacenamiento se sugiere igual: no es grave.
    return false
  }
}

export function snoozeInstall(store: KeyValueStore, now: number): void {
  try {
    store.setItem(INSTALL_SNOOZED_KEY, String(now + INSTALL_SNOOZE_MS))
  } catch {
    // Sin almacenamiento, el aviso reaparece en la próxima visita.
  }
}

/** ¿Hay que callar la sugerencia automática? (Ajustes la ignora.) */
export function isInstallSuppressed(store: KeyValueStore, now: number): boolean {
  return isInstallMuted(store) || isInstallSnoozed(store, now)
}

/** iPhone/iPad: no existe `beforeinstallprompt`, solo se pueden mostrar los pasos del menú "Compartir". */
export function detectIos(userAgent: string, maxTouchPoints: number): boolean {
  if (/iphone|ipad|ipod/i.test(userAgent)) return true
  // iPadOS 13+ se presenta como Mac; se distingue por la pantalla táctil.
  return userAgent.includes('Macintosh') && maxTouchPoints > 1
}

/**
 * Navegador en iPhone/iPad, para dar los pasos que sirven en cada caso:
 * - `safari`: Compartir → Agregar a inicio.
 * - `other` (Chrome, Firefox, Edge...): desde iOS 16.4 también tienen "Agregar a inicio" en su menú Compartir;
 *   en versiones anteriores solo Safari puede, así que se sugiere abrirla en Safari si no aparece.
 * - `inApp`: navegador dentro de otra app (Instagram, Facebook, WhatsApp, Gmail...). No puede instalar ni guarda
 *   bien los datos: hay que abrir el enlace en Safari.
 */
export type IosBrowser = 'safari' | 'other' | 'inApp'

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Twitter|LinkedInApp|Snapchat|TikTok|musical_ly|BytedanceWebview|GSA\/|Telegram|Messenger|Pinterest|MicroMessenger|GmailApp/i
const OTHER_BROWSERS = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|Brave|Focus/i

export function detectIosBrowser(userAgent: string): IosBrowser {
  if (IN_APP.test(userAgent)) return 'inApp'
  if (OTHER_BROWSERS.test(userAgent)) return 'other'
  // Safari siempre declara "Safari/"; los WebView de otras apps (que no se identifican) no lo traen.
  if (!/Safari\//.test(userAgent)) return 'inApp'
  return 'safari'
}
