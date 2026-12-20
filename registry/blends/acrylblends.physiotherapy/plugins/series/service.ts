/**
 * Treatment series: a prescription's sessions (e.g. 6 on one Verordnung), how many are still left, and the private prescription file.
 * The remaining count is derived from the bookings linked to the series, never kept as a counter: a booking counts while requested,
 * confirmed, completed or no_show; a cancelled or expired booking releases its session, so cancelling and rebooking counts once and
 * the remaining count can never go below zero.
 */
import { randomInt, randomUUID } from 'node:crypto'
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Db, DbExecutor } from '@acryldev/blends/db'
import { demoPrescriptionPdf } from './demo-prescription.ts'
import {
  MAX_PRESCRIPTION_BYTES,
  MAX_SERIES_SESSIONS,
  SeriesError,
  cleanPrescriptionFilename,
  detectPrescriptionMime,
  prescriptionExtension,
  remainingSessions,
  type PreparedPrescription,
  type PrescriptionInfo,
  type PrescriptionMime,
  type PrescriptionUpload,
  type TreatmentSeries,
} from './types.ts'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const STORED_NAME = /^[0-9a-f-]{36}\.(pdf|jpg|png)$/
const MIMES: readonly PrescriptionMime[] = ['application/pdf', 'image/jpeg', 'image/png']
const COUNTED_SQL = `('requested','confirmed','completed','no_show')`

interface SeriesRow {
  id: string
  code: string
  patient_name: string
  patient_email: string
  patient_phone: string
  total_sessions: number
  counted: number
  demo: number
  created_at: string
  updated_at: string
  p_id: string | null
  p_filename: string | null
  p_mime: string | null
  p_bytes: number | null
  p_uploaded_at: string | null
}

interface PrescriptionRow {
  id: string
  series_id: string
  filename: string
  mime: string
  bytes: number
  stored_name: string
  uploaded_at: string
}

const toMime = (value: string | null): PrescriptionMime | undefined => MIMES.find((mime) => mime === value)

function toSeries(row: SeriesRow): TreatmentSeries {
  const mime = toMime(row.p_mime)
  const prescription: PrescriptionInfo | undefined =
    row.p_id !== null && row.p_filename !== null && mime !== undefined && row.p_bytes !== null && row.p_uploaded_at !== null
      ? { id: row.p_id, filename: row.p_filename, mime, bytes: row.p_bytes, uploadedAt: row.p_uploaded_at }
      : undefined
  const counted = Math.max(0, row.counted)
  return {
    id: row.id,
    code: row.code,
    patientName: row.patient_name,
    patientEmail: row.patient_email,
    patientPhone: row.patient_phone,
    totalSessions: row.total_sessions,
    countedSessions: counted,
    remainingSessions: remainingSessions(row.total_sessions, counted),
    demo: row.demo !== 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(prescription === undefined ? {} : { prescription }),
  }
}

const SERIES_SELECT = `SELECT ts.*,
  (SELECT COUNT(*) FROM bookings b WHERE b.series_id = ts.id AND b.status IN ${COUNTED_SQL}) AS counted,
  p.id AS p_id, p.filename AS p_filename, p.mime AS p_mime, p.bytes AS p_bytes, p.uploaded_at AS p_uploaded_at
  FROM treatment_series ts LEFT JOIN prescriptions p ON p.series_id = ts.id`

function newCode(): string {
  let code = ''
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return `SER-${code}`
}

export function normalizeSeriesCode(value: string): string {
  const code = value.trim().toUpperCase()
  return /^SER-[A-Z0-9]{6}$/.test(code) ? code : ''
}

export class SeriesService {
  private readonly db: Db
  private readonly home: string

  constructor(db: Db, home: string) {
    this.db = db
    this.home = home
  }

  private dir(): string {
    return join(this.home, 'prescriptions')
  }

  /** Seeds one fictional demo series with a demo prescription PDF when the table is empty. */
  async init(now: Date = new Date()): Promise<void> {
    const existing = await this.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM treatment_series')
    if ((existing?.count ?? 0) > 0) return
    const prepared = await this.storePrescriptionFile({ filename: 'verordnung-demo.pdf', bytes: demoPrescriptionPdf() })
    try {
      const series = await this.createSeries(
        { patientName: 'Clara Berger', patientEmail: 'clara.berger@example.com', patientPhone: '+43 660 555 0199', totalSessions: 6 },
        this.db,
        { demo: true, now },
      )
      await this.insertPrescription(series.id, prepared, this.db)
    } catch (error) {
      await this.discardPrepared(prepared)
      throw error
    }
  }

  /** Checks type and size from the uploaded bytes: PDF, JPEG or PNG, at most 5 MB. */
  validateUpload(upload: PrescriptionUpload): { filename: string; mime: PrescriptionMime; bytes: number; data: Uint8Array } {
    const size = upload.bytes.byteLength
    if (size === 0) throw new SeriesError('invalid', 'Die Datei ist leer.')
    if (size > MAX_PRESCRIPTION_BYTES)
      throw new SeriesError('invalid', `Die Verordnung ist zu groß (höchstens ${String(MAX_PRESCRIPTION_BYTES / (1024 * 1024))} MB).`)
    const mime = detectPrescriptionMime(upload.bytes)
    if (mime === undefined) throw new SeriesError('invalid', 'Nur PDF, JPEG oder PNG werden als Verordnung akzeptiert.')
    return { filename: cleanPrescriptionFilename(upload.filename, mime), mime, bytes: size, data: upload.bytes }
  }

  /** Writes the validated upload to <app home>/prescriptions/<uuid>.<ext> (private, never under /media). */
  async storePrescriptionFile(upload: PrescriptionUpload, now: Date = new Date()): Promise<PreparedPrescription> {
    const valid = this.validateUpload(upload)
    const id = randomUUID()
    const storedName = `${id}.${prescriptionExtension(valid.mime)}`
    await mkdir(this.dir(), { recursive: true, mode: 0o700 })
    await writeFile(join(this.dir(), storedName), valid.data, { mode: 0o600 })
    return { id, storedName, filename: valid.filename, mime: valid.mime, bytes: valid.bytes, uploadedAt: now.toISOString() }
  }

  async discardPrepared(prepared: PreparedPrescription): Promise<void> {
    if (!STORED_NAME.test(prepared.storedName)) return
    await rm(join(this.dir(), prepared.storedName), { force: true })
  }

  async insertPrescription(seriesId: string, prepared: PreparedPrescription, executor: DbExecutor = this.db): Promise<void> {
    await executor.run(
      'INSERT INTO prescriptions (id, series_id, filename, mime, bytes, stored_name, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      prepared.id,
      seriesId,
      prepared.filename,
      prepared.mime,
      prepared.bytes,
      prepared.storedName,
      prepared.uploadedAt,
    )
  }

  async createSeries(
    input: { patientName: string; patientEmail: string; patientPhone: string; totalSessions: number },
    executor: DbExecutor = this.db,
    options: { demo?: boolean; now?: Date } = {},
  ): Promise<TreatmentSeries> {
    const total = input.totalSessions
    if (!Number.isInteger(total) || total < 1 || total > MAX_SERIES_SESSIONS)
      throw new SeriesError('invalid', `Die Zahl der Einheiten muss zwischen 1 und ${String(MAX_SERIES_SESSIONS)} liegen.`)
    const stamp = (options.now ?? new Date()).toISOString()
    const id = randomUUID()
    let code = newCode()
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const clash = await executor.get<{ id: string }>('SELECT id FROM treatment_series WHERE code = ?', code)
      if (clash === undefined) break
      code = newCode()
    }
    await executor.run(
      `INSERT INTO treatment_series (id, code, patient_name, patient_email, patient_phone, total_sessions, demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      code,
      input.patientName,
      input.patientEmail,
      input.patientPhone,
      total,
      options.demo === true ? 1 : 0,
      stamp,
      stamp,
    )
    return {
      id,
      code,
      patientName: input.patientName,
      patientEmail: input.patientEmail,
      patientPhone: input.patientPhone,
      totalSessions: total,
      countedSessions: 0,
      remainingSessions: total,
      demo: options.demo === true,
      createdAt: stamp,
      updatedAt: stamp,
    }
  }

  /** How many sessions of a series are counted and left, read inside the caller's transaction when given. */
  async usage(seriesId: string, executor: DbExecutor = this.db): Promise<{ total: number; counted: number; remaining: number }> {
    const row = await executor.get<{ total_sessions: number; counted: number }>(
      `SELECT ts.total_sessions,
        (SELECT COUNT(*) FROM bookings b WHERE b.series_id = ts.id AND b.status IN ${COUNTED_SQL}) AS counted
       FROM treatment_series ts WHERE ts.id = ?`,
      seriesId,
    )
    if (row === undefined) throw new SeriesError('not-found', 'Diese Serie existiert nicht.')
    const counted = Math.max(0, row.counted)
    return { total: row.total_sessions, counted, remaining: remainingSessions(row.total_sessions, counted) }
  }

  /** Checks a series code for a new booking: it must exist, match the patient's email and have a session left. */
  async resolveForBooking(
    code: string,
    patientEmail: string,
    executor: DbExecutor = this.db,
  ): Promise<{ id: string; code: string; remaining: number }> {
    const clean = normalizeSeriesCode(code)
    if (clean === '') throw new SeriesError('invalid', 'Bitte einen gültigen Serien-Code eingeben (z. B. SER-ABC123).')
    const row = await executor.get<{ id: string; code: string; patient_email: string }>(
      'SELECT id, code, patient_email FROM treatment_series WHERE code = ?',
      clean,
    )
    if (row === undefined) throw new SeriesError('invalid', 'Diesen Serien-Code gibt es nicht.')
    if (row.patient_email.trim().toLowerCase() !== patientEmail.trim().toLowerCase())
      throw new SeriesError('misuse', 'Die E-Mail-Adresse passt nicht zu dieser Serie.')
    const usage = await this.usage(row.id, executor)
    if (usage.remaining <= 0) throw new SeriesError('no-remaining', 'Für diese Serie sind keine Einheiten mehr übrig.')
    return { id: row.id, code: row.code, remaining: usage.remaining }
  }

  async list(): Promise<TreatmentSeries[]> {
    const rows = await this.db.all<SeriesRow>(`${SERIES_SELECT} ORDER BY ts.created_at DESC, ts.id`)
    return rows.map(toSeries)
  }

  async get(id: string): Promise<TreatmentSeries | undefined> {
    const row = await this.db.get<SeriesRow>(`${SERIES_SELECT} WHERE ts.id = ?`, id)
    return row === undefined ? undefined : toSeries(row)
  }

  async byCode(code: string): Promise<TreatmentSeries | undefined> {
    const clean = normalizeSeriesCode(code)
    if (clean === '') return undefined
    const row = await this.db.get<SeriesRow>(`${SERIES_SELECT} WHERE ts.code = ?`, clean)
    return row === undefined ? undefined : toSeries(row)
  }

  /** The prescription file of a series by its prescription id, with its stored path; undefined when unknown or the file is gone. */
  async prescriptionFile(prescriptionId: string): Promise<{ info: PrescriptionInfo; path: string } | undefined> {
    const row = await this.db.get<PrescriptionRow>('SELECT * FROM prescriptions WHERE id = ?', prescriptionId)
    if (row === undefined || !STORED_NAME.test(row.stored_name)) return undefined
    const mime = toMime(row.mime)
    if (mime === undefined) return undefined
    const path = join(this.dir(), row.stored_name)
    try {
      await stat(path)
    } catch {
      return undefined
    }
    return { info: { id: row.id, filename: row.filename, mime, bytes: row.bytes, uploadedAt: row.uploaded_at }, path }
  }

  /** Removes the seeded demo series and its prescription file; real series are untouched. */
  async deleteDemoSeries(): Promise<number> {
    const rows = await this.db.all<{ id: string; stored_name: string | null }>(
      'SELECT ts.id, p.stored_name FROM treatment_series ts LEFT JOIN prescriptions p ON p.series_id = ts.id WHERE ts.demo = 1',
    )
    for (const row of rows) {
      if (row.stored_name !== null && STORED_NAME.test(row.stored_name)) {
        await rm(join(this.dir(), row.stored_name), { force: true })
      }
      await this.db.run('UPDATE bookings SET series_id = NULL WHERE series_id = ?', row.id)
      await this.db.run('DELETE FROM prescriptions WHERE series_id = ?', row.id)
      await this.db.run('DELETE FROM treatment_series WHERE id = ?', row.id)
    }
    return rows.length
  }
}
