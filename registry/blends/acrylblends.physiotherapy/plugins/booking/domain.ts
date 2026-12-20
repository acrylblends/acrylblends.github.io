/**
 * The free-slot engine, pure: no database, no clock, no time zone of the process. Appointments live on the Europe/Vienna wall clock as a date
 * (YYYY-MM-DD) and minutes since midnight. A slot exists when the whole [start, start + duration) range fits once inside a practice opening
 * window and a practitioner working window, overlaps no break, block, closure or held booking, respects the lead time and the booking horizon,
 * and starts on the slot grid.
 */

export const TIME_ZONE = 'Europe/Vienna'

export interface DayWindow {
  readonly startMin: number
  readonly endMin: number
}

export interface DomainBooking {
  readonly id: string
  readonly practitionerId: string
  readonly date: string
  readonly startMin: number
  readonly durationMin: number
  readonly status: string
  readonly holdExpiresAt: string | null
}

export interface DomainClosure {
  readonly dateFrom: string
  readonly dateTo: string
}

export interface DomainPractitioner {
  readonly id: string
  readonly sort: number
  readonly treatmentIds: readonly string[]
}

export interface DomainSchedule {
  readonly practitionerId: string
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
}

export interface DomainBreak {
  readonly practitionerId: string | null
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
}

export interface DomainBlock {
  readonly practitionerId: string | null
  readonly date: string
  readonly startMin: number
  readonly endMin: number
}

export interface DomainRules {
  readonly openingHours: readonly { readonly weekday: number; readonly startMin: number; readonly endMin: number }[]
  readonly closures: readonly DomainClosure[]
  readonly practitioners: readonly DomainPractitioner[]
  readonly schedules: readonly DomainSchedule[]
  readonly breaks: readonly DomainBreak[]
  readonly blocks: readonly DomainBlock[]
  readonly bookings: readonly DomainBooking[]
  readonly leadTimeMinutes: number
  readonly maxDaysAhead: number
  readonly slotStepMinutes: number
}

export interface ViennaNow {
  readonly date: string
  readonly minutes: number
}

export interface FreeSlot {
  /** Minutes since midnight in Europe/Vienna. */
  readonly startMin: number
  /** The practitioners who can take this slot, in the order the practice lists them. */
  readonly practitionerIds: readonly string[]
}

export type SlotResult =
  | { readonly kind: 'ok'; readonly slots: readonly FreeSlot[] }
  | { readonly kind: 'closed'; readonly reason: 'invalid' | 'past' | 'too-far' | 'closure' }

export interface SlotQuery {
  readonly date: string
  readonly durationMin: number
  readonly treatmentId: string
  /** A practitioner id or 'any'. */
  readonly practitionerId: string
  readonly now: ViennaNow
  /** The same instant as `now`, as an ISO UTC string, compared with hold_expires_at. */
  readonly nowIso: string
  readonly excludeBookingId?: string
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isValidDate(text: string): boolean {
  const match = DATE.exec(text)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function isoWeekday(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return weekday === 0 ? 7 : weekday
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return `${String(shifted.getUTCFullYear()).padStart(4, '0')}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}

export function formatTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function parseTime(value: string): number | undefined {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (match === null) return undefined
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return undefined
  return hours * 60 + minutes
}

/** The Vienna wall clock at an instant. */
export function viennaNow(instant: Date): ViennaNow & { readonly weekday: number } {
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
  return { date, minutes: get('hour') * 60 + get('minute'), weekday: isoWeekday(date) }
}

/** Two half-open time ranges [aStart, aEnd) and [bStart, bEnd) share a minute. */
export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}

/** A booking holds its slot while confirmed, or while requested and its hold has not run out yet. */
export function holdsSlot(booking: { readonly status: string; readonly holdExpiresAt: string | null }, nowIso: string): boolean {
  if (booking.status === 'confirmed') return true
  if (booking.status !== 'requested') return false
  return booking.holdExpiresAt === null || booking.holdExpiresAt > nowIso
}

export function isQualified(practitioner: DomainPractitioner, treatmentId: string): boolean {
  return practitioner.treatmentIds.length === 0 || practitioner.treatmentIds.includes(treatmentId)
}

/** Practitioners who may do a treatment, in the practice's order. */
export function eligiblePractitioners(rules: DomainRules, treatmentId: string): DomainPractitioner[] {
  return [...rules.practitioners]
    .filter((practitioner) => isQualified(practitioner, treatmentId))
    .sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id))
}

export function isClosed(rules: DomainRules, date: string): boolean {
  return rules.closures.some((closure) => closure.dateFrom <= date && date <= closure.dateTo)
}

/**
 * Whether one practitioner can take [startMin, startMin + durationMin) on `date`.
 * The practice opening and the practitioner's working time must each cover the whole range in one window; no break, block, closure or held
 * booking may overlap it.
 */
export function isPractitionerFree(
  rules: DomainRules,
  practitionerId: string,
  date: string,
  startMin: number,
  durationMin: number,
  nowIso: string,
  excludeBookingId?: string,
): boolean {
  if (!isValidDate(date)) return false
  if (isClosed(rules, date)) return false
  const endMin = startMin + durationMin
  if (startMin < 0 || endMin > 1440 || durationMin <= 0) return false
  const weekday = isoWeekday(date)

  const practiceOpen = rules.openingHours.some(
    (window) => window.weekday === weekday && window.startMin <= startMin && endMin <= window.endMin,
  )
  if (!practiceOpen) return false

  const works = rules.schedules.some(
    (window) => window.practitionerId === practitionerId && window.weekday === weekday && window.startMin <= startMin && endMin <= window.endMin,
  )
  if (!works) return false

  const inBreak = rules.breaks.some(
    (item) => item.weekday === weekday && (item.practitionerId === null || item.practitionerId === practitionerId) && overlaps(startMin, endMin, item.startMin, item.endMin),
  )
  if (inBreak) return false

  const blocked = rules.blocks.some(
    (block) => block.date === date && (block.practitionerId === null || block.practitionerId === practitionerId) && overlaps(startMin, endMin, block.startMin, block.endMin),
  )
  if (blocked) return false

  const taken = rules.bookings.some(
    (booking) =>
      booking.practitionerId === practitionerId &&
      booking.date === date &&
      booking.id !== excludeBookingId &&
      holdsSlot(booking, nowIso) &&
      overlaps(startMin, endMin, booking.startMin, booking.startMin + booking.durationMin),
  )
  if (taken) return false

  return true
}

/** The free slots of one day for a treatment and a practitioner (or any qualified practitioner). */
export function computeSlots(rules: DomainRules, query: SlotQuery): SlotResult {
  const { date, durationMin, treatmentId, practitionerId, now, nowIso } = query
  if (!isValidDate(date)) return { kind: 'closed', reason: 'invalid' }
  if (date < now.date) return { kind: 'closed', reason: 'past' }
  if (date > addDays(now.date, rules.maxDaysAhead)) return { kind: 'closed', reason: 'too-far' }
  if (isClosed(rules, date)) return { kind: 'closed', reason: 'closure' }

  const weekday = isoWeekday(date)
  const opening = rules.openingHours.filter((window) => window.weekday === weekday)
  if (opening.length === 0) return { kind: 'closed', reason: 'closure' }

  const eligible = eligiblePractitioners(rules, treatmentId)
  const candidates = practitionerId === 'any' ? eligible : eligible.filter((practitioner) => practitioner.id === practitionerId)
  if (candidates.length === 0) return { kind: 'ok', slots: [] }

  const step = Math.max(1, rules.slotStepMinutes)
  const minStart = Math.min(...opening.map((window) => window.startMin))
  const maxEnd = Math.max(...opening.map((window) => window.endMin))
  const earliestToday = date === now.date ? now.minutes + rules.leadTimeMinutes : 0
  const first = Math.ceil(Math.max(minStart, earliestToday) / step) * step

  const slots: FreeSlot[] = []
  for (let start = first; start + durationMin <= maxEnd; start += step) {
    const free: string[] = []
    for (const practitioner of candidates) {
      if (isPractitionerFree(rules, practitioner.id, date, start, durationMin, nowIso, query.excludeBookingId)) free.push(practitioner.id)
    }
    if (free.length > 0) slots.push({ startMin: start, practitionerIds: free })
  }
  return { kind: 'ok', slots }
}

/** Picks the practitioner for a booking: the preferred one when named, else the first free one in the practice's order. */
export function choosePractitioner(
  rules: DomainRules,
  input: { date: string; startMin: number; durationMin: number; treatmentId: string; practitionerId: string; nowIso: string; excludeBookingId?: string },
): string | undefined {
  const eligible = eligiblePractitioners(rules, input.treatmentId)
  const candidates = input.practitionerId === 'any' ? eligible : eligible.filter((practitioner) => practitioner.id === input.practitionerId)
  for (const practitioner of candidates) {
    if (isPractitionerFree(rules, practitioner.id, input.date, input.startMin, input.durationMin, input.nowIso, input.excludeBookingId))
      return practitioner.id
  }
  return undefined
}
