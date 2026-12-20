/**
 * Vienna wall-clock helpers. Every appointment is stored as a local date (YYYY-MM-DD) and minutes since midnight in Europe/Vienna, so appointment
 * times never shift when the clocks change. "Now" is converted to Europe/Vienna with Intl, never with the process's own time zone.
 */

export const TIME_ZONE = 'Europe/Vienna'

export interface ViennaNow {
  /** YYYY-MM-DD in Europe/Vienna. */
  readonly date: string
  /** Minutes since midnight in Europe/Vienna. */
  readonly minutes: number
  /** ISO weekday: 1 = Monday .. 7 = Sunday. */
  readonly weekday: number
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidDate(text: string): boolean {
  const match = DATE.exec(text)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** ISO weekday (1 = Monday .. 7 = Sunday) of a YYYY-MM-DD date, independent of the process time zone. */
export function isoWeekday(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return weekday === 0 ? 7 : weekday
}

/** The date `days` later (negative for earlier), kept as YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return `${String(shifted.getUTCFullYear()).padStart(4, '0')}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}

/** Minutes since midnight as HH:MM. */
export function formatTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** HH:MM to minutes since midnight; undefined for anything else. */
export function parseTime(value: string): number | undefined {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (match === null) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return undefined
  return hours * 60 + minutes
}

/** The date, minute of the day and ISO weekday in Europe/Vienna at an instant. */
export function viennaParts(instant: Date): ViennaNow {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant)
  const get = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find((part) => part.type === type)?.value ?? '0')
  const date = `${String(get('year')).padStart(4, '0')}-${String(get('month')).padStart(2, '0')}-${String(get('day')).padStart(2, '0')}`
  const minutes = get('hour') * 60 + get('minute')
  return { date, minutes, weekday: isoWeekday(date) }
}

/** "Freitag, 18. Dezember 2026" / "Friday, 18 December 2026", independent of the process time zone. */
export function dateLabel(date: string, locale: 'de' | 'en'): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const weekdayName = new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
  const dayMonthName = new Intl.DateTimeFormat(locale === 'de' ? 'de-AT' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
  return locale === 'de' ? `${weekdayName}, ${dayMonthName} ${year}` : `${weekdayName}, ${dayMonthName} ${year}`
}

const WEEKDAYS = {
  de: ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
  en: ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
} as const

export function weekdayLabel(weekday: number, locale: 'de' | 'en'): string {
  return WEEKDAYS[locale][weekday] ?? String(weekday)
}
