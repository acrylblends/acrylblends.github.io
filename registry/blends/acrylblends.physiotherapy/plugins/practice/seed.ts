/** The demo practice "Physiotherapie Muster, Wien": every person, address, price and date is fictional. */
import type { Db } from '@acryldev/blends/db'
import { DEFAULT_BOOKING_SETTINGS, DEFAULT_HERO, DEFAULT_INFO } from './types.ts'

export interface SeedPractitioner {
  readonly id: string
  readonly name: string
  readonly title: string
  readonly roleDe: string
  readonly roleEn: string
  readonly specialtyDe: string
  readonly specialtyEn: string
  readonly bioDe: string
  readonly bioEn: string
  readonly treatmentIds: readonly string[]
  readonly sort: number
}

export const SEED_PRACTITIONERS: readonly SeedPractitioner[] = [
  {
    id: 'muster',
    name: 'Mag. Sabine Muster',
    title: 'Physiotherapeutin',
    roleDe: 'Praxisinhaberin · Allgemeine Physiotherapie',
    roleEn: 'Practice owner · General physiotherapy',
    specialtyDe: 'Manuelle Therapie, Orthopädie, Rehabilitation nach Operationen',
    specialtyEn: 'Manual therapy, orthopaedics, post-operative rehabilitation',
    bioDe:
      'Mag. Sabine Muster hat Physiotherapie in Wien studiert und die Praxis 2015 übernommen. Ihr Schwerpunkt liegt auf manueller Therapie, der Rehabilitation nach Operationen und der Behandlung von Rücken- und Gelenkbeschwerden. Sie nimmt sich für Befund und Aufklärung Zeit.',
    bioEn:
      'Mag. Sabine Muster studied physiotherapy in Vienna and has led the practice since 2015. Her focus is manual therapy, rehabilitation after operations and the treatment of back and joint problems. She takes time for the assessment and for explaining the plan.',
    treatmentIds: [],
    sort: 1,
  },
  {
    id: 'leitner',
    name: 'Tobias Leitner, BSc',
    title: '',
    roleDe: 'Sportphysiotherapie & Orthopädie',
    roleEn: 'Sports physiotherapy & orthopaedics',
    specialtyDe: 'Sportphysiotherapie, Schulter, Knie, Sprunggelenk',
    specialtyEn: 'Sports physiotherapy, shoulder, knee, ankle',
    bioDe:
      'Tobias Leitner, BSc, begleitet Sportler:innen und Menschen nach Verletzungen zurück in den Alltag und in den Sport. Er arbeitet mit aktiven Übungen und einem klaren, in Etappen aufgebauten Trainingsplan.',
    bioEn:
      'Tobias Leitner, BSc, helps athletes and people recovering from injuries return to everyday life and to sport. He works with active exercises and a clear training plan built in stages.',
    treatmentIds: [],
    sort: 2,
  },
  {
    id: 'albrecht',
    name: 'Nina Albrecht, BSc',
    title: '',
    roleDe: 'Neurologische Physiotherapie & Lymphdrainage',
    roleEn: 'Neurological physiotherapy & lymphatic drainage',
    specialtyDe: 'Neurologische Physiotherapie, Manuelle Lymphdrainage, Atemtherapie',
    specialtyEn: 'Neurological physiotherapy, manual lymphatic drainage, respiratory therapy',
    bioDe:
      'Nina Albrecht, BSc, betreut Menschen mit neurologischen Erkrankungen und führt die manuelle Lymphdrainage durch. Sie geht ruhig und Schritt für Schritt vor und stimmt die Übungen auf den Alltag ab.',
    bioEn:
      'Nina Albrecht, BSc, cares for people with neurological conditions and performs manual lymphatic drainage. She works calmly, step by step, and adapts the exercises to everyday life.',
    treatmentIds: ['neuro', 'lymph'],
    sort: 3,
  },
]

export interface SeedTreatment {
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
  readonly homeVisit: boolean
  readonly sort: number
}

export const SEED_TREATMENTS: readonly SeedTreatment[] = [
  {
    id: 'erstbefund',
    slug: 'erstbefund',
    nameDe: 'Erstbefund & Therapieplan',
    nameEn: 'Initial assessment & treatment plan',
    descriptionDe:
      'Ausführliches Erstgespräch, Befund und Besprechung des Therapieplans. Wir hören zu, worum es Ihnen geht, untersuchen Beweglichkeit und Kraft und erklären die nächsten Schritte. Bitte bringen Sie vorhandene Befunde und Ihre Verordnung mit.',
    descriptionEn:
      'A detailed first conversation, assessment and discussion of the treatment plan. We listen to what brings you in, assess mobility and strength and explain the next steps. Please bring any existing reports and your prescription.',
    durationMin: 60,
    priceTextDe: '€ 90',
    priceTextEn: '€ 90',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 1,
  },
  {
    id: 'physio30',
    slug: 'physio30',
    nameDe: 'Einzeltherapie 30 Min.',
    nameEn: 'Individual therapy 30 min',
    descriptionDe:
      'Kurze physiotherapeutische Einheit von 30 Minuten für gezielte Übungen, Mobilisation oder Kontrolle des Therapieverlaufs. Geeignet für Folgeeinheiten auf Verordnung.',
    descriptionEn:
      'A short 30-minute physiotherapy session for targeted exercises, mobilisation or a check on progress. Suitable for follow-up sessions on a prescription.',
    durationMin: 30,
    priceTextDe: '€ 55',
    priceTextEn: '€ 55',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 2,
  },
  {
    id: 'physio45',
    slug: 'physio45',
    nameDe: 'Einzeltherapie 45 Min.',
    nameEn: 'Individual therapy 45 min',
    descriptionDe:
      'Physiotherapeutische Einzeltherapie von 45 Minuten mit aktiven Übungen, manuellen Techniken und Beratung für den Alltag. Die häufigste Einheit auf einer Verordnung.',
    descriptionEn:
      'A 45-minute individual physiotherapy session with active exercises, manual techniques and advice for everyday life. The most common session on a prescription.',
    durationMin: 45,
    priceTextDe: '€ 78',
    priceTextEn: '€ 78',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 3,
  },
  {
    id: 'physio60',
    slug: 'physio60',
    nameDe: 'Einzeltherapie 60 Min.',
    nameEn: 'Individual therapy 60 min',
    descriptionDe:
      'Ausführliche Einzeltherapie von 60 Minuten mit mehr Zeit für Befund, Behandlung und Übungen. Für komplexe Beschwerden oder wenn mehrere Bereiche behandelt werden.',
    descriptionEn:
      'A longer 60-minute individual session with more time for assessment, treatment and exercises. For complex complaints or when several areas need attention.',
    durationMin: 60,
    priceTextDe: '€ 100',
    priceTextEn: '€ 100',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 4,
  },
  {
    id: 'manuell',
    slug: 'manuell',
    nameDe: 'Manuelle Therapie',
    nameEn: 'Manual therapy',
    descriptionDe:
      'Gezielte Handgriffe und Mobilisation für Gelenke und Wirbelsäule, ergänzt durch aktive Übungen. Wir erklären, was wir ertasten und welche Übungen Sie zu Hause weiterführen können.',
    descriptionEn:
      'Targeted manual techniques and mobilisation for joints and the spine, combined with active exercises. We explain what we feel and which exercises you can continue at home.',
    durationMin: 45,
    priceTextDe: '€ 85',
    priceTextEn: '€ 85',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 5,
  },
  {
    id: 'neuro',
    slug: 'neuro',
    nameDe: 'Neurologische Physiotherapie',
    nameEn: 'Neurological physiotherapy',
    descriptionDe:
      'Physiotherapie bei neurologischen Erkrankungen, etwa nach einem Schlaganfall oder bei Parkinson. Wir üben Gleichgewicht, Gang und Alltagsbewegungen in Ihrem Tempo, auf Wunsch auch als Hausbesuch.',
    descriptionEn:
      'Physiotherapy for neurological conditions such as after a stroke or with Parkinson’s. We practise balance, walking and everyday movement at your pace, at home on request.',
    durationMin: 45,
    priceTextDe: '€ 85',
    priceTextEn: '€ 85',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 6,
  },
  {
    id: 'lymph',
    slug: 'lymph',
    nameDe: 'Manuelle Lymphdrainage',
    nameEn: 'Manual lymphatic drainage',
    descriptionDe:
      'Sanfte, rhythmische Handgriffe zur Unterstützung des Lymphabflusses, etwa bei Schwellungen nach Operationen oder Bestrahlungen. Inklusive Beratung zu Kompression und Hautpflege.',
    descriptionEn:
      'Gentle, rhythmic techniques that support lymphatic drainage, for example with swelling after operations or radiotherapy. Includes advice on compression and skin care.',
    durationMin: 60,
    priceTextDe: '€ 95',
    priceTextEn: '€ 95',
    bookableOnline: true,
    emergency: false,
    homeVisit: false,
    sort: 7,
  },
  {
    id: 'hausbesuch',
    slug: 'hausbesuch',
    nameDe: 'Hausbesuch 60 Min.',
    nameEn: 'Home visit 60 min',
    descriptionDe:
      'Physiotherapeutische Behandlung bei Ihnen zu Hause, wenn Sie die Praxis nicht erreichen können. Bitte geben Sie bei der Buchung Ihre Adresse an; wir bringen die nötigen Hilfsmittel mit.',
    descriptionEn:
      'Physiotherapy in your home when you cannot reach the practice. Please give your address when booking; we bring the necessary equipment.',
    durationMin: 60,
    priceTextDe: '€ 125',
    priceTextEn: '€ 125',
    bookableOnline: true,
    emergency: false,
    homeVisit: true,
    sort: 8,
  },
  {
    id: 'akut',
    slug: 'akut',
    nameDe: 'Akutschmerz-Termin',
    nameEn: 'Acute pain appointment',
    descriptionDe:
      'Bei plötzlichen starken Schmerzen oder nach einem Unfall ist ein Anruf am schnellsten. Bitte rufen Sie die Praxis an; außerhalb der Ordinationszeiten nennen wir Ihnen den ärztlichen Bereitschaftsdienst.',
    descriptionEn:
      'For sudden severe pain or after an accident, calling is fastest. Please phone the practice; outside opening hours we point you to the medical emergency service on duty.',
    durationMin: 30,
    priceTextDe: 'Bitte telefonisch anfragen',
    priceTextEn: 'Please ask by phone',
    bookableOnline: false,
    emergency: true,
    homeVisit: false,
    sort: 9,
  },
]

/** Opening windows: ISO weekday to local minutes. */
export const SEED_OPENING: readonly { weekday: number; startMin: number; endMin: number }[] = [
  ...[1, 2, 3, 4].flatMap((weekday) => [
    { weekday, startMin: 8 * 60, endMin: 12 * 60 },
    { weekday, startMin: 13 * 60, endMin: 17 * 60 },
  ]),
  { weekday: 5, startMin: 8 * 60, endMin: 12 * 60 },
]

export const SEED_SCHEDULES: readonly { practitionerId: string; weekday: number; startMin: number; endMin: number }[] = [
  ...[1, 2, 3, 4].map((weekday) => ({ practitionerId: 'muster', weekday, startMin: 8 * 60, endMin: 17 * 60 })),
  { practitionerId: 'muster', weekday: 5, startMin: 8 * 60, endMin: 12 * 60 },
  { practitionerId: 'leitner', weekday: 1, startMin: 8 * 60, endMin: 12 * 60 },
  ...[2, 3, 4].map((weekday) => ({ practitionerId: 'leitner', weekday, startMin: 8 * 60, endMin: 17 * 60 })),
  { practitionerId: 'leitner', weekday: 5, startMin: 8 * 60, endMin: 12 * 60 },
  ...[1, 2, 3, 4].map((weekday) => ({ practitionerId: 'albrecht', weekday, startMin: 8 * 60, endMin: 12 * 60 })),
]

export const SEED_BREAKS: readonly { practitionerId: string; weekday: number; startMin: number; endMin: number; label: string }[] = [
  ...[1, 2, 3, 4].map((weekday) => ({
    practitionerId: 'muster',
    weekday,
    startMin: 12 * 60,
    endMin: 13 * 60,
    label: 'Mittagspause',
  })),
  ...[2, 3, 4].map((weekday) => ({
    practitionerId: 'leitner',
    weekday,
    startMin: 12 * 60,
    endMin: 13 * 60,
    label: 'Mittagspause',
  })),
]

export const SEED_CLOSURES: readonly { dateFrom: string; dateTo: string; label: string }[] = [
  { dateFrom: '2026-12-24', dateTo: '2026-12-26', label: 'Weihnachten' },
  { dateFrom: '2027-01-01', dateTo: '2027-01-01', label: 'Neujahr' },
  { dateFrom: '2027-01-06', dateTo: '2027-01-06', label: 'Heilige Drei Könige' },
  { dateFrom: '2027-03-29', dateTo: '2027-03-29', label: 'Ostermontag' },
  { dateFrom: '2027-05-01', dateTo: '2027-05-01', label: 'Staatsfeiertag' },
  { dateFrom: '2027-05-06', dateTo: '2027-05-06', label: 'Christi Himmelfahrt' },
  { dateFrom: '2027-05-17', dateTo: '2027-05-17', label: 'Pfingstmontag' },
  { dateFrom: '2027-05-27', dateTo: '2027-05-27', label: 'Fronleichnam' },
  { dateFrom: '2027-08-09', dateTo: '2027-08-20', label: 'Betriebsurlaub (Demo)' },
  { dateFrom: '2027-08-15', dateTo: '2027-08-15', label: 'Mariä Himmelfahrt' },
  { dateFrom: '2027-10-26', dateTo: '2027-10-26', label: 'Nationalfeiertag' },
  { dateFrom: '2027-11-01', dateTo: '2027-11-01', label: 'Allerheiligen' },
  { dateFrom: '2027-12-08', dateTo: '2027-12-08', label: 'Mariä Empfängnis' },
  { dateFrom: '2027-12-24', dateTo: '2027-12-26', label: 'Weihnachten' },
  { dateFrom: '2028-01-01', dateTo: '2028-01-01', label: 'Neujahr' },
  { dateFrom: '2028-01-06', dateTo: '2028-01-06', label: 'Heilige Drei Könige' },
  { dateFrom: '2028-04-17', dateTo: '2028-04-17', label: 'Ostermontag' },
  { dateFrom: '2028-05-01', dateTo: '2028-05-01', label: 'Staatsfeiertag' },
  { dateFrom: '2028-05-25', dateTo: '2028-05-25', label: 'Christi Himmelfahrt' },
  { dateFrom: '2028-06-05', dateTo: '2028-06-05', label: 'Pfingstmontag' },
  { dateFrom: '2028-06-15', dateTo: '2028-06-15', label: 'Fronleichnam' },
  { dateFrom: '2028-08-15', dateTo: '2028-08-15', label: 'Mariä Himmelfahrt' },
  { dateFrom: '2028-10-26', dateTo: '2028-10-26', label: 'Nationalfeiertag' },
  { dateFrom: '2028-11-01', dateTo: '2028-11-01', label: 'Allerheiligen' },
  { dateFrom: '2028-12-08', dateTo: '2028-12-08', label: 'Mariä Empfängnis' },
  { dateFrom: '2028-12-25', dateTo: '2028-12-26', label: 'Weihnachten' },
]

/** Seeds the practice tables and settings when the database is empty. Runs inside the practice plugin's start. */
export async function seedPractice(db: Db, now: Date): Promise<void> {
  const stamp = now.toISOString()
  const existing = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM practitioners')
  if ((existing?.count ?? 0) > 0) return

  for (const practitioner of SEED_PRACTITIONERS) {
    await db.run(
      `INSERT INTO practitioners (id, name, title, role_de, role_en, specialty_de, specialty_en, bio_de, bio_en, treatment_ids, sort, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      practitioner.id,
      practitioner.name,
      practitioner.title,
      practitioner.roleDe,
      practitioner.roleEn,
      practitioner.specialtyDe,
      practitioner.specialtyEn,
      practitioner.bioDe,
      practitioner.bioEn,
      JSON.stringify(practitioner.treatmentIds),
      practitioner.sort,
    )
  }
  for (const treatment of SEED_TREATMENTS) {
    await db.run(
      `INSERT INTO treatments (id, slug, name_de, name_en, description_de, description_en, duration_min, price_text_de, price_text_en,
         bookable_online, emergency, home_visit, active, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      treatment.id,
      treatment.slug,
      treatment.nameDe,
      treatment.nameEn,
      treatment.descriptionDe,
      treatment.descriptionEn,
      treatment.durationMin,
      treatment.priceTextDe,
      treatment.priceTextEn,
      treatment.bookableOnline ? 1 : 0,
      treatment.emergency ? 1 : 0,
      treatment.homeVisit ? 1 : 0,
      treatment.sort,
    )
  }
  for (const window of SEED_OPENING) {
    await db.run(
      'INSERT INTO opening_hours (weekday, start_min, end_min) VALUES (?, ?, ?)',
      window.weekday,
      window.startMin,
      window.endMin,
    )
  }
  for (const schedule of SEED_SCHEDULES) {
    await db.run(
      'INSERT INTO practitioner_schedules (practitioner_id, weekday, start_min, end_min) VALUES (?, ?, ?, ?)',
      schedule.practitionerId,
      schedule.weekday,
      schedule.startMin,
      schedule.endMin,
    )
  }
  for (const row of SEED_BREAKS) {
    await db.run(
      'INSERT INTO breaks (practitioner_id, weekday, start_min, end_min, label) VALUES (?, ?, ?, ?, ?)',
      row.practitionerId,
      row.weekday,
      row.startMin,
      row.endMin,
      row.label,
    )
  }
  for (const closure of SEED_CLOSURES) {
    await db.run(
      'INSERT INTO closures (date_from, date_to, label) VALUES (?, ?, ?)',
      closure.dateFrom,
      closure.dateTo,
      closure.label,
    )
  }
  await db.run(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    'practice.info',
    JSON.stringify(DEFAULT_INFO),
    stamp,
  )
  await db.run(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    'booking.settings',
    JSON.stringify(DEFAULT_BOOKING_SETTINGS),
    stamp,
  )
  await db.run(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    'site.hero',
    JSON.stringify(DEFAULT_HERO),
    stamp,
  )
}
