/** The practice's domain vocabulary: practitioners, treatments, opening hours, closures, blocks, settings. */

export type Locale = 'de' | 'en'

export interface Window {
  readonly startMin: number
  readonly endMin: number
}

export interface Practitioner {
  readonly id: string
  readonly name: string
  readonly title: string
  readonly roleDe: string
  readonly roleEn: string
  readonly specialtyDe: string
  readonly specialtyEn: string
  readonly bioDe: string
  readonly bioEn: string
  /** Treatment ids this practitioner may do; empty means every treatment. */
  readonly treatmentIds: readonly string[]
  readonly sort: number
  readonly active: boolean
}

export interface Treatment {
  readonly id: string
  readonly slug: string
  readonly nameDe: string
  readonly nameEn: string
  readonly descriptionDe: string
  readonly descriptionEn: string
  readonly durationMin: number
  readonly priceTextDe: string
  readonly priceTextEn: string
  readonly bookableOnline: boolean
  readonly emergency: boolean
  /** A home visit: the patient's address is required when booking. */
  readonly homeVisit: boolean
  readonly active: boolean
  readonly sort: number
}

/** The session lengths a treatment can have (minutes). */
export const SESSION_LENGTHS: readonly number[] = [30, 45, 60]

export interface OpeningRule {
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
}

export interface ScheduleRule {
  readonly practitionerId: string
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
}

export interface BreakRule {
  readonly id: number
  /** null: a practice-wide break for every practitioner. */
  readonly practitionerId: string | null
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
  readonly label: string
}

export interface Closure {
  readonly id: number
  readonly dateFrom: string
  readonly dateTo: string
  readonly label: string
}

export interface Block {
  readonly id: number
  /** null: the whole practice. */
  readonly practitionerId: string | null
  readonly date: string
  readonly startMin: number
  readonly endMin: number
  readonly reason: string
}

export interface PracticeInfo {
  readonly name: string
  readonly legalName: string
  readonly owner: string
  readonly street: string
  readonly zip: string
  readonly city: string
  readonly country: string
  readonly phone: string
  readonly emergencyPhone: string
  readonly emergencyService: string
  readonly email: string
  readonly website: string
  readonly uid: string
  readonly professionalTitle: string
  readonly chamber: string
  readonly professionalLaw: string
  readonly supervisoryAuthority: string
  readonly mapLat: string
  readonly mapLng: string
}

export interface BookingSettings {
  readonly leadTimeMinutes: number
  readonly maxDaysAhead: number
  readonly slotStepMinutes: number
  readonly autoAccept: boolean
  readonly holdHours: number
  readonly reminderDaysBefore: number
}

export type HeroKind = 'youtube' | 'file' | 'none'

export interface HeroSetting {
  readonly kind: HeroKind
  readonly youtubeUrl: string
  readonly startSeconds: number
  readonly loop: boolean
  readonly poster: string
  /** The uploaded video file's name, for kind 'file'. */
  readonly file: string
}

/** Everything the availability rules need, read in one go. */
export interface RulesSnapshot {
  readonly openingHours: readonly OpeningRule[]
  readonly closures: readonly { readonly dateFrom: string; readonly dateTo: string }[]
  readonly practitioners: readonly { readonly id: string; readonly sort: number; readonly treatmentIds: readonly string[] }[]
  readonly schedules: readonly ScheduleRule[]
  readonly breaks: readonly BreakRule[]
  readonly blocks: readonly Block[]
}

export const DEFAULT_INFO: PracticeInfo = {
  name: 'Physiotherapie Muster',
  legalName: 'Physiotherapie Muster',
  owner: 'Mag. Sabine Muster',
  street: 'Musterstraße 12',
  zip: '1010',
  city: 'Wien',
  country: 'Österreich',
  phone: '+43 1 555 0200',
  emergencyPhone: '+43 1 555 0299',
  emergencyService: 'Ärztlicher Bereitschaftsdienst (Demo-Angabe)',
  email: 'ordination@physio-muster.example',
  website: '',
  uid: '',
  professionalTitle: 'Physiotherapeutin (Österreich)',
  chamber: 'Berufsverband der Physiotherapeut:innen (Demo-Angabe)',
  professionalLaw: 'MTD-Gesetz (Bundesgesetz über die gehobenen medizinisch-technischen Dienste), abrufbar unter ris.bka.gv.at',
  supervisoryAuthority: 'Bezirkshauptmannschaft Wien (Demo-Angabe)',
  mapLat: '48.2082',
  mapLng: '16.3738',
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  leadTimeMinutes: 120,
  maxDaysAhead: 90,
  slotStepMinutes: 15,
  autoAccept: false,
  holdHours: 48,
  reminderDaysBefore: 1,
}

export const DEFAULT_HERO: HeroSetting = {
  kind: 'none',
  youtubeUrl: '',
  startSeconds: 0,
  loop: true,
  poster: '',
  file: '',
}

export class PracticeError extends Error {
  readonly code: 'invalid' | 'not-found'
  constructor(code: 'invalid' | 'not-found', message: string) {
    super(message)
    this.name = 'PracticeError'
    this.code = code
  }
}

/** Merges stored partial settings over the defaults, so new fields always have a value. */
export function withDefaults<T extends object>(defaults: T, stored: unknown): T {
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return defaults
  const merged: Record<string, unknown> = { ...(defaults as Record<string, unknown>) }
  for (const [key, value] of Object.entries(stored as Record<string, unknown>)) {
    if (Object.hasOwn(defaults, key) && value !== undefined) merged[key] = value
  }
  return merged as T
}
