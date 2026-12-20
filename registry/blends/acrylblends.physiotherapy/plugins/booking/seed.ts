/** Demo bookings with fictional patients on the next open days, so the admin and the booking page start with something to show. */
import { randomUUID } from 'node:crypto'
import type { Db } from '@acryldev/blends/db'
import type { PracticeService } from '../practice/index.ts'
import { addDays, isClosed, isPractitionerFree, isoWeekday, type DomainBooking, type DomainRules } from './domain.ts'

interface DemoTemplate {
  readonly treatmentId: string
  readonly practitionerId: string
  readonly startMin: number
  readonly status: 'requested' | 'confirmed'
  readonly patientName: string
  readonly patientPhone: string
  readonly patientEmail: string
  readonly isNewPatient: boolean
  readonly note: string
}

const TEMPLATES: readonly DemoTemplate[] = [
  { treatmentId: 'erstbefund', practitionerId: 'muster', startMin: 9 * 60, status: 'requested', patientName: 'Mia Bauer', patientPhone: '+43 660 555 0101', patientEmail: 'mia.bauer@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'physio45', practitionerId: 'leitner', startMin: 10 * 60, status: 'confirmed', patientName: 'Jonas Weber', patientPhone: '+43 660 555 0102', patientEmail: 'jonas.weber@example.com', isNewPatient: true, note: '' },
  { treatmentId: 'physio60', practitionerId: 'muster', startMin: 14 * 60, status: 'confirmed', patientName: 'Lena Hoffmann', patientPhone: '+43 660 555 0103', patientEmail: 'lena.hoffmann@example.com', isNewPatient: false, note: 'Bitte Termin am Nachmittag.' },
  { treatmentId: 'neuro', practitionerId: 'albrecht', startMin: 9 * 60 + 30, status: 'confirmed', patientName: 'Paul Gruber', patientPhone: '+43 660 555 0104', patientEmail: 'paul.gruber@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'manuell', practitionerId: 'muster', startMin: 8 * 60 + 30, status: 'requested', patientName: 'Sara Leitner', patientPhone: '+43 660 555 0105', patientEmail: 'sara.leitner@example.com', isNewPatient: true, note: 'Bitte ruhigen Ersttermin.' },
  { treatmentId: 'physio30', practitionerId: 'leitner', startMin: 9 * 60 + 30, status: 'confirmed', patientName: 'David Maier', patientPhone: '+43 660 555 0106', patientEmail: 'david.maier@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'lymph', practitionerId: 'albrecht', startMin: 8 * 60, status: 'confirmed', patientName: 'Clara Berger', patientPhone: '+43 660 555 0199', patientEmail: 'clara.berger@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'physio45', practitionerId: 'leitner', startMin: 14 * 60, status: 'confirmed', patientName: 'Markus Huber', patientPhone: '+43 660 555 0108', patientEmail: 'markus.huber@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'erstbefund', practitionerId: 'muster', startMin: 8 * 60, status: 'confirmed', patientName: 'Eva Schmid', patientPhone: '+43 660 555 0109', patientEmail: 'eva.schmid@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'physio45', practitionerId: 'muster', startMin: 9 * 60, status: 'confirmed', patientName: 'Clara Steiner', patientPhone: '+43 660 555 0110', patientEmail: 'clara.steiner@example.com', isNewPatient: true, note: '' },
  { treatmentId: 'physio30', practitionerId: 'leitner', startMin: 10 * 60, status: 'confirmed', patientName: 'Felix Wagner', patientPhone: '+43 660 555 0111', patientEmail: 'felix.wagner@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'physio60', practitionerId: 'muster', startMin: 13 * 60 + 30, status: 'confirmed', patientName: 'Nina Berger', patientPhone: '+43 660 555 0112', patientEmail: 'nina.berger@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'erstbefund', practitionerId: 'muster', startMin: 15 * 60, status: 'confirmed', patientName: 'Tobias Roth', patientPhone: '+43 660 555 0113', patientEmail: 'tobias.roth@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'physio45', practitionerId: 'muster', startMin: 8 * 60 + 30, status: 'confirmed', patientName: 'Lea König', patientPhone: '+43 660 555 0114', patientEmail: 'lea.koenig@example.com', isNewPatient: true, note: '' },
  { treatmentId: 'physio30', practitionerId: 'leitner', startMin: 9 * 60 + 15, status: 'requested', patientName: 'Simon Wolf', patientPhone: '+43 660 555 0115', patientEmail: 'simon.wolf@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'manuell', practitionerId: 'muster', startMin: 10 * 60, status: 'confirmed', patientName: 'Julia Pichler', patientPhone: '+43 660 555 0116', patientEmail: 'julia.pichler@example.com', isNewPatient: false, note: '' },
  { treatmentId: 'neuro', practitionerId: 'albrecht', startMin: 8 * 60 + 30, status: 'confirmed', patientName: 'Laura Kern', patientPhone: '+43 660 555 0117', patientEmail: 'laura.kern@example.com', isNewPatient: true, note: '' },
  { treatmentId: 'lymph', practitionerId: 'albrecht', startMin: 9 * 60 + 30, status: 'confirmed', patientName: 'Elena Gruber', patientPhone: '+43 660 555 0118', patientEmail: 'elena.gruber@example.com', isNewPatient: false, note: '' },
]

export async function seedDemoBookings(db: Db, practice: PracticeService, now: Date = new Date()): Promise<void> {
  const existing = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM bookings')
  if ((existing?.count ?? 0) > 0) return

  const [snapshot, settings, treatments] = await Promise.all([practice.rules(), practice.bookingSettings(), practice.treatments()])
  const durationOf = new Map(treatments.map((treatment) => [treatment.id, treatment.durationMin]))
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
    bookings: [],
    leadTimeMinutes: settings.leadTimeMinutes,
    maxDaysAhead: settings.maxDaysAhead,
    slotStepMinutes: settings.slotStepMinutes,
  }

  const today = practice.today(now)
  const openDates: string[] = []
  for (let offset = 1; offset <= 16 && openDates.length < 8; offset += 1) {
    const date = addDays(today, offset)
    if (isClosed(rules, date)) continue
    if (!rules.openingHours.some((window) => window.weekday === isoWeekday(date))) continue
    openDates.push(date)
  }

  const nowIso = now.toISOString()
  const holdExpiresAt = new Date(now.getTime() + settings.holdHours * 3_600_000).toISOString()
  const bookings: DomainBooking[] = []
  let seeded = 0

  for (let index = 0; index < TEMPLATES.length; index += 1) {
    const template = TEMPLATES[index]!
    const date = openDates[Math.floor(index / 3)]
    if (date === undefined) break
    const durationMin = durationOf.get(template.treatmentId) ?? 30
    const currentRules: DomainRules = { ...rules, bookings }
    if (!isPractitionerFree(currentRules, template.practitionerId, date, template.startMin, durationMin, nowIso)) continue
    const id = randomUUID()
    const reference = `PT-D${String(seeded + 1).padStart(4, '0')}`
    const manageToken = randomUUID().replaceAll('-', '')
    const status = template.status
    await db.run(
      `INSERT INTO bookings (id, reference, treatment_id, practitioner_id, date, start_min, duration_min, patient_name, patient_phone,
         patient_email, is_new_patient, note, gdpr_consent_at, status, manage_token, locale, source, hold_expires_at, calendar_sequence,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'de', 'online', ?, 0, ?, ?)`,
      id,
      reference,
      template.treatmentId,
      template.practitionerId,
      date,
      template.startMin,
      durationMin,
      template.patientName,
      template.patientPhone,
      template.patientEmail,
      template.isNewPatient ? 1 : 0,
      template.note,
      nowIso,
      status,
      manageToken,
      status === 'requested' ? holdExpiresAt : null,
      nowIso,
      nowIso,
    )
    await db.run(
      'INSERT INTO booking_events (booking_id, kind, at, actor, detail) VALUES (?, ?, ?, ?, ?)',
      id,
      status,
      nowIso,
      'seed',
      'Demo-Termin',
    )
    bookings.push({
      id,
      practitionerId: template.practitionerId,
      date,
      startMin: template.startMin,
      durationMin,
      status,
      holdExpiresAt: status === 'requested' ? holdExpiresAt : null,
    })
    // The demo series (seeded by the series plugin) is drawn from by the first matching demo booking, so its remaining count starts at 5 of 6.
    if (template.patientEmail === 'clara.berger@example.com') {
      const demoSeries = await db.get<{ id: string }>('SELECT id FROM treatment_series WHERE demo = 1 AND patient_email = ? LIMIT 1', template.patientEmail)
      if (demoSeries !== undefined) await db.run('UPDATE bookings SET series_id = ? WHERE id = ?', demoSeries.id, id)
    }
    seeded += 1
  }
}
