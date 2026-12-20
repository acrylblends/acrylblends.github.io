/**
 * The booking service: free slots, the booking lifecycle (request, accept, cancel, move, complete, no-show), hold expiry, day-before reminders,
 * and the patient emails that go with each step. Double-booking is prevented inside one database transaction that re-reads the held bookings
 * and inserts only when the chosen practitioner is still free.
 */
import { randomInt, randomUUID } from 'node:crypto'
import type { Db, DbExecutor } from '@acryldev/blends/db'
import type { BookingMailInput, MailKind, MailService } from '../mail/index.ts'
import type { Locale, PracticeService, Treatment } from '../practice/index.ts'
import { SeriesError, type PrescriptionUpload, type SeriesService } from '../series/index.ts'
import {
  addDays,
  choosePractitioner,
  computeSlots,
  formatTime,
  holdsSlot,
  isPractitionerFree,
  isValidDate,
  parseTime,
  viennaNow,
  type DomainBooking,
  type DomainRules,
  type FreeSlot,
  type SlotResult,
} from './domain.ts'
import { BookingError, toBooking, type Booking, type BookingRow, type BookingStatus } from './types.ts'

export interface AvailabilityResult {
  readonly treatment: Treatment
  readonly result: SlotResult
  readonly practitioners: readonly { readonly id: string; readonly name: string }[]
}

export interface CreateBookingInput {
  readonly treatmentId?: unknown
  readonly practitionerId?: unknown
  readonly date?: unknown
  readonly start?: unknown
  readonly patientName?: unknown
  readonly patientPhone?: unknown
  readonly patientEmail?: unknown
  readonly isNewPatient?: unknown
  readonly note?: unknown
  readonly consent?: unknown
  readonly locale?: unknown
  readonly visitStreet?: unknown
  readonly visitZip?: unknown
  readonly visitCity?: unknown
  readonly seriesCode?: unknown
  readonly seriesSessions?: unknown
  readonly prescription?: PrescriptionUpload
}

export interface MoveChanges {
  readonly date?: string
  readonly startMin?: number
  readonly practitionerId?: string
  readonly treatmentId?: string
}

export interface ListFilter {
  readonly from?: string
  readonly to?: string
  readonly status?: string
  readonly practitionerId?: string
  readonly q?: string
}

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function newReference(): string {
  let code = ''
  for (let i = 0; i < 6; i += 1) code += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]
  return `PT-${code}`
}

const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const truthy = (value: unknown): boolean => value === true || value === 'on' || value === '1' || value === 1 || value === 'true'

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/
const PHONE = /^[+0-9 ()\/.-]{5,40}$/

interface HeldRow {
  id: string
  practitioner_id: string
  date: string
  start_min: number
  duration_min: number
  status: string
  hold_expires_at: string | null
}

const toDomainBooking = (row: HeldRow): DomainBooking => ({
  id: row.id,
  practitionerId: row.practitioner_id,
  date: row.date,
  startMin: row.start_min,
  durationMin: row.duration_min,
  status: row.status,
  holdExpiresAt: row.hold_expires_at,
})

export class BookingService {
  private readonly db: Db
  private readonly practice: PracticeService
  private readonly mail: MailService
  private readonly series: SeriesService

  constructor(db: Db, practice: PracticeService, mail: MailService, series: SeriesService) {
    this.db = db
    this.practice = practice
    this.mail = mail
    this.series = series
  }

  // ---- availability ----

  private async domainRules(bookings: readonly HeldRow[]): Promise<{ rules: DomainRules; settings: Awaited<ReturnType<PracticeService['bookingSettings']>> }> {
    const [snapshot, settings] = await Promise.all([this.practice.rules(), this.practice.bookingSettings()])
    const rules: DomainRules = {
      openingHours: snapshot.openingHours,
      closures: snapshot.closures,
      practitioners: snapshot.practitioners,
      schedules: snapshot.schedules,
      breaks: snapshot.breaks.map((item) => ({
        practitionerId: item.practitionerId,
        weekday: item.weekday,
        startMin: item.startMin,
        endMin: item.endMin,
      })),
      blocks: snapshot.blocks.map((block) => ({
        practitionerId: block.practitionerId,
        date: block.date,
        startMin: block.startMin,
        endMin: block.endMin,
      })),
      bookings: bookings.map(toDomainBooking),
      leadTimeMinutes: settings.leadTimeMinutes,
      maxDaysAhead: settings.maxDaysAhead,
      slotStepMinutes: settings.slotStepMinutes,
    }
    return { rules, settings }
  }

  private async heldBookingsFor(date: string, executor: DbExecutor = this.db): Promise<HeldRow[]> {
    return executor.all<HeldRow>(
      `SELECT id, practitioner_id, date, start_min, duration_min, status, hold_expires_at
       FROM bookings WHERE date = ? AND status IN ('requested', 'confirmed')`,
      date,
    )
  }

  async availability(
    input: { readonly treatmentId: string; readonly practitionerId?: string; readonly date: string },
    now: Date = new Date(),
  ): Promise<AvailabilityResult> {
    const treatment = await this.practice.treatment(input.treatmentId)
    if (treatment === undefined || !treatment.active) throw new BookingError('not-found', 'Diese Leistung gibt es nicht.', 'treatment')
    if (!treatment.bookableOnline)
      throw new BookingError('validation', 'Diese Leistung ist nicht online buchbar.', 'treatment')
    const practitionerId = input.practitionerId === undefined || input.practitionerId === '' ? 'any' : input.practitionerId
    const date = input.date
    const snapshot = await this.practice.rules()
    const settings = await this.practice.bookingSettings()
    const nowInfo = this.practice.nowParts(now)

    // Bookings are only needed when the date is in range and open; reading them all for the day is cheap.
    const bookings = isValidDate(date) ? await this.heldBookingsFor(date) : []
    const rules: DomainRules = {
      openingHours: snapshot.openingHours,
      closures: snapshot.closures,
      practitioners: snapshot.practitioners,
      schedules: snapshot.schedules,
      breaks: snapshot.breaks.map((item) => ({
        practitionerId: item.practitionerId,
        weekday: item.weekday,
        startMin: item.startMin,
        endMin: item.endMin,
      })),
      blocks: snapshot.blocks.map((block) => ({
        practitionerId: block.practitionerId,
        date: block.date,
        startMin: block.startMin,
        endMin: block.endMin,
      })),
      bookings: bookings.map(toDomainBooking),
      leadTimeMinutes: settings.leadTimeMinutes,
      maxDaysAhead: settings.maxDaysAhead,
      slotStepMinutes: settings.slotStepMinutes,
    }
    const result = computeSlots(rules, {
      date,
      durationMin: treatment.durationMin,
      treatmentId: treatment.id,
      practitionerId,
      now: { date: nowInfo.date, minutes: nowInfo.minutes },
      nowIso: now.toISOString(),
    })
    const eligibleIds = new Set(
      snapshot.practitioners
        .filter((practitioner) => practitioner.treatmentIds.length === 0 || practitioner.treatmentIds.includes(treatment.id))
        .map((practitioner) => practitioner.id),
    )
    const all = await this.practice.practitioners({ activeOnly: true })
    const practitioners = all.filter((practitioner) => eligibleIds.has(practitioner.id)).map((practitioner) => ({ id: practitioner.id, name: practitioner.name }))
    return { treatment, result, practitioners }
  }

  async slots(
    input: { readonly treatmentId: string; readonly practitionerId?: string; readonly date: string },
    now: Date = new Date(),
  ): Promise<readonly FreeSlot[]> {
    const availability = await this.availability(input, now)
    return availability.result.kind === 'ok' ? availability.result.slots : []
  }

  // ---- reads ----

  async get(id: string): Promise<Booking | undefined> {
    const row = await this.db.get<BookingRow>('SELECT * FROM bookings WHERE id = ?', id)
    return row === undefined ? undefined : toBooking(row)
  }

  async byReference(reference: string): Promise<Booking | undefined> {
    const row = await this.db.get<BookingRow>('SELECT * FROM bookings WHERE reference = ?', reference)
    return row === undefined ? undefined : toBooking(row)
  }

  async byToken(token: string): Promise<Booking | undefined> {
    if (token === '' || token.length > 120) return undefined
    const row = await this.db.get<BookingRow>('SELECT * FROM bookings WHERE manage_token = ?', token)
    return row === undefined ? undefined : toBooking(row)
  }

  async list(filter: ListFilter = {}): Promise<Booking[]> {
    const where: string[] = []
    const bindings: (string | number)[] = []
    if (filter.from !== undefined && filter.from !== '') {
      where.push('date >= ?')
      bindings.push(filter.from)
    }
    if (filter.to !== undefined && filter.to !== '') {
      where.push('date <= ?')
      bindings.push(filter.to)
    }
    if (filter.status !== undefined && filter.status !== '' && filter.status !== 'all') {
      if (filter.status === 'active') where.push(`status IN ('requested', 'confirmed')`)
      else {
        where.push('status = ?')
        bindings.push(filter.status)
      }
    }
    if (filter.practitionerId !== undefined && filter.practitionerId !== '') {
      where.push('practitioner_id = ?')
      bindings.push(filter.practitionerId)
    }
    if (filter.q !== undefined && filter.q.trim() !== '') {
      const like = `%${filter.q.trim().replace(/[\\%_]/g, (match) => `\\${match}`)}%`
      where.push(`(patient_name LIKE ? ESCAPE '\\' OR patient_phone LIKE ? ESCAPE '\\' OR patient_email LIKE ? ESCAPE '\\' OR reference LIKE ? ESCAPE '\\')`)
      bindings.push(like, like, like, like)
    }
    const rows = await this.db.all<BookingRow>(
      `SELECT * FROM bookings ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY date, start_min, id`,
      ...bindings,
    )
    return rows.map(toBooking)
  }

  // ---- mail helpers ----

  private async defaultOrigin(): Promise<string> {
    const env = process.env
    const configured = (env.PUBLIC_ORIGIN ?? env.WEBBOXES_APP_URL ?? '').trim()
    if (configured !== '') return configured.replace(/\/+$/, '')
    const info = await this.practice.info()
    return info.website.trim().replace(/\/+$/, '')
  }

  private async mailFor(
    booking: Booking,
    kind: MailKind,
    options: { readonly now: Date; readonly baseUrl?: string; readonly holdHours?: number; readonly reason?: string; readonly calendarStatus?: 'requested' | 'confirmed' | 'cancelled' },
  ): Promise<void> {
    const [info, treatment, practitioner, settings] = await Promise.all([
      this.practice.info(),
      this.practice.treatment(booking.treatmentId),
      this.practice.practitioner(booking.practitionerId),
      this.practice.bookingSettings(),
    ])
    const locale = booking.locale
    const origin = ((options.baseUrl ?? (await this.defaultOrigin())) || '').replace(/\/+$/, '')
    const series = booking.seriesId === null ? undefined : await this.series.get(booking.seriesId)
    const visitAddress = booking.visitStreet === '' ? '' : `${booking.visitStreet}, ${booking.visitZip} ${booking.visitCity}`
    const managePath = locale === 'de' ? `/termin/verwalten/${booking.manageToken}` : `/en/booking/manage/${booking.manageToken}`
    const calendarPath = locale === 'de' ? `/termin/kalender/${booking.manageToken}.ics` : `/en/booking/calendar/${booking.manageToken}.ics`
    const calendarStatus =
      options.calendarStatus ?? (booking.status === 'confirmed' ? 'confirmed' : booking.status === 'requested' ? 'requested' : 'cancelled')
    const input: BookingMailInput = {
      kind,
      locale,
      patientName: booking.patientName,
      patientEmail: booking.patientEmail,
      reference: booking.reference,
      bookingId: booking.id,
      treatmentName:
        treatment === undefined ? (locale === 'de' ? 'Leistung' : 'Treatment') : locale === 'de' ? treatment.nameDe : treatment.nameEn,
      practitionerName: practitioner?.name ?? 'Team',
      date: booking.date,
      dateLabel: this.practice.dateLabel(booking.date, locale),
      startMin: booking.startMin,
      durationMin: booking.durationMin,
      calendarSequence: booking.calendarSequence,
      calendarStatus,
      manageUrl: `${origin}${managePath}`,
      calendarUrl: `${origin}${calendarPath}`,
      practice: { name: info.name, street: info.street, zip: info.zip, city: info.city, phone: info.phone, email: info.email },
      holdHours: options.holdHours ?? settings.holdHours,
      ...(options.reason === undefined || options.reason === '' ? {} : { reason: options.reason }),
      ...(series === undefined ? {} : { seriesCode: series.code, seriesRemaining: series.remainingSessions, seriesTotal: series.totalSessions }),
      ...(visitAddress === '' ? {} : { visitAddress }),
      now: options.now,
    }
    await this.mail.bookingMail(input)
  }

  // ---- lifecycle ----

  private checkDate(inputDate: string, now: Date, maxDaysAhead: number): void {
    if (!isValidDate(inputDate)) throw new BookingError('validation', 'Bitte ein gültiges Datum wählen.', 'date')
    const today = this.practice.today(now)
    if (inputDate < today) throw new BookingError('validation', 'Dieses Datum liegt in der Vergangenheit.', 'date')
    if (inputDate > addDays(today, maxDaysAhead)) throw new BookingError('validation', 'Dieses Datum liegt zu weit in der Zukunft.', 'date')
  }

  async create(
    input: CreateBookingInput,
    options: { readonly now?: Date; readonly source?: 'online' | 'staff'; readonly baseUrl?: string } = {},
  ): Promise<Booking> {
    const now = options.now ?? new Date()
    const source = options.source ?? 'online'
    const nowIso = now.toISOString()

    const treatmentId = str(input.treatmentId)
    const treatment = await this.practice.treatment(treatmentId)
    if (treatment === undefined || !treatment.active) throw new BookingError('validation', 'Bitte wählen Sie eine Leistung.', 'treatment')
    if (treatment.emergency) throw new BookingError('validation', 'Bei Notfällen rufen Sie die Praxis bitte telefonisch an.', 'treatment')
    if (source === 'online' && !treatment.bookableOnline)
      throw new BookingError('validation', 'Diese Leistung ist nicht online buchbar.', 'treatment')

    const date = str(input.date)
    this.checkDate(date, now, (await this.practice.bookingSettings()).maxDaysAhead)
    const startMin = parseTime(str(input.start))
    if (startMin === undefined) throw new BookingError('validation', 'Bitte eine gültige Uhrzeit wählen.', 'time')

    const patientName = str(input.patientName)
    if (patientName.length < 2 || patientName.length > 100) throw new BookingError('validation', 'Bitte geben Sie Ihren Namen an.', 'name')
    const patientPhone = str(input.patientPhone)
    if (!PHONE.test(patientPhone) || (patientPhone.match(/\d/g)?.length ?? 0) < 5)
      throw new BookingError('validation', 'Bitte geben Sie eine Telefonnummer an.', 'phone')
    const patientEmail = str(input.patientEmail).toLowerCase()
    if (patientEmail.length > 200 || !EMAIL.test(patientEmail))
      throw new BookingError('validation', 'Bitte geben Sie eine gültige E-Mail-Adresse an.', 'email')
    const note = typeof input.note === 'string' ? input.note.trim() : ''
    if (note.length > 500) throw new BookingError('validation', 'Die Nachricht ist zu lang (höchstens 500 Zeichen).', 'note')
    if (source === 'online' && !truthy(input.consent))
      throw new BookingError('validation', 'Bitte bestätigen Sie die Datenschutzerklärung.', 'consent')
    let visitStreet = ''
    let visitZip = ''
    let visitCity = ''
    if (treatment.homeVisit) {
      visitStreet = str(input.visitStreet)
      visitZip = str(input.visitZip)
      visitCity = str(input.visitCity)
      if (visitStreet.length < 2 || visitStreet.length > 120 || visitZip.length < 3 || visitZip.length > 12 || visitCity.length < 2 || visitCity.length > 80)
        throw new BookingError('validation', 'Bitte geben Sie für den Hausbesuch Straße, PLZ und Ort an.', 'visitAddress')
    }
    const seriesCode = str(input.seriesCode)
    const hasPrescription = input.prescription !== undefined
    if (seriesCode !== '' && hasPrescription)
      throw new BookingError('validation', 'Bitte entweder eine Verordnung hochladen oder einen Serien-Code angeben, nicht beides.', 'series')
    let totalSessions = 6
    if (hasPrescription) {
      const rawSessions = input.seriesSessions === undefined || input.seriesSessions === '' ? 6 : Number(input.seriesSessions)
      if (!Number.isInteger(rawSessions) || rawSessions < 1 || rawSessions > 30)
        throw new BookingError('validation', 'Die Zahl der Einheiten muss zwischen 1 und 30 liegen.', 'seriesSessions')
      totalSessions = rawSessions
    }
    let prepared: Awaited<ReturnType<SeriesService['storePrescriptionFile']>> | undefined
    if (input.prescription !== undefined) {
      try {
        prepared = await this.series.storePrescriptionFile(input.prescription)
      } catch (error) {
        if (error instanceof SeriesError) throw new BookingError('validation', error.message, 'prescription')
        throw error
      }
    }
    const locale: Locale = input.locale === 'en' ? 'en' : 'de'
    const isNewPatient = truthy(input.isNewPatient)
    const requestedPractitioner = str(input.practitionerId) || 'any'

    const [snapshot, settings] = await Promise.all([this.practice.rules(), this.practice.bookingSettings()])
    if (requestedPractitioner !== 'any') {
      const eligible = snapshot.practitioners.find((practitioner) => practitioner.id === requestedPractitioner)
      if (eligible === undefined) throw new BookingError('validation', 'Bitte eine gültige Therapeut:in wählen.', 'practitioner')
      if (eligible.treatmentIds.length > 0 && !eligible.treatmentIds.includes(treatment.id))
        throw new BookingError('validation', 'Diese Leistung ist bei der gewählten Person nicht möglich.', 'practitioner')
    }

    const nowInfo = this.practice.nowParts(now)
    let created: { id: string }
    try {
      created = await this.db.transaction(async (tx) => {
      const bookings = await this.heldBookingsFor(date, tx)
      const rules: DomainRules = {
        openingHours: snapshot.openingHours,
        closures: snapshot.closures,
        practitioners: snapshot.practitioners,
        schedules: snapshot.schedules,
        breaks: snapshot.breaks.map((item) => ({
          practitionerId: item.practitionerId,
          weekday: item.weekday,
          startMin: item.startMin,
          endMin: item.endMin,
        })),
        blocks: snapshot.blocks.map((block) => ({
          practitionerId: block.practitionerId,
          date: block.date,
          startMin: block.startMin,
          endMin: block.endMin,
        })),
        bookings: bookings.map(toDomainBooking),
        leadTimeMinutes: settings.leadTimeMinutes,
        maxDaysAhead: settings.maxDaysAhead,
        slotStepMinutes: settings.slotStepMinutes,
      }
      // Lead time: the same rule the slot list applies.
      if (date === nowInfo.date && startMin < nowInfo.minutes + settings.leadTimeMinutes)
        throw new BookingError('conflict', 'Dieser Termin ist inzwischen vergeben. Bitte wählen Sie eine andere Uhrzeit.', 'time')
      const practitionerId = choosePractitioner(rules, {
        date,
        startMin,
        durationMin: treatment.durationMin,
        treatmentId: treatment.id,
        practitionerId: requestedPractitioner,
        nowIso,
      })
      if (practitionerId === undefined)
        throw new BookingError('conflict', 'Dieser Termin ist inzwischen vergeben. Bitte wählen Sie eine andere Uhrzeit.', 'time')

      const status: BookingStatus = source === 'staff' || settings.autoAccept ? 'confirmed' : 'requested'
      const holdExpiresAt = status === 'requested' ? new Date(now.getTime() + settings.holdHours * 3_600_000).toISOString() : null
      const id = randomUUID()
      let reference = newReference()
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const clash = await tx.get<{ id: string }>('SELECT id FROM bookings WHERE reference = ?', reference)
        if (clash === undefined) break
        reference = newReference()
      }
      const manageToken = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '').slice(0, 8)
      let seriesId: string | null = null
      try {
        if (seriesCode !== '') {
          try {
            seriesId = (await this.series.resolveForBooking(seriesCode, patientEmail, tx)).id
          } catch (error) {
            if (error instanceof SeriesError) {
              const field = error.code === 'misuse' ? 'seriesEmail' : error.code === 'no-remaining' ? 'seriesEmpty' : 'series'
              throw new BookingError('validation', error.message, field)
            }
            throw error
          }
        } else if (prepared !== undefined) {
          const series = await this.series.createSeries(
            { patientName, patientEmail, patientPhone, totalSessions },
            tx,
            { now },
          )
          await this.series.insertPrescription(series.id, prepared, tx)
          seriesId = series.id
        }
      } catch (error) {
        if (error instanceof SeriesError) throw new BookingError('validation', error.message, 'series')
        throw error
      }
      await tx.run(
        `INSERT INTO bookings (id, reference, treatment_id, practitioner_id, date, start_min, duration_min, patient_name, patient_phone,
           patient_email, is_new_patient, note, visit_street, visit_zip, visit_city, series_id, gdpr_consent_at, status, manage_token, locale,
           source, hold_expires_at, calendar_sequence, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        id,
        reference,
        treatment.id,
        practitionerId,
        date,
        startMin,
        treatment.durationMin,
        patientName,
        patientPhone,
        patientEmail,
        isNewPatient ? 1 : 0,
        note,
        visitStreet,
        visitZip,
        visitCity,
        seriesId,
        nowIso,
        status,
        manageToken,
        locale,
        source,
        holdExpiresAt,
        nowIso,
        nowIso,
      )
      await tx.run(
        'INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)',
        id,
        status,
        nowIso,
        source === 'staff' ? 'staff' : 'patient',
        '',
      )
      return { id }
      })
    } catch (error) {
      if (prepared !== undefined) await this.series.discardPrepared(prepared)
      throw error
    }

    const booking = (await this.get(created.id))!
    await this.mailFor(booking, booking.status === 'confirmed' ? 'confirmed' : 'requested', {
      now,
      ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      holdHours: settings.holdHours,
    })
    return booking
  }

  /** Removes the seeded fictional demo bookings and their events and reminders; no emails are sent. Real bookings are untouched. */
  async deleteDemoBookings(): Promise<number> {
    return this.db.transaction(async (tx) => {
      const rows = await tx.all<{ id: string }>(
        "SELECT b.id FROM bookings b WHERE EXISTS (SELECT 1 FROM booking_events e WHERE e.booking_id = b.id AND e.actor = 'seed')",
      )
      for (const row of rows) {
        await tx.run('DELETE FROM reminders WHERE booking_id = ?', row.id)
        await tx.run('DELETE FROM booking_events WHERE booking_id = ?', row.id)
        await tx.run('DELETE FROM bookings WHERE id = ?', row.id)
      }
      return rows.length
    })
  }

  async accept(id: string, actor: string, options: { readonly now?: Date; readonly baseUrl?: string } = {}): Promise<Booking> {
    const now = options.now ?? new Date()
    const booking = await this.get(id)
    if (booking === undefined) throw new BookingError('not-found', 'Dieser Termin existiert nicht.')
    if (booking.status !== 'requested') throw new BookingError('invalid-state', 'Nur offene Anfragen können bestätigt werden.')
    const nowIso = now.toISOString()
    const changed = await this.db.transaction(async (tx) => {
      const result = await tx.run(
        `UPDATE bookings SET status = 'confirmed', hold_expires_at = NULL, calendar_sequence = calendar_sequence + 1, updated_at = ?
         WHERE id = ? AND status = 'requested'`,
        nowIso,
        id,
      )
      if (result.changes === 0) return false
      await tx.run('INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)', id, 'confirmed', nowIso, actor, '')
      return true
    })
    if (!changed) throw new BookingError('invalid-state', 'Nur offene Anfragen können bestätigt werden.')
    const updated = (await this.get(id))!
    await this.mailFor(updated, 'confirmed', { now, ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }), calendarStatus: 'confirmed' })
    return updated
  }

  async cancel(
    id: string,
    actor: string,
    options: { readonly reason?: string; readonly now?: Date; readonly byPatient?: boolean; readonly baseUrl?: string } = {},
  ): Promise<Booking> {
    const now = options.now ?? new Date()
    const booking = await this.get(id)
    if (booking === undefined) throw new BookingError('not-found', 'Dieser Termin existiert nicht.')
    if (booking.status !== 'requested' && booking.status !== 'confirmed')
      throw new BookingError('invalid-state', 'Dieser Termin kann nicht mehr abgesagt werden.')
    if (options.byPatient === true && booking.date < this.practice.today(now))
      throw new BookingError('invalid-state', 'Dieser Termin liegt in der Vergangenheit.')
    const nowIso = now.toISOString()
    const reason = (options.reason ?? '').trim().slice(0, 300)
    const changed = await this.db.transaction(async (tx) => {
      const result = await tx.run(
        `UPDATE bookings SET status = 'cancelled', hold_expires_at = NULL, calendar_sequence = calendar_sequence + 1, updated_at = ?
         WHERE id = ? AND status IN ('requested', 'confirmed')`,
        nowIso,
        id,
      )
      if (result.changes === 0) return false
      await tx.run('INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)', id, 'cancelled', nowIso, actor, reason)
      return true
    })
    if (!changed) throw new BookingError('invalid-state', 'Dieser Termin kann nicht mehr abgesagt werden.')
    const updated = (await this.get(id))!
    await this.mailFor(updated, 'cancelled', {
      now,
      ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      ...(reason === '' ? {} : { reason }),
      calendarStatus: 'cancelled',
    })
    return updated
  }

  async move(
    id: string,
    changes: MoveChanges,
    actor: string,
    options: { readonly now?: Date; readonly byPatient?: boolean; readonly baseUrl?: string } = {},
  ): Promise<Booking> {
    const now = options.now ?? new Date()
    const booking = await this.get(id)
    if (booking === undefined) throw new BookingError('not-found', 'Dieser Termin existiert nicht.')
    if (booking.status !== 'requested' && booking.status !== 'confirmed')
      throw new BookingError('invalid-state', 'Dieser Termin kann nicht mehr verschoben werden.')

    const treatmentId = changes.treatmentId ?? booking.treatmentId
    const treatment = await this.practice.treatment(treatmentId)
    if (treatment === undefined || !treatment.active) throw new BookingError('validation', 'Diese Leistung gibt es nicht.', 'treatment')
    if (treatment.emergency) throw new BookingError('validation', 'Bei Notfällen rufen Sie die Praxis bitte telefonisch an.', 'treatment')
    if (booking.source === 'online' && !treatment.bookableOnline)
      throw new BookingError('validation', 'Diese Leistung ist nicht online buchbar.', 'treatment')
    if (treatment.homeVisit && booking.visitStreet === '')
      throw new BookingError('validation', 'Für einen Hausbesuch fehlt die Adresse. Bitte neu buchen.', 'visitAddress')

    const date = changes.date ?? booking.date
    const startMin = changes.startMin ?? booking.startMin
    const [snapshot, settings] = await Promise.all([this.practice.rules(), this.practice.bookingSettings()])
    this.checkDate(date, now, settings.maxDaysAhead)
    if (options.byPatient === true && booking.date < this.practice.today(now))
      throw new BookingError('invalid-state', 'Dieser Termin liegt in der Vergangenheit.')

    const requestedPractitioner = changes.practitionerId ?? booking.practitionerId
    if (requestedPractitioner !== 'any') {
      const eligible = snapshot.practitioners.find((practitioner) => practitioner.id === requestedPractitioner)
      if (eligible === undefined) throw new BookingError('validation', 'Bitte eine gültige Therapeut:in wählen.', 'practitioner')
      if (eligible.treatmentIds.length > 0 && !eligible.treatmentIds.includes(treatment.id))
        throw new BookingError('validation', 'Diese Leistung ist bei der gewählten Person nicht möglich.', 'practitioner')
    }

    const nowIso = now.toISOString()
    const nowInfo = this.practice.nowParts(now)
    const oldDate = booking.date
    const oldStart = booking.startMin
    const changed = await this.db.transaction(async (tx) => {
      if (date === nowInfo.date && startMin < nowInfo.minutes + settings.leadTimeMinutes)
        throw new BookingError('conflict', 'Dieser Termin ist inzwischen vergeben. Bitte wählen Sie eine andere Uhrzeit.', 'time')
      const dayRows = await this.heldBookingsFor(date, tx)
      const rules: DomainRules = {
        openingHours: snapshot.openingHours,
        closures: snapshot.closures,
        practitioners: snapshot.practitioners,
        schedules: snapshot.schedules,
        breaks: snapshot.breaks.map((item) => ({
          practitionerId: item.practitionerId,
          weekday: item.weekday,
          startMin: item.startMin,
          endMin: item.endMin,
        })),
        blocks: snapshot.blocks.map((block) => ({
          practitionerId: block.practitionerId,
          date: block.date,
          startMin: block.startMin,
          endMin: block.endMin,
        })),
        bookings: dayRows.map(toDomainBooking),
        leadTimeMinutes: settings.leadTimeMinutes,
        maxDaysAhead: settings.maxDaysAhead,
        slotStepMinutes: settings.slotStepMinutes,
      }
      const practitionerId = choosePractitioner(rules, {
        date,
        startMin,
        durationMin: treatment.durationMin,
        treatmentId: treatment.id,
        practitionerId: requestedPractitioner === 'any' ? 'any' : requestedPractitioner,
        nowIso,
        excludeBookingId: booking.id,
      })
      if (practitionerId === undefined)
        throw new BookingError('conflict', 'Dieser Termin ist inzwischen vergeben. Bitte wählen Sie eine andere Uhrzeit.', 'time')
      const status: BookingStatus = options.byPatient === true && !settings.autoAccept ? 'requested' : booking.status
      const holdExpiresAt = status === 'requested' ? new Date(now.getTime() + settings.holdHours * 3_600_000).toISOString() : null
      const result = await tx.run(
        `UPDATE bookings SET treatment_id = ?, practitioner_id = ?, date = ?, start_min = ?, duration_min = ?, status = ?,
           hold_expires_at = ?, calendar_sequence = calendar_sequence + 1, updated_at = ?
         WHERE id = ? AND status IN ('requested', 'confirmed')`,
        treatment.id,
        practitionerId,
        date,
        startMin,
        treatment.durationMin,
        status,
        holdExpiresAt,
        nowIso,
        booking.id,
      )
      if (result.changes === 0) return false
      await tx.run(
        'INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)',
        booking.id,
        'moved',
        nowIso,
        actor,
        `${oldDate} ${formatTime(oldStart)} -> ${date} ${formatTime(startMin)}`,
      )
      return true
    })
    if (!changed) throw new BookingError('invalid-state', 'Dieser Termin kann nicht mehr verschoben werden.')
    const updated = (await this.get(id))!
    await this.mailFor(updated, 'moved', {
      now,
      ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      holdHours: settings.holdHours,
      calendarStatus: updated.status === 'confirmed' ? 'confirmed' : 'requested',
    })
    return updated
  }

  async complete(id: string, actor: string, now: Date = new Date()): Promise<Booking> {
    return this.finish(id, 'completed', actor, now)
  }

  async noShow(id: string, actor: string, now: Date = new Date()): Promise<Booking> {
    return this.finish(id, 'no_show', actor, now)
  }

  private async finish(id: string, status: 'completed' | 'no_show', actor: string, now: Date): Promise<Booking> {
    const booking = await this.get(id)
    if (booking === undefined) throw new BookingError('not-found', 'Dieser Termin existiert nicht.')
    if (booking.status !== 'confirmed') throw new BookingError('invalid-state', 'Nur bestätigte Termine können abgeschlossen werden.')
    const nowIso = now.toISOString()
    await this.db.transaction(async (tx) => {
      await tx.run('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ? AND status = ?', status, nowIso, id, 'confirmed')
      await tx.run('INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)', id, status, nowIso, actor, '')
    })
    return (await this.get(id))!
  }

  // ---- time-driven work ----

  /** Releases unanswered requests whose hold ran out, with an email to each patient. Returns how many were released. */
  async releaseExpiredHolds(now: Date = new Date(), baseUrl?: string): Promise<number> {
    const nowIso = now.toISOString()
    const expired = await this.db.all<BookingRow>(
      `SELECT * FROM bookings WHERE status = 'requested' AND hold_expires_at IS NOT NULL AND hold_expires_at <= ? ORDER BY date, start_min`,
      nowIso,
    )
    let released = 0
    for (const row of expired) {
      const result = await this.db.run(
        `UPDATE bookings SET status = 'expired', hold_expires_at = NULL, updated_at = ?
         WHERE id = ? AND status = 'requested' AND hold_expires_at IS NOT NULL AND hold_expires_at <= ?`,
        nowIso,
        row.id,
        nowIso,
      )
      if (result.changes === 0) continue
      await this.db.run(
        'INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)',
        row.id,
        'expired',
        nowIso,
        'system',
        '',
      )
      released += 1
      const updated = await this.get(row.id)
      if (updated !== undefined)
        await this.mailFor(updated, 'expired', {
          now,
          ...(baseUrl === undefined ? {} : { baseUrl }),
          calendarStatus: 'cancelled',
        })
    }
    return released
  }

  /** Sends the day-before reminder for confirmed bookings on the reminder date, once per booking. Returns how many were sent. */
  async sendReminders(now: Date = new Date(), baseUrl?: string): Promise<number> {
    const settings = await this.practice.bookingSettings()
    const today = this.practice.today(now)
    const dueDate = addDays(today, settings.reminderDaysBefore)
    const rows = await this.db.all<BookingRow>(
      `SELECT b.* FROM bookings b
       WHERE b.status = 'confirmed' AND b.date = ?
         AND NOT EXISTS (SELECT 1 FROM reminders r WHERE r.booking_id = b.id AND r.kind = 'reminder' AND r.due_date = ?)
       ORDER BY b.date, b.start_min`,
      dueDate,
      dueDate,
    )
    let sent = 0
    for (const row of rows) {
      const nowIso = now.toISOString()
      const inserted = await this.db.run(
        'INSERT OR IGNORE INTO reminders (booking_id, kind, due_date, sent_at) VALUES (?, ?, ?, ?)',
        row.id,
        'reminder',
        dueDate,
        nowIso,
      )
      if (inserted.changes === 0) continue
      sent += 1
      const booking = toBooking(row)
      await this.mailFor(booking, 'reminder', {
        now,
        ...(baseUrl === undefined ? {} : { baseUrl }),
        calendarStatus: 'confirmed',
      })
    }
    return sent
  }

  /** One pass of the time-driven work: release expired holds, then send due reminders. */
  async tick(now: Date = new Date(), baseUrl?: string): Promise<{ readonly expired: number; readonly reminded: number }> {
    const expired = await this.releaseExpiredHolds(now, baseUrl)
    const reminded = await this.sendReminders(now, baseUrl)
    return { expired, reminded }
  }

  /** The calendar file for a booking's manage token. */
  async calendarForToken(token: string, now: Date = new Date(), baseUrl?: string): Promise<{ readonly filename: string; readonly content: string; readonly booking: Booking } | undefined> {
    const booking = await this.byToken(token)
    if (booking === undefined) return undefined
    const [info, treatment, practitioner] = await Promise.all([
      this.practice.info(),
      this.practice.treatment(booking.treatmentId),
      this.practice.practitioner(booking.practitionerId),
    ])
    const locale = booking.locale
    const origin = ((baseUrl ?? (await this.defaultOrigin())) || '').replace(/\/+$/, '')
    const managePath = locale === 'de' ? `/termin/verwalten/${booking.manageToken}` : `/en/booking/manage/${booking.manageToken}`
    const calendarPath = locale === 'de' ? `/termin/kalender/${booking.manageToken}.ics` : `/en/booking/calendar/${booking.manageToken}.ics`
    const calendarStatus = booking.status === 'confirmed' ? 'confirmed' : booking.status === 'requested' ? 'requested' : 'cancelled'
    const rendered = this.mail.render({
      kind: 'confirmed',
      locale,
      patientName: booking.patientName,
      patientEmail: booking.patientEmail,
      reference: booking.reference,
      bookingId: booking.id,
      treatmentName: treatment === undefined ? (locale === 'de' ? 'Leistung' : 'Treatment') : locale === 'de' ? treatment.nameDe : treatment.nameEn,
      practitionerName: practitioner?.name ?? 'Team',
      date: booking.date,
      dateLabel: this.practice.dateLabel(booking.date, locale),
      startMin: booking.startMin,
      durationMin: booking.durationMin,
      calendarSequence: booking.calendarSequence,
      calendarStatus,
      manageUrl: `${origin}${managePath}`,
      calendarUrl: `${origin}${calendarPath}`,
      practice: { name: info.name, street: info.street, zip: info.zip, city: info.city, phone: info.phone, email: info.email },
      now,
    })
    return { filename: `termin-${booking.reference}.ics`, content: rendered.ics, booking }
  }

  /** Whether a booking's slot would still be free for its own practitioner when excluding itself (used by move). */
  isFreeFor(rules: DomainRules, booking: Booking, date: string, startMin: number, durationMin: number, nowIso: string): boolean {
    return isPractitionerFree(rules, booking.practitionerId, date, startMin, durationMin, nowIso, booking.id)
  }
}

export { holdsSlot, viennaNow }
