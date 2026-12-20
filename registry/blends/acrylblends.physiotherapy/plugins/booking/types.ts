/** Bookings: statuses, the booking record and the errors the service throws. */
import type { Locale } from '../practice/index.ts'

export type BookingStatus = 'requested' | 'confirmed' | 'cancelled' | 'expired' | 'completed' | 'no_show'

export const BOOKING_STATUSES: readonly BookingStatus[] = ['requested', 'confirmed', 'cancelled', 'expired', 'completed', 'no_show']

export function isBookingStatus(value: string): value is BookingStatus {
  return (BOOKING_STATUSES as readonly string[]).includes(value)
}

export interface Booking {
  readonly id: string
  readonly reference: string
  readonly treatmentId: string
  readonly practitionerId: string
  readonly date: string
  readonly startMin: number
  readonly durationMin: number
  readonly patientName: string
  readonly patientPhone: string
  readonly patientEmail: string
  readonly isNewPatient: boolean
  readonly note: string
  /** A home visit's address; empty for a treatment in the practice. */
  readonly visitStreet: string
  readonly visitZip: string
  readonly visitCity: string
  /** The treatment series this booking draws one session from; null when it is not on a prescription. */
  readonly seriesId: string | null
  readonly gdprConsentAt: string
  readonly status: BookingStatus
  readonly manageToken: string
  readonly locale: Locale
  readonly source: 'online' | 'staff'
  readonly holdExpiresAt: string | null
  readonly calendarSequence: number
  readonly createdAt: string
  readonly updatedAt: string
}

export type BookingErrorCode = 'validation' | 'not-found' | 'conflict' | 'invalid-state'
export type BookingErrorField = 'treatment' | 'practitioner' | 'date' | 'time' | 'name' | 'phone' | 'email' | 'note' | 'consent' | 'visitAddress' | 'series' | 'seriesEmail' | 'seriesEmpty' | 'seriesSessions' | 'prescription'

export class BookingError extends Error {
  readonly code: BookingErrorCode
  readonly field: BookingErrorField | undefined
  constructor(code: BookingErrorCode, message: string, field?: BookingErrorField) {
    super(message)
    this.name = 'BookingError'
    this.code = code
    this.field = field
  }
}

export interface BookingRow {
  id: string
  reference: string
  treatment_id: string
  practitioner_id: string
  date: string
  start_min: number
  duration_min: number
  patient_name: string
  patient_phone: string
  patient_email: string
  is_new_patient: number
  note: string
  visit_street: string
  visit_zip: string
  visit_city: string
  series_id: string | null
  gdpr_consent_at: string
  status: string
  manage_token: string
  locale: string
  source: string
  hold_expires_at: string | null
  calendar_sequence: number
  created_at: string
  updated_at: string
}

export function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    reference: row.reference,
    treatmentId: row.treatment_id,
    practitionerId: row.practitioner_id,
    date: row.date,
    startMin: row.start_min,
    durationMin: row.duration_min,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    patientEmail: row.patient_email,
    isNewPatient: row.is_new_patient !== 0,
    note: row.note,
    visitStreet: row.visit_street ?? '',
    visitZip: row.visit_zip ?? '',
    visitCity: row.visit_city ?? '',
    seriesId: row.series_id ?? null,
    gdprConsentAt: row.gdpr_consent_at,
    status: isBookingStatus(row.status) ? row.status : 'requested',
    manageToken: row.manage_token,
    locale: row.locale === 'en' ? 'en' : 'de',
    source: row.source === 'staff' ? 'staff' : 'online',
    holdExpiresAt: row.hold_expires_at,
    calendarSequence: row.calendar_sequence,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
