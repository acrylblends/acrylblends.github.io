/** Treatment series (a prescription's sessions), their remaining count and the private prescription file. */

export type PrescriptionMime = 'application/pdf' | 'image/jpeg' | 'image/png'

/** The largest prescription file accepted (bytes). */
export const MAX_PRESCRIPTION_BYTES = 5 * 1024 * 1024
export const MAX_SERIES_SESSIONS = 30
/** Bookings in these statuses count as one session of their series; cancelled and expired release it again. */
export const COUNTED_BOOKING_STATUSES = ['requested', 'confirmed', 'completed', 'no_show'] as const

export interface PrescriptionInfo {
  readonly id: string
  readonly filename: string
  readonly mime: PrescriptionMime
  readonly bytes: number
  readonly uploadedAt: string
}

export interface TreatmentSeries {
  readonly id: string
  readonly code: string
  readonly patientName: string
  readonly patientEmail: string
  readonly patientPhone: string
  readonly totalSessions: number
  /** Bookings linked to the series that are requested, confirmed, completed or no_show. */
  readonly countedSessions: number
  /** totalSessions - countedSessions, never below zero. */
  readonly remainingSessions: number
  readonly demo: boolean
  readonly createdAt: string
  readonly updatedAt: string
  readonly prescription?: PrescriptionInfo
}

export interface PrescriptionUpload {
  readonly filename: string
  readonly bytes: Uint8Array
}

/** A validated upload whose file was written to <app home>/prescriptions/<storedName>, ready to be recorded in the database. */
export interface PreparedPrescription extends PrescriptionInfo {
  readonly storedName: string
}

export class SeriesError extends Error {
  readonly code: 'invalid' | 'not-found' | 'no-remaining' | 'misuse'
  constructor(code: SeriesError['code'], message: string) {
    super(message)
    this.name = 'SeriesError'
    this.code = code
  }
}

/** The remaining sessions of a series: never below zero. */
export function remainingSessions(totalSessions: number, countedSessions: number): number {
  return Math.max(0, totalSessions - countedSessions)
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG_MAGIC = [0xff, 0xd8, 0xff]

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  if (bytes.length < magic.length) return false
  return magic.every((value, index) => bytes[index] === value)
}

/** The file type from its bytes, never from the name or the browser's content type. */
export function detectPrescriptionMime(bytes: Uint8Array): PrescriptionMime | undefined {
  if (startsWith(bytes, PDF_MAGIC)) return 'application/pdf'
  if (startsWith(bytes, PNG_MAGIC)) return 'image/png'
  if (startsWith(bytes, JPEG_MAGIC)) return 'image/jpeg'
  return undefined
}

export function prescriptionExtension(mime: PrescriptionMime): 'pdf' | 'jpg' | 'png' {
  return mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : 'jpg'
}

/** A safe display name: no path, no control characters, at most 120 characters. */
export function cleanPrescriptionFilename(filename: string, mime: PrescriptionMime): string {
  const base = filename.split(/[\\/]/).pop() ?? ''
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120)
  return cleaned === '' ? `verordnung.${prescriptionExtension(mime)}` : cleaned
}
