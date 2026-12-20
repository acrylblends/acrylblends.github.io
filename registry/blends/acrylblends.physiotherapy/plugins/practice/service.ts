/** The practice service: reads and validated writes for settings, practitioners, treatments, hours, schedules, breaks, closures and blocks. */
import type { Db } from '@acryldev/blends/db'
import {
  addDays,
  dateLabel,
  formatTime,
  isValidDate,
  isoWeekday,
  parseTime,
  viennaParts,
  weekdayLabel,
  type ViennaNow,
} from './time.ts'
import { seedPractice } from './seed.ts'
import {
  DEFAULT_BOOKING_SETTINGS,
  DEFAULT_HERO,
  DEFAULT_INFO,
  PracticeError,
  SESSION_LENGTHS,
  type Block,
  type BookingSettings,
  type BreakRule,
  type Closure,
  type HeroSetting,
  type Locale,
  type OpeningRule,
  type PracticeInfo,
  type Practitioner,
  type RulesSnapshot,
  type ScheduleRule,
  type Treatment,
  withDefaults,
} from './types.ts'

interface PractitionerRow {
  id: string
  name: string
  title: string
  role_de: string
  role_en: string
  specialty_de: string
  specialty_en: string
  bio_de: string
  bio_en: string
  treatment_ids: string
  sort: number
  active: number
}

interface TreatmentRow {
  id: string
  slug: string
  name_de: string
  name_en: string
  description_de: string
  description_en: string
  duration_min: number
  price_text_de: string
  price_text_en: string
  bookable_online: number
  emergency: number
  home_visit: number
  active: number
  sort: number
}

interface BreakRow {
  id: number
  practitioner_id: string | null
  weekday: number
  start_min: number
  end_min: number
  label: string
}

interface ClosureRow {
  id: number
  date_from: string
  date_to: string
  label: string
}

interface BlockRow {
  id: number
  practitioner_id: string | null
  date: string
  start_min: number
  end_min: number
  reason: string
}

const toPractitioner = (row: PractitionerRow): Practitioner => {
  let treatmentIds: string[] = []
  try {
    const parsed: unknown = JSON.parse(row.treatment_ids)
    if (Array.isArray(parsed)) treatmentIds = parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    treatmentIds = []
  }
  return {
    id: row.id,
    name: row.name,
    title: row.title,
    roleDe: row.role_de,
    roleEn: row.role_en,
    specialtyDe: row.specialty_de,
    specialtyEn: row.specialty_en,
    bioDe: row.bio_de,
    bioEn: row.bio_en,
    treatmentIds,
    sort: row.sort,
    active: row.active !== 0,
  }
}

const toTreatment = (row: TreatmentRow): Treatment => ({
  id: row.id,
  slug: row.slug,
  nameDe: row.name_de,
  nameEn: row.name_en,
  descriptionDe: row.description_de,
  descriptionEn: row.description_en,
  durationMin: row.duration_min,
  priceTextDe: row.price_text_de,
  priceTextEn: row.price_text_en,
  bookableOnline: row.bookable_online !== 0,
  emergency: row.emergency !== 0,
  homeVisit: row.home_visit !== 0,
  active: row.active !== 0,
  sort: row.sort,
})

const toBreak = (row: BreakRow): BreakRule => ({
  id: row.id,
  practitionerId: row.practitioner_id,
  weekday: row.weekday,
  startMin: row.start_min,
  endMin: row.end_min,
  label: row.label,
})

const toClosure = (row: ClosureRow): Closure => ({
  id: row.id,
  dateFrom: row.date_from,
  dateTo: row.date_to,
  label: row.label,
})

const toBlock = (row: BlockRow): Block => ({
  id: row.id,
  practitionerId: row.practitioner_id,
  date: row.date,
  startMin: row.start_min,
  endMin: row.end_min,
  reason: row.reason,
})

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
const pick = (value: unknown, fallback: string): string => (typeof value === 'string' ? value.trim() : fallback)

interface WindowInput {
  readonly weekday: unknown
  readonly start: unknown
  readonly end: unknown
}

export interface ScheduleWindowInput {
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
}

export interface BreakWindowInput {
  readonly weekday: number
  readonly startMin: number
  readonly endMin: number
  readonly label: string
}

/** Validates a set of per-weekday windows (parsed from form text by the admin routes). */
function parseWindow(weekday: unknown, start: unknown, end: unknown, what: string): OpeningRule {
  const day = Number(weekday)
  if (!Number.isInteger(day) || day < 1 || day > 7) throw new PracticeError('invalid', `${what}: ungültiger Wochentag.`)
  const startMin = parseTime(text(start))
  const endMin = parseTime(text(end))
  if (startMin === undefined || endMin === undefined) throw new PracticeError('invalid', `${what}: bitte Zeiten als HH:MM eingeben.`)
  if (startMin >= endMin) throw new PracticeError('invalid', `${what}: Das Ende muss nach dem Beginn liegen.`)
  return { weekday: day, startMin, endMin }
}

function ensureNoOverlap(windows: readonly OpeningRule[], what: string): void {
  for (let i = 0; i < windows.length; i += 1) {
    for (let j = i + 1; j < windows.length; j += 1) {
      const a = windows[i]!
      const b = windows[j]!
      if (a.weekday === b.weekday && a.startMin < b.endMin && b.startMin < a.endMin)
        throw new PracticeError('invalid', `${what}: zwei Zeitfenster am ${weekdayLabel(a.weekday, 'de')} überschneiden sich.`)
    }
  }
}

export class PracticeService {
  private readonly db: Db

  constructor(db: Db) {
    this.db = db
  }

  async init(now: Date = new Date()): Promise<void> {
    await seedPractice(this.db, now)
  }

  // ---- value helpers the other plugins use ----
  nowParts(instant: Date = new Date()): ViennaNow {
    return viennaParts(instant)
  }
  today(instant: Date = new Date()): string {
    return viennaParts(instant).date
  }
  addDays = addDays
  isValidDate = isValidDate
  isoWeekday = isoWeekday
  parseTime = parseTime
  formatTime = formatTime
  dateLabel = (date: string, locale: Locale): string => dateLabel(date, locale)
  weekdayLabel = (weekday: number, locale: Locale): string => weekdayLabel(weekday, locale)

  // ---- settings ----
  private async readSetting(key: string): Promise<unknown> {
    const row = await this.db.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)
    if (row === undefined) return undefined
    try {
      return JSON.parse(row.value) as unknown
    } catch {
      return undefined
    }
  }

  private async writeSetting(key: string, value: unknown): Promise<void> {
    await this.db.run(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      key,
      JSON.stringify(value),
      new Date().toISOString(),
    )
  }

  async info(): Promise<PracticeInfo> {
    return withDefaults(DEFAULT_INFO, await this.readSetting('practice.info'))
  }

  async saveInfo(patch: Partial<PracticeInfo>): Promise<PracticeInfo> {
    const current = await this.info()
    const next: PracticeInfo = { ...current, ...patch }
    for (const [key, value] of Object.entries(next)) {
      if (typeof value !== 'string') throw new PracticeError('invalid', `${key} muss ein Text sein.`)
      if (value.length > 300) throw new PracticeError('invalid', `${key} ist zu lang (höchstens 300 Zeichen).`)
    }
    await this.writeSetting('practice.info', next)
    return next
  }

  async bookingSettings(): Promise<BookingSettings> {
    return withDefaults(DEFAULT_BOOKING_SETTINGS, await this.readSetting('booking.settings'))
  }

  async saveBookingSettings(patch: Partial<BookingSettings>): Promise<BookingSettings> {
    const current = await this.bookingSettings()
    const next: BookingSettings = { ...current, ...patch }
    const numbers: Array<[string, number, number, number]> = [
      ['leadTimeMinutes', next.leadTimeMinutes, 0, 7 * 24 * 60],
      ['maxDaysAhead', next.maxDaysAhead, 1, 365],
      ['slotStepMinutes', next.slotStepMinutes, 5, 120],
      ['holdHours', next.holdHours, 1, 14 * 24],
      ['reminderDaysBefore', next.reminderDaysBefore, 1, 7],
    ]
    for (const [name, value, min, max] of numbers) {
      if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
        throw new PracticeError('invalid', `${name} muss eine ganze Zahl zwischen ${String(min)} und ${String(max)} sein.`)
    }
    if (typeof next.autoAccept !== 'boolean') throw new PracticeError('invalid', 'autoAccept muss wahr oder falsch sein.')
    await this.writeSetting('booking.settings', next)
    return next
  }

  async hero(): Promise<HeroSetting> {
    return withDefaults(DEFAULT_HERO, await this.readSetting('site.hero'))
  }

  async saveHero(patch: Partial<HeroSetting>): Promise<HeroSetting> {
    const current = await this.hero()
    const next: HeroSetting = { ...current, ...patch }
    if (next.kind !== 'youtube' && next.kind !== 'file' && next.kind !== 'none')
      throw new PracticeError('invalid', 'Unbekannte Videoquelle.')
    if (typeof next.youtubeUrl !== 'string' || next.youtubeUrl.length > 300)
      throw new PracticeError('invalid', 'Der YouTube-Link ist zu lang.')
    if (typeof next.startSeconds !== 'number' || !Number.isInteger(next.startSeconds) || next.startSeconds < 0 || next.startSeconds > 24 * 60 * 60)
      throw new PracticeError('invalid', 'Die Startzeit muss eine ganze Zahl zwischen 0 und 86400 Sekunden sein.')
    if (typeof next.loop !== 'boolean') throw new PracticeError('invalid', 'loop muss wahr oder falsch sein.')
    if (typeof next.poster !== 'string' || next.poster.length > 300) throw new PracticeError('invalid', 'Ungültiges Vorschaubild.')
    if (typeof next.file !== 'string' || next.file.length > 300) throw new PracticeError('invalid', 'Ungültige Videodatei.')
    await this.writeSetting('site.hero', next)
    return next
  }

  // ---- practitioners and treatments ----
  async practitioners(options: { activeOnly?: boolean } = {}): Promise<Practitioner[]> {
    const rows = await this.db.all<PractitionerRow>(
      `SELECT * FROM practitioners ${options.activeOnly === true ? 'WHERE active = 1' : ''} ORDER BY sort, id`,
    )
    return rows.map(toPractitioner)
  }

  async practitioner(id: string): Promise<Practitioner | undefined> {
    const row = await this.db.get<PractitionerRow>('SELECT * FROM practitioners WHERE id = ?', id)
    return row === undefined ? undefined : toPractitioner(row)
  }

  async treatments(options: { activeOnly?: boolean } = {}): Promise<Treatment[]> {
    const rows = await this.db.all<TreatmentRow>(
      `SELECT * FROM treatments ${options.activeOnly === true ? 'WHERE active = 1' : ''} ORDER BY sort, id`,
    )
    return rows.map(toTreatment)
  }

  async treatment(id: string): Promise<Treatment | undefined> {
    const row = await this.db.get<TreatmentRow>('SELECT * FROM treatments WHERE id = ?', id)
    return row === undefined ? undefined : toTreatment(row)
  }

  async treatmentBySlug(slug: string): Promise<Treatment | undefined> {
    const row = await this.db.get<TreatmentRow>('SELECT * FROM treatments WHERE slug = ?', slug)
    return row === undefined ? undefined : toTreatment(row)
  }

  async saveTreatment(input: Partial<Treatment> & { id?: string }): Promise<Treatment> {
    const id = text(input.id)
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(id)) throw new PracticeError('invalid', 'Die Kennung darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten.')
    const existing = await this.treatment(id)
    const merged: Treatment = {
      id,
      slug: text(input.slug) || existing?.slug || id,
      nameDe: text(input.nameDe) || existing?.nameDe || '',
      nameEn: text(input.nameEn) || existing?.nameEn || '',
      descriptionDe: pick(input.descriptionDe, existing?.descriptionDe ?? ''),
      descriptionEn: pick(input.descriptionEn, existing?.descriptionEn ?? ''),
      durationMin: input.durationMin ?? existing?.durationMin ?? 30,
      priceTextDe: pick(input.priceTextDe, existing?.priceTextDe ?? ''),
      priceTextEn: pick(input.priceTextEn, existing?.priceTextEn ?? ''),
      bookableOnline: input.bookableOnline ?? existing?.bookableOnline ?? true,
      emergency: input.emergency ?? existing?.emergency ?? false,
      homeVisit: input.homeVisit ?? existing?.homeVisit ?? false,
      active: input.active ?? existing?.active ?? true,
      sort: input.sort ?? existing?.sort ?? 100,
    }
    if (merged.nameDe === '' || merged.nameEn === '') throw new PracticeError('invalid', 'Name auf Deutsch und Englisch ist erforderlich.')
    if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(merged.slug)) throw new PracticeError('invalid', 'Ungültiger Slug.')
    if (!SESSION_LENGTHS.includes(merged.durationMin))
      throw new PracticeError('invalid', `Eine Sitzung dauert ${SESSION_LENGTHS.join(', ')} Minuten.`)
    const clash = await this.treatmentBySlug(merged.slug)
    if (clash !== undefined && clash.id !== id) throw new PracticeError('invalid', 'Diesen Slug verwendet bereits eine andere Leistung.')
    await this.db.run(
      `INSERT INTO treatments (id, slug, name_de, name_en, description_de, description_en, duration_min, price_text_de, price_text_en, bookable_online, emergency, home_visit, active, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, name_de = excluded.name_de, name_en = excluded.name_en,
         description_de = excluded.description_de, description_en = excluded.description_en, duration_min = excluded.duration_min,
         price_text_de = excluded.price_text_de, price_text_en = excluded.price_text_en, bookable_online = excluded.bookable_online,
         emergency = excluded.emergency, home_visit = excluded.home_visit, active = excluded.active, sort = excluded.sort`,
      merged.id,
      merged.slug,
      merged.nameDe,
      merged.nameEn,
      merged.descriptionDe,
      merged.descriptionEn,
      merged.durationMin,
      merged.priceTextDe,
      merged.priceTextEn,
      merged.bookableOnline ? 1 : 0,
      merged.emergency ? 1 : 0,
      merged.homeVisit ? 1 : 0,
      merged.active ? 1 : 0,
      merged.sort,
    )
    return merged
  }

  /** Saves a practitioner's public profile and what they may treat; the id must already exist. */
  async savePractitioner(input: {
    id: string
    name?: string
    title?: string
    roleDe?: string
    roleEn?: string
    specialtyDe?: string
    specialtyEn?: string
    bioDe?: string
    bioEn?: string
    treatmentIds?: readonly string[]
    sort?: number
    active?: boolean
  }): Promise<Practitioner> {
    const existing = await this.practitioner(input.id)
    if (existing === undefined) throw new PracticeError('not-found', 'Diese:r Therapeut:in existiert nicht.')
    const pick = (value: unknown, fallback: string): string => (typeof value === 'string' ? value.trim() : fallback)
    const next: Practitioner = {
      id: existing.id,
      name: pick(input.name, existing.name),
      title: pick(input.title, existing.title),
      roleDe: pick(input.roleDe, existing.roleDe),
      roleEn: pick(input.roleEn, existing.roleEn),
      specialtyDe: pick(input.specialtyDe, existing.specialtyDe),
      specialtyEn: pick(input.specialtyEn, existing.specialtyEn),
      bioDe: pick(input.bioDe, existing.bioDe),
      bioEn: pick(input.bioEn, existing.bioEn),
      treatmentIds: input.treatmentIds === undefined ? existing.treatmentIds : [...new Set(input.treatmentIds)],
      sort: input.sort ?? existing.sort,
      active: input.active ?? existing.active,
    }
    if (next.name.length < 2 || next.name.length > 120) throw new PracticeError('invalid', 'Der Name ist erforderlich (höchstens 120 Zeichen).')
    for (const [label, value, max] of [
      ['Titel', next.title, 120],
      ['Rolle (Deutsch)', next.roleDe, 200],
      ['Rolle (English)', next.roleEn, 200],
      ['Spezialisierung (Deutsch)', next.specialtyDe, 300],
      ['Spezialisierung (English)', next.specialtyEn, 300],
      ['Lebenslauf (Deutsch)', next.bioDe, 4000],
      ['Lebenslauf (English)', next.bioEn, 4000],
    ] as const) {
      if (value.length > max) throw new PracticeError('invalid', `${label} ist zu lang (höchstens ${String(max)} Zeichen).`)
    }
    if (!Number.isInteger(next.sort)) throw new PracticeError('invalid', 'Die Reihenfolge muss eine ganze Zahl sein.')
    const treatments = await this.treatments()
    for (const treatmentId of next.treatmentIds) {
      if (!treatments.some((item) => item.id === treatmentId))
        throw new PracticeError('invalid', `Unbekannte Leistung: ${treatmentId}.`)
    }
    await this.db.run(
      `UPDATE practitioners SET name = ?, title = ?, role_de = ?, role_en = ?, specialty_de = ?, specialty_en = ?, bio_de = ?, bio_en = ?,
         treatment_ids = ?, sort = ?, active = ? WHERE id = ?`,
      next.name,
      next.title,
      next.roleDe,
      next.roleEn,
      next.specialtyDe,
      next.specialtyEn,
      next.bioDe,
      next.bioEn,
      JSON.stringify(next.treatmentIds),
      next.sort,
      next.active ? 1 : 0,
      next.id,
    )
    return next
  }

  /** Creates a new practitioner profile. The id is derived from the name (umlauts transliterated) and made unique. */
  async createPractitioner(input: {
    name?: unknown
    title?: unknown
    roleDe?: unknown
    roleEn?: unknown
    specialtyDe?: unknown
    specialtyEn?: unknown
    bioDe?: unknown
    bioEn?: unknown
    treatmentIds?: readonly string[]
    sort?: number
    active?: boolean
  }): Promise<Practitioner> {
    const clean = (label: string, value: unknown, max: number): string => {
      const text = typeof value === 'string' ? value.trim() : ''
      if (text.length > max) throw new PracticeError('invalid', `${label} ist zu lang (höchstens ${String(max)} Zeichen).`)
      return text
    }
    const name = clean('Name', input.name, 120)
    if (name.length < 2) throw new PracticeError('invalid', 'Der Name ist erforderlich (höchstens 120 Zeichen).')
    const title = clean('Titel', input.title, 120)
    const roleDe = clean('Rolle (Deutsch)', input.roleDe, 200)
    const roleEn = clean('Rolle (English)', input.roleEn, 200)
    const specialtyDe = clean('Spezialisierung (Deutsch)', input.specialtyDe, 300)
    const specialtyEn = clean('Spezialisierung (English)', input.specialtyEn, 300)
    const bioDe = clean('Lebenslauf (Deutsch)', input.bioDe, 4000)
    const bioEn = clean('Lebenslauf (English)', input.bioEn, 4000)
    const treatmentIds = [...new Set(input.treatmentIds ?? [])]
    const treatments = await this.treatments()
    for (const treatmentId of treatmentIds) {
      if (!treatments.some((item) => item.id === treatmentId))
        throw new PracticeError('invalid', `Unbekannte Leistung: ${treatmentId}.`)
    }
    const all = await this.practitioners()
    const taken = new Set(all.map((item) => item.id))
    let base = name
      .toLowerCase()
      .replaceAll('ä', 'ae')
      .replaceAll('ö', 'oe')
      .replaceAll('ü', 'ue')
      .replaceAll('ß', 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '')
    if (base === '') base = 'therapeut'
    if (base === 'neu' || base === 'new') base = `${base}-profil`
    let id = base
    let suffix = 2
    while (taken.has(id)) {
      id = `${base.slice(0, 35)}-${String(suffix)}`
      suffix += 1
    }
    const sort = input.sort ?? all.reduce((max, item) => Math.max(max, item.sort), 0) + 1
    if (!Number.isInteger(sort)) throw new PracticeError('invalid', 'Die Reihenfolge muss eine ganze Zahl sein.')
    const active = input.active ?? true
    await this.db.run(
      `INSERT INTO practitioners (id, name, title, role_de, role_en, specialty_de, specialty_en, bio_de, bio_en, treatment_ids, sort, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      title,
      roleDe,
      roleEn,
      specialtyDe,
      specialtyEn,
      bioDe,
      bioEn,
      JSON.stringify(treatmentIds),
      sort,
      active ? 1 : 0,
    )
    return (await this.practitioner(id))!
  }

  // ---- opening hours ----
  async openingHours(): Promise<OpeningRule[]> {
    const rows = await this.db.all<{ weekday: number; start_min: number; end_min: number }>(
      'SELECT weekday, start_min, end_min FROM opening_hours ORDER BY weekday, start_min',
    )
    return rows.map((row) => ({ weekday: row.weekday, startMin: row.start_min, endMin: row.end_min }))
  }

  /** Replaces all opening windows; each row is { weekday, start, end } as written in the admin form. */
  async replaceOpeningHours(rows: readonly WindowInput[]): Promise<OpeningRule[]> {
    const windows = rows.map((row) => parseWindow(row.weekday, row.start, row.end, 'Ordinationszeit'))
    ensureNoOverlap(windows, 'Ordinationszeit')
    windows.sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin)
    await this.db.transaction(async (tx) => {
      await tx.run('DELETE FROM opening_hours')
      for (const window of windows) {
        await tx.run('INSERT INTO opening_hours (weekday, start_min, end_min) VALUES (?, ?, ?)', window.weekday, window.startMin, window.endMin)
      }
    })
    return windows
  }

  // ---- schedules, breaks ----
  async scheduleFor(practitionerId: string): Promise<ScheduleRule[]> {
    const rows = await this.db.all<{ practitioner_id: string; weekday: number; start_min: number; end_min: number }>(
      'SELECT practitioner_id, weekday, start_min, end_min FROM practitioner_schedules WHERE practitioner_id = ? ORDER BY weekday, start_min',
      practitionerId,
    )
    return rows.map((row) => ({ practitionerId: row.practitioner_id, weekday: row.weekday, startMin: row.start_min, endMin: row.end_min }))
  }

  async schedules(): Promise<ScheduleRule[]> {
    const rows = await this.db.all<{ practitioner_id: string; weekday: number; start_min: number; end_min: number }>(
      'SELECT practitioner_id, weekday, start_min, end_min FROM practitioner_schedules ORDER BY practitioner_id, weekday, start_min',
    )
    return rows.map((row) => ({ practitionerId: row.practitioner_id, weekday: row.weekday, startMin: row.start_min, endMin: row.end_min }))
  }

  async breaks(): Promise<BreakRule[]> {
    const rows = await this.db.all<BreakRow>('SELECT * FROM breaks ORDER BY weekday, start_min, id')
    return rows.map(toBreak)
  }

  /** Replaces one practitioner's working windows and own breaks; practice-wide breaks (practitioner_id NULL) stay. */
  async replacePractitionerSchedule(
    practitionerId: string,
    windows: readonly ScheduleWindowInput[],
    breaks: readonly BreakWindowInput[],
  ): Promise<void> {
    const practitioner = await this.practitioner(practitionerId)
    if (practitioner === undefined) throw new PracticeError('not-found', 'Diese:r Therapeut:in existiert nicht.')
    for (const window of windows) {
      if (!Number.isInteger(window.weekday) || window.weekday < 1 || window.weekday > 7)
        throw new PracticeError('invalid', 'Ungültiger Wochentag im Dienstplan.')
      if (!Number.isInteger(window.startMin) || !Number.isInteger(window.endMin) || window.startMin < 0 || window.endMin > 1440 || window.startMin >= window.endMin)
        throw new PracticeError('invalid', `Dienstplan ${weekdayLabel(window.weekday, 'de')}: Beginn und Ende prüfen.`)
    }
    ensureNoOverlap(
      windows.map((window) => ({ weekday: window.weekday, startMin: window.startMin, endMin: window.endMin })),
      'Dienstplan',
    )
    for (const row of breaks) {
      if (!Number.isInteger(row.weekday) || row.weekday < 1 || row.weekday > 7)
        throw new PracticeError('invalid', 'Ungültiger Wochentag bei der Pause.')
      if (!Number.isInteger(row.startMin) || !Number.isInteger(row.endMin) || row.startMin < 0 || row.endMin > 1440 || row.startMin >= row.endMin)
        throw new PracticeError('invalid', `Pause ${weekdayLabel(row.weekday, 'de')}: Beginn und Ende prüfen.`)
      const inside = windows.some(
        (window) => window.weekday === row.weekday && window.startMin <= row.startMin && row.endMin <= window.endMin,
      )
      if (!inside)
        throw new PracticeError(
          'invalid',
          `Pause am ${weekdayLabel(row.weekday, 'de')}: Sie muss innerhalb der Arbeitszeit an diesem Tag liegen.`,
        )
      if (row.label.length > 80) throw new PracticeError('invalid', 'Der Name der Pause ist zu lang.')
    }
    await this.db.transaction(async (tx) => {
      await tx.run('DELETE FROM practitioner_schedules WHERE practitioner_id = ?', practitionerId)
      for (const window of windows) {
        await tx.run(
          'INSERT INTO practitioner_schedules (practitioner_id, weekday, start_min, end_min) VALUES (?, ?, ?, ?)',
          practitionerId,
          window.weekday,
          window.startMin,
          window.endMin,
        )
      }
      await tx.run('DELETE FROM breaks WHERE practitioner_id = ?', practitionerId)
      for (const row of breaks) {
        await tx.run(
          'INSERT INTO breaks (practitioner_id, weekday, start_min, end_min, label) VALUES (?, ?, ?, ?, ?)',
          practitionerId,
          row.weekday,
          row.startMin,
          row.endMin,
          row.label.trim(),
        )
      }
    })
  }

  // ---- closures ----
  async closures(): Promise<Closure[]> {
    const rows = await this.db.all<ClosureRow>('SELECT * FROM closures ORDER BY date_from, id')
    return rows.map(toClosure)
  }

  async addClosure(input: { dateFrom: unknown; dateTo: unknown; label?: unknown }): Promise<Closure> {
    const dateFrom = text(input.dateFrom)
    const dateTo = text(input.dateTo)
    const label = text(input.label)
    if (!isValidDate(dateFrom) || !isValidDate(dateTo))
      throw new PracticeError('invalid', 'Bitte ein gültiges Datum (JJJJ-MM-TT) eingeben.')
    if (dateFrom > dateTo) throw new PracticeError('invalid', 'Das Ende muss am oder nach dem Beginn liegen.')
    if (label.length > 120) throw new PracticeError('invalid', 'Die Bezeichnung ist zu lang (höchstens 120 Zeichen).')
    if (label === '') throw new PracticeError('invalid', 'Bitte eine Bezeichnung angeben (z. B. Urlaub oder Feiertag).')
    const result = await this.db.get<ClosureRow>(
      'INSERT INTO closures (date_from, date_to, label) VALUES (?, ?, ?) RETURNING *',
      dateFrom,
      dateTo,
      label,
    )
    return toClosure(result!)
  }

  async removeClosure(id: number): Promise<boolean> {
    const { changes } = await this.db.run('DELETE FROM closures WHERE id = ?', id)
    return changes > 0
  }

  // ---- blocks ----
  async blocks(): Promise<Block[]> {
    const rows = await this.db.all<BlockRow>('SELECT * FROM blocks ORDER BY date, start_min, id')
    return rows.map(toBlock)
  }

  async addBlock(input: { practitionerId?: unknown; date: unknown; start: unknown; end: unknown; reason?: unknown }): Promise<Block> {
    const rawPractitioner = text(input.practitionerId)
    const practitionerId = rawPractitioner === '' ? null : rawPractitioner
    if (practitionerId !== null && (await this.practitioner(practitionerId)) === undefined)
      throw new PracticeError('invalid', 'Bitte eine gültige Person wählen oder „ganze Praxis“ lassen.')
    const date = text(input.date)
    if (!isValidDate(date)) throw new PracticeError('invalid', 'Bitte ein gültiges Datum (JJJJ-MM-TT) eingeben.')
    const startMin = parseTime(text(input.start))
    const endMin = parseTime(text(input.end))
    if (startMin === undefined || endMin === undefined) throw new PracticeError('invalid', 'Bitte Zeiten als HH:MM eingeben.')
    if (startMin >= endMin) throw new PracticeError('invalid', 'Das Ende muss nach dem Beginn liegen.')
    const reason = text(input.reason)
    if (reason.length > 120) throw new PracticeError('invalid', 'Der Grund ist zu lang (höchstens 120 Zeichen).')
    const result = await this.db.get<BlockRow>(
      'INSERT INTO blocks (practitioner_id, date, start_min, end_min, reason) VALUES (?, ?, ?, ?, ?) RETURNING *',
      practitionerId,
      date,
      startMin,
      endMin,
      reason,
    )
    return toBlock(result!)
  }

  async removeBlock(id: number): Promise<boolean> {
    const { changes } = await this.db.run('DELETE FROM blocks WHERE id = ?', id)
    return changes > 0
  }

  /** Everything the availability rules need, read fresh from the database. */
  async rules(): Promise<RulesSnapshot> {
    const [openingHours, closures, practitioners, schedules, breaks, blocks] = await Promise.all([
      this.openingHours(),
      this.closures(),
      this.practitioners({ activeOnly: true }),
      this.schedules(),
      this.breaks(),
      this.blocks(),
    ])
    return {
      openingHours,
      closures: closures.map((closure) => ({ dateFrom: closure.dateFrom, dateTo: closure.dateTo })),
      practitioners: practitioners.map((practitioner) => ({
        id: practitioner.id,
        sort: practitioner.sort,
        treatmentIds: practitioner.treatmentIds,
      })),
      schedules,
      breaks,
      blocks,
    }
  }
}
