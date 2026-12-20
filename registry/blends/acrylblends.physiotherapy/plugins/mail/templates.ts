/** Patient email subjects, texts and calendar files in German and English. */
import { buildIcs } from './ics.ts'
import { formatTimeText } from './text.ts'

export type MailKind = 'requested' | 'confirmed' | 'moved' | 'cancelled' | 'expired' | 'reminder'

export interface PracticeMailInfo {
  readonly name: string
  readonly street: string
  readonly zip: string
  readonly city: string
  readonly phone: string
  readonly email: string
}

export interface BookingMailInput {
  readonly kind: MailKind
  readonly locale: 'de' | 'en'
  readonly patientName: string
  readonly patientEmail: string
  readonly reference: string
  readonly bookingId: string
  readonly treatmentName: string
  readonly practitionerName: string
  readonly date: string
  readonly dateLabel: string
  readonly startMin: number
  readonly durationMin: number
  readonly calendarSequence: number
  readonly calendarStatus: 'requested' | 'confirmed' | 'cancelled'
  readonly manageUrl: string
  readonly calendarUrl: string
  readonly practice: PracticeMailInfo
  readonly holdHours?: number
  readonly reason?: string
  readonly seriesCode?: string
  readonly seriesRemaining?: number
  readonly seriesTotal?: number
  readonly visitAddress?: string
  readonly now: Date
}

export interface RenderedMail {
  readonly subject: string
  readonly text: string
  readonly ics: string
}

export interface PasswordResetMailInput {
  readonly resetUrl: string
  readonly name: string
  readonly practice: PracticeMailInfo
  readonly minutes: number
}

/** The team account password reset mail (the admin interface is German). */
export function renderPasswordResetMail(input: PasswordResetMailInput): { readonly subject: string; readonly text: string } {
  const greeting = input.name.trim() === '' ? 'Guten Tag,' : `Guten Tag ${input.name.trim()},`
  const text = [
    greeting,
    '',
    `für Ihr Konto in der Praxisverwaltung von ${input.practice.name} wurde ein neues Passwort angefordert.`,
    `Mit diesem Link setzen Sie ein neues Passwort (${String(input.minutes)} Minuten gültig, nur einmal verwendbar):`,
    input.resetUrl,
    '',
    'Wenn Sie diesen Link nicht angefordert haben, können Sie diese E-Mail ignorieren. Ihr Passwort bleibt unverändert.',
    '',
    input.practice.name,
  ].join('\n')
  return { subject: `Passwort zurücksetzen - ${input.practice.name}`, text }
}

export function renderBookingMail(input: BookingMailInput): RenderedMail {
  const de = input.locale === 'de'
  const name = input.patientName
  const practice = input.practice
  const time = formatTimeText(input.startMin)
  const end = formatTimeText(input.startMin + input.durationMin)
  const address = `${practice.street}, ${practice.zip} ${practice.city}`
  const seriesLine =
    input.seriesCode === undefined
      ? []
      : de
        ? [`Serie: ${input.seriesCode} · ${String(input.seriesRemaining ?? 0)} von ${String(input.seriesTotal ?? 0)} Einheiten noch frei zum Buchen`]
        : [`Series: ${input.seriesCode} · ${String(input.seriesRemaining ?? 0)} of ${String(input.seriesTotal ?? 0)} sessions still free to book`]
  const visitLine = input.visitAddress === undefined ? [] : de ? [`Hausbesuch-Adresse: ${input.visitAddress}`] : [`Home visit address: ${input.visitAddress}`]
  const details = de
    ? [
        `Leistung: ${input.treatmentName}`,
        `Therapeut:in: ${input.practitionerName}`,
        `Termin: ${input.dateLabel}, ${time} bis ${end} Uhr`,
        `Referenz: ${input.reference}`,
        ...seriesLine,
        ...visitLine,
      ].join('\n')
    : [
        `Treatment: ${input.treatmentName}`,
        `Therapist: ${input.practitionerName}`,
        `Appointment: ${input.dateLabel}, ${time} to ${end}`,
        `Reference: ${input.reference}`,
        ...seriesLine,
        ...visitLine,
      ].join('\n')

  const links = de
    ? [
        `Termin verwalten oder absagen: ${input.manageUrl}`,
        `Kalenderdatei herunterladen: ${input.calendarUrl}`,
      ].join('\n')
    : [
        `Manage or cancel appointment: ${input.manageUrl}`,
        `Download calendar file: ${input.calendarUrl}`,
      ].join('\n')

  const signature = de
    ? [practice.name, address, `Telefon: ${practice.phone}`, `E-Mail: ${practice.email}`].join('\n')
    : [practice.name, address, `Phone: ${practice.phone}`, `Email: ${practice.email}`].join('\n')

  const greeting = de ? `Guten Tag ${name},` : `Hello ${name},`
  const holdHours = input.holdHours ?? 48

  let subject: string
  let body: string
  switch (input.kind) {
    case 'requested':
      subject = de
        ? `Terminanfrage bei ${practice.name}: ${input.treatmentName} am ${input.dateLabel} um ${time}`
        : `Appointment request at ${practice.name}: ${input.treatmentName} on ${input.dateLabel} at ${time}`
      body = de
        ? [
            greeting,
            '',
            `wir haben Ihre Terminanfrage erhalten. Der Termin ist für ${String(holdHours)} Stunden für Sie reserviert. Sobald das Praxisteam ihn bestätigt, erhalten Sie eine weitere E-Mail. Ohne Bestätigung wird die Reservierung danach automatisch aufgehoben.`,
            '',
            details,
            '',
            links,
            '',
            signature,
          ].join('\n')
        : [
            greeting,
            '',
            `we have received your appointment request. The time is held for you for ${String(holdHours)} hours. You will receive another email as soon as the practice team confirms it. Without confirmation the hold is released automatically after that.`,
            '',
            details,
            '',
            links,
            '',
            signature,
          ].join('\n')
      break
    case 'confirmed':
      subject = de
        ? `Terminbestätigung: ${input.treatmentName} am ${input.dateLabel} um ${time}`
        : `Appointment confirmed: ${input.treatmentName} on ${input.dateLabel} at ${time}`
      body = de
        ? [
            greeting,
            '',
            'Ihr Termin ist bestätigt. Wir freuen uns auf Ihren Besuch.',
            'Bitte bringen Sie Ihre e-card und einen Lichtbildausweis mit.',
            '',
            details,
            '',
            links,
            '',
            signature,
          ].join('\n')
        : [
            greeting,
            '',
            'Your appointment is confirmed. We look forward to seeing you.',
            'Please bring your e-card and photo ID.',
            '',
            details,
            '',
            links,
            '',
            signature,
          ].join('\n')
      break
    case 'moved':
      subject = de
        ? `Ihr Termin wurde verschoben: ${input.treatmentName} am ${input.dateLabel} um ${time}`
        : `Your appointment was moved: ${input.treatmentName} on ${input.dateLabel} at ${time}`
      body = de
        ? [
            greeting,
            '',
            'Ihr Termin wurde auf folgenden Zeitpunkt verschoben:',
            '',
            details,
            '',
            links,
            '',
            signature,
          ].join('\n')
        : [
            greeting,
            '',
            'Your appointment has been moved to:',
            '',
            details,
            '',
            links,
            '',
            signature,
          ].join('\n')
      break
    case 'cancelled':
      subject = de
        ? `Termin abgesagt: ${input.treatmentName} am ${input.dateLabel} um ${time}`
        : `Appointment cancelled: ${input.treatmentName} on ${input.dateLabel} at ${time}`
      body = de
        ? [
            greeting,
            '',
            'Ihr Termin wurde abgesagt.',
            ...(input.reason ? [`Grund: ${input.reason}`] : []),
            '',
            details,
            '',
            `Wenn Sie einen neuen Termin wünschen, buchen Sie online oder rufen Sie uns an: ${practice.phone}`,
            '',
            signature,
          ].join('\n')
        : [
            greeting,
            '',
            'Your appointment has been cancelled.',
            ...(input.reason ? [`Reason: ${input.reason}`] : []),
            '',
            details,
            '',
            `If you would like a new appointment, book online or call us: ${practice.phone}`,
            '',
            signature,
          ].join('\n')
      break
    case 'expired':
      subject = de
        ? `Terminanfrage abgelaufen: ${input.treatmentName} am ${input.dateLabel} um ${time}`
        : `Appointment request expired: ${input.treatmentName} on ${input.dateLabel} at ${time}`
      body = de
        ? [
            greeting,
            '',
            'Ihre Terminanfrage wurde vom Praxisteam nicht bestätigt. Die Reservierung ist daher abgelaufen und der Termin wurde freigegeben.',
            'Sie können jederzeit einen neuen Termin buchen.',
            '',
            details,
            '',
            signature,
          ].join('\n')
        : [
            greeting,
            '',
            'The practice team did not confirm your appointment request. The hold has therefore expired and the time has been released.',
            'You are welcome to book a new appointment at any time.',
            '',
            details,
            '',
            signature,
          ].join('\n')
      break
    case 'reminder':
      subject = de
        ? `Erinnerung an Ihren Termin: ${input.treatmentName} am ${input.dateLabel} um ${time}`
        : `Reminder: your appointment ${input.treatmentName} on ${input.dateLabel} at ${time}`
      body = de
        ? [
            greeting,
            '',
            'wir erinnern Sie an Ihren Termin:',
            '',
            details,
            '',
            'Bitte bringen Sie Ihre e-card und einen Lichtbildausweis mit.',
            'Falls Sie den Termin nicht wahrnehmen können, sagen Sie ihn bitte über den Link ab.',
            '',
            links,
            '',
            signature,
          ].join('\n')
        : [
            greeting,
            '',
            'this is a reminder of your appointment:',
            '',
            details,
            '',
            'Please bring your e-card and photo ID.',
            'If you cannot make it, please cancel using the link.',
            '',
            links,
            '',
            signature,
          ].join('\n')
      break
  }

  const ics = buildIcs({
    uid: `${input.bookingId}@physiotherapy`,
    sequence: input.calendarSequence,
    status: input.calendarStatus,
    summary: `${practice.name}: ${input.treatmentName}`,
    description: `${details}\n\n${links}`,
    location: address,
    date: input.date,
    startMin: input.startMin,
    durationMin: input.durationMin,
    now: input.now,
  })

  return { subject, text: body, ics }
}
