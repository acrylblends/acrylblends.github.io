/** The demo practice "Zahnarztpraxis Dr. Muster, Wien": every person, address, price and date is fictional. */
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
    name: 'Dr. Maria Muster',
    title: 'Zahnärztin',
    roleDe: 'Praxisinhaberin · Allgemeine Zahnmedizin',
    roleEn: 'Practice owner · General dentistry',
    specialtyDe: 'Allgemeine Zahnmedizin, Kinderzahnheilkunde',
    specialtyEn: 'General dentistry, children’s dentistry',
    bioDe:
      'Dr. Maria Muster hat in Wien und Graz Zahnmedizin studiert und die Praxis 2014 übernommen. Ihr Schwerpunkt liegt auf schonender Zahnerhaltung, Kinderzahnheilkunde und der Behandlung von Angstpatient:innen. Sie nimmt sich für jedes Aufklärungsgespräch Zeit.',
    bioEn:
      'Dr. Maria Muster studied dentistry in Vienna and Graz and has led the practice since 2014. Her focus is gentle tooth preservation, children’s dentistry and caring for anxious patients. She takes time for every consultation.',
    treatmentIds: [],
    sort: 1,
  },
  {
    id: 'berger',
    name: 'Dr. Lukas Berger',
    title: 'Zahnarzt',
    roleDe: 'Zahnarzt · Wurzelbehandlung und Implantologie',
    roleEn: 'Dentist · Root canal treatment and implantology',
    specialtyDe: 'Endodontie, Implantatplanung, Ästhetische Zahnmedizin',
    specialtyEn: 'Endodontics, implant planning, aesthetic dentistry',
    bioDe:
      'Dr. Lukas Berger ist auf Wurzelbehandlungen unter dem Mikroskop und auf die Planung von Implantaten spezialisiert. Vor jeder Behandlung erklärt er die Alternativen und bespricht den Ablauf in verständlichen Worten.',
    bioEn:
      'Dr. Lukas Berger specialises in root canal treatment under the microscope and in implant planning. Before every treatment he explains the alternatives and walks through the steps in plain words.',
    treatmentIds: [],
    sort: 2,
  },
  {
    id: 'huber',
    name: 'Andrea Huber, BSc',
    title: '',
    roleDe: 'Prophylaxe und Dentalhygiene',
    roleEn: 'Prophylaxis and dental hygiene',
    specialtyDe: 'Professionelle Zahnreinigung, Mundhygiene-Beratung',
    specialtyEn: 'Professional teeth cleaning, oral hygiene advice',
    bioDe:
      'Andrea Huber, BSc, betreut die professionelle Zahnreinigung und zeigt in Ruhe, wie Sie Ihre Zähne zu Hause gut pflegen. Sie arbeitet eng mit dem zahnärztlichen Team zusammen.',
    bioEn:
      'Andrea Huber, BSc, looks after professional teeth cleaning and shows you calmly how to care for your teeth at home. She works closely with the dental team.',
    treatmentIds: ['prophylaxe'],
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
  readonly sort: number
}

export const SEED_TREATMENTS: readonly SeedTreatment[] = [
  {
    id: 'kontrolle',
    slug: 'kontrolle',
    nameDe: 'Zahnkontrolle',
    nameEn: 'Dental check-up',
    descriptionDe:
      'Regelmäßige Kontrolle von Zähnen, Zahnfleisch und Mundschleimhaut. Wir besprechen den Befund und planen gemeinsam die nächsten Schritte. Für Kassenpatient:innen wird die Kontrolle mit der Krankenkasse abgerechnet.',
    descriptionEn:
      'A regular check of teeth, gums and oral mucosa. We discuss the findings and plan the next steps together. For public insurance patients the check-up is billed to the health insurance fund.',
    durationMin: 20,
    priceTextDe: 'Kassenleistung für alle Kassen',
    priceTextEn: 'Covered by all public insurers',
    bookableOnline: true,
    emergency: false,
    sort: 1,
  },
  {
    id: 'prophylaxe',
    slug: 'prophylaxe',
    nameDe: 'Professionelle Zahnreinigung',
    nameEn: 'Professional dental cleaning',
    descriptionDe:
      'Gründliche Reinigung der Zähne und Zahnzwischenräume, Entfernung von Belägen und Verfärbungen, Politur und individuelle Mundhygiene-Beratung. Dauer ca. 45 Minuten.',
    descriptionEn:
      'Thorough cleaning of teeth and gaps, removal of deposits and stains, polish and individual oral hygiene advice. About 45 minutes.',
    durationMin: 45,
    priceTextDe: '€ 90',
    priceTextEn: '€ 90',
    bookableOnline: true,
    emergency: false,
    sort: 2,
  },
  {
    id: 'fuellung',
    slug: 'fuellung',
    nameDe: 'Füllung',
    nameEn: 'Filling',
    descriptionDe:
      'Schonende Versorgung kariöser Stellen mit modernem Füllungsmaterial. Für Kassenpatient:innen wird die Füllung mit der Krankenkasse abgerechnet; Zusatzleistungen besprechen wir vorab.',
    descriptionEn:
      'Gentle treatment of decay with modern filling material. For public insurance patients the filling is billed to the health insurance fund; additional options are discussed beforehand.',
    durationMin: 30,
    priceTextDe: 'Kassenleistung, Zusatzleistungen auf Anfrage',
    priceTextEn: 'Covered by public insurers, options on request',
    bookableOnline: true,
    emergency: false,
    sort: 3,
  },
  {
    id: 'wurzelbehandlung',
    slug: 'wurzelbehandlung',
    nameDe: 'Wurzelbehandlung',
    nameEn: 'Root canal treatment',
    descriptionDe:
      'Behandlung entzündeter oder abgestorbener Zahnwurzeln, wo möglich unter dem Operationsmikroskop. Wir erklären vorab Ablauf, Alternativen und die Erfolgsaussichten.',
    descriptionEn:
      'Treatment of inflamed or dead tooth roots, under the surgical microscope wherever possible. We explain the procedure, alternatives and chances of success beforehand.',
    durationMin: 60,
    priceTextDe: 'Kosten auf Anfrage',
    priceTextEn: 'Cost on request',
    bookableOnline: true,
    emergency: false,
    sort: 4,
  },
  {
    id: 'implantat',
    slug: 'implantate',
    nameDe: 'Implantate',
    nameEn: 'Dental implants',
    descriptionDe:
      'Beratung, Planung und Kontrolle rund um Zahnimplantate. Nach einem dreidimensionalen Röntgenbild besprechen wir, ob ein Implantat in Ihrer Situation geeignet ist und welche Alternativen es gibt.',
    descriptionEn:
      'Consultation, planning and follow-up around dental implants. Based on a three-dimensional X-ray we discuss whether an implant suits your situation and which alternatives exist.',
    durationMin: 60,
    priceTextDe: 'Kosten auf Anfrage',
    priceTextEn: 'Cost on request',
    bookableOnline: true,
    emergency: false,
    sort: 5,
  },
  {
    id: 'aesthetik',
    slug: 'aesthetik',
    nameDe: 'Ästhetische Zahnmedizin',
    nameEn: 'Aesthetic dentistry',
    descriptionDe:
      'Beratung zu Zahnaufhellung, Zahnform und kleinen Korrekturen. Wir zeigen Ihnen die Möglichkeiten, den Ablauf und die Kosten und empfehlen nur Maßnahmen, die fachlich sinnvoll sind.',
    descriptionEn:
      'Consultation on whitening, tooth shape and small corrections. We show you the options, the process and the costs, and recommend only what is sound dental practice.',
    durationMin: 30,
    priceTextDe: 'Beratung € 50, wird bei Behandlung angerechnet',
    priceTextEn: 'Consultation € 50, credited against treatment',
    bookableOnline: true,
    emergency: false,
    sort: 6,
  },
  {
    id: 'kinder',
    slug: 'kinderzahnheilkunde',
    nameDe: 'Kinderzahnheilkunde',
    nameEn: 'Children’s dentistry',
    descriptionDe:
      'Gewohnheitsvoller erster Besuch, Kontrolle, Fluoridierung und Beratung für Eltern. Wir gehen auf das Tempo des Kindes ein und erklären die Schritte spielerisch.',
    descriptionEn:
      'A relaxed first visit, check-ups, fluoride application and advice for parents. We follow the child’s pace and explain each step gently.',
    durationMin: 30,
    priceTextDe: 'Kassenleistung für alle Kassen',
    priceTextEn: 'Covered by all public insurers',
    bookableOnline: true,
    emergency: false,
    sort: 7,
  },
  {
    id: 'angst',
    slug: 'angstpatienten',
    nameDe: 'Erstgespräch für Angstpatient:innen',
    nameEn: 'First consultation for anxious patients',
    descriptionDe:
      'Ein ruhiger Termin für ein Gespräch ohne Behandlung: Sie erzählen, was Sie belastet, wir zeigen die Praxis und besprechen, wie wir die Behandlung gestalten können. Nichts passiert gegen Ihren Willen.',
    descriptionEn:
      'A calm appointment for a conversation without treatment: you tell us what worries you, we show you the practice and discuss how treatment can be shaped. Nothing happens against your will.',
    durationMin: 45,
    priceTextDe: '€ 60',
    priceTextEn: '€ 60',
    bookableOnline: true,
    emergency: false,
    sort: 8,
  },
  {
    id: 'notfall',
    slug: 'notfall',
    nameDe: 'Zahnnotfall',
    nameEn: 'Dental emergency',
    descriptionDe:
      'Bei akuten Schmerzen, Schwellungen oder Verletzungen ist eine telefonische Kontaktaufnahme am schnellsten. Bitte rufen Sie die Praxis an; außerhalb der Ordinationszeiten erreichen Sie den Wiener Zahnärztlichen Notdienst.',
    descriptionEn:
      'For acute pain, swelling or injuries, calling is fastest. Please phone the practice; outside opening hours you can reach the Viennese dental emergency service.',
    durationMin: 15,
    priceTextDe: 'Bitte telefonisch anfragen',
    priceTextEn: 'Please ask by phone',
    bookableOnline: false,
    emergency: true,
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
  { practitionerId: 'berger', weekday: 1, startMin: 8 * 60, endMin: 12 * 60 },
  ...[2, 3, 4].map((weekday) => ({ practitionerId: 'berger', weekday, startMin: 8 * 60, endMin: 17 * 60 })),
  { practitionerId: 'berger', weekday: 5, startMin: 8 * 60, endMin: 12 * 60 },
  ...[1, 2, 3, 4].map((weekday) => ({ practitionerId: 'huber', weekday, startMin: 8 * 60, endMin: 12 * 60 })),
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
    practitionerId: 'berger',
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
      `INSERT INTO treatments (id, slug, name_de, name_en, description_de, description_en, duration_min, price_text_de, price_text_en, bookable_online, emergency, active, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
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
