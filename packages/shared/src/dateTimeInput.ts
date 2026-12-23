/**
 * Campos de fecha y hora propios (los del navegador no respetan el tema nocturno): máscara al escribir,
 * lectura de lo escrito y el mes del calendario. Las fechas son texto `AAAA-MM-DD` y las horas `HH:MM:SS`,
 * sin zona; las cuentas van en UTC para que no se corra un día.
 */

const two = (n: number) => String(n).padStart(2, '0')

/** Solo los dígitos, partidos en grupos y unidos con el separador (que se pone solo al escribir). */
function group(text: string, sizes: number[], separator: string): string {
  const digits = text.replace(/\D/g, '')
  const parts: string[] = []
  let at = 0
  for (const size of sizes) {
    if (at >= digits.length) break
    parts.push(digits.slice(at, at + size))
    at += size
  }
  return parts.join(separator)
}

/** `dd/mm/aaaa` */
export const maskDate = (text: string): string => group(text, [2, 2, 4], '/')
/** `HH:MM:SS` */
export const maskTime = (text: string): string => group(text, [2, 2, 2], ':')

/** `dd/mm/aaaa` completo y existente → `AAAA-MM-DD`; si no, `null`. */
export function readDate(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim())
  if (!m) return null
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (year < 1900 || year > 2100) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? `${m[3]}-${m[2]}-${m[1]}` : null
}

/** `AAAA-MM-DD` → `dd/mm/aaaa`; cualquier otra cosa se devuelve igual (lo escrito a medias). */
export const writeDate = (day: string): string => day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1')

/** `HH:MM` o `HH:MM:SS` válida → `HH:MM:SS`; si no, `null`. */
export function readTime(text: string): string | null {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim())
  if (!m) return null
  const [h, min, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)]
  return h < 24 && min < 60 && s < 60 ? `${two(h)}:${two(min)}:${two(s)}` : null
}

/** Mismo día en otro mes; si ese mes es más corto, el último (31/01 + 1 mes → 28/02). */
export function addMonths(day: string, months: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  const wanted = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(wanted, last))
  return date.toISOString().slice(0, 10)
}

export interface CalendarDay {
  day: string
  number: number
  /** Del mes anterior o del siguiente, para completar las semanas. */
  outside: boolean
}

/** Las seis semanas (de lunes a domingo) que muestran el mes de la fecha. */
export function monthGrid(day: string): CalendarDay[] {
  const month = day.slice(0, 7)
  const first = new Date(`${month}-01T00:00:00Z`)
  const lead = (first.getUTCDay() + 6) % 7
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(first.getTime() + (i - lead) * 86_400_000).toISOString().slice(0, 10)
    return { day: date, number: Number(date.slice(8)), outside: date.slice(0, 7) !== month }
  })
}
