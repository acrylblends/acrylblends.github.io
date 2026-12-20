/**
 * Online booking for patients: treatment, practitioner or "any", a free slot, the details form with the GDPR consent checkbox, the confirmation
 * page, and the manage link from the email (cancel and reschedule). German at /termin, English at /en/booking.
 */
import type { Context } from '@deepseek-ai/cordis'
import { Acryl, type Context as RouteContext } from '@acryldev/blends'
import { bodyLimit } from '@acryldev/blends/body-limit'
import { csrf } from '@acryldev/blends/csrf'
import { trimTrailingSlash } from '@acryldev/blends/trailing-slash'
import { BookingError, type AvailabilityResult, type Booking } from '../booking/index.ts'
import type { Locale, Treatment } from '../practice/index.ts'
import { MAX_PRESCRIPTION_BYTES, type PrescriptionUpload } from '../series/index.ts'

const MAX_BOOKING_BODY_BYTES = MAX_PRESCRIPTION_BYTES + 128 * 1024

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const e = (value: string): string => value.replace(/[&<>"']/g, (char) => ESC[char] ?? char)
const fill = (text: string, values: Record<string, string | number>): string => {
  let result = text
  for (const [key, value] of Object.entries(values)) result = result.replaceAll(`{${key}}`, String(value))
  return result
}
const PHONE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" width="18" height="18"><path d="M5 4h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 22 2 14 2 5c0-1 1-1 2-1z"/></svg>'

type Route = RouteContext

interface LocaleConfig {
  readonly locale: Locale
  readonly base: string
  readonly details: string
  readonly book: string
  readonly confirm: string
  readonly manage: string
  readonly cancel: string
  readonly reschedule: string
  readonly calendar: string
}

const LOCALES: readonly LocaleConfig[] = [
  { locale: 'de', base: '/termin', details: 'daten', book: 'buchen', confirm: 'bestaetigt', manage: 'verwalten', cancel: 'stornieren', reschedule: 'verschieben', calendar: 'kalender' },
  { locale: 'en', base: '/en/booking', details: 'details', book: 'book', confirm: 'confirmed', manage: 'manage', cancel: 'cancel', reschedule: 'reschedule', calendar: 'calendar' },
]

const UI: Record<Locale, Record<string, string>> = {
  de: {
    stepTreatment: 'Leistung',
    stepTime: 'Termin',
    stepDetails: 'Angaben',
    stepOf: 'Schritt {n} von 3',
    chooseTreatment: 'Leistung wählen',
    showTimes: 'Termine anzeigen',
    notBookable: 'Für diese Leistung ist derzeit keine Online-Buchung möglich. Bitte rufen Sie uns an.',
    noPractitioners: 'Für diese Leistung ist online derzeit keine Therapeut:in verfügbar.',
    patientTypeError: 'Bitte wählen Sie, ob Sie neu bei uns sind.',
    chooseSlot: 'Bitte wählen Sie eine Uhrzeit.',
    dateInvalid: 'Bitte wählen Sie ein gültiges Datum.',
    minutes: '{n} Min.',
    durationLabel: 'Dauer',
    priceLabel: 'Kosten',
    emergencyCall: 'Praxis anrufen',
    cancelledTitle: 'Termin abgesagt',
    expiredTitle: 'Anfrage abgelaufen',
    completedTitle: 'Termin abgeschlossen',
    noShowTitle: 'Termin nicht wahrgenommen',
    statusLabel: 'Status',
    rescheduleHeading: 'Neuen Zeitpunkt wählen',
    cancelHeading: 'Termin absagen',
    slotTakenShort: 'Dieser Termin ist inzwischen vergeben. Bitte wählen Sie eine andere Uhrzeit.',
    timeLabel: 'Uhrzeit',
    treatmentLabel: 'Leistung',
    visitTitle: 'Hausbesuch-Adresse',
    visitStreet: 'Straße und Hausnummer',
    visitZip: 'PLZ',
    visitCity: 'Ort',
    seriesTitle: 'Verordnung & Serie (optional)',
    prescriptionLabel: 'Verordnung hochladen (PDF, JPEG oder PNG, höchstens 5 MB)',
    prescriptionHint: 'Die Verordnung wird vertraulich gespeichert und nur vom Praxisteam angesehen.',
    seriesSessionsLabel: 'Einheiten auf der Verordnung',
    seriesSessionsHint: 'Nur wenn Sie eine Verordnung hochladen (z. B. 6).',
    seriesCodeLabel: 'Vorhandener Serien-Code (optional)',
    seriesCodeHint: 'Für weitere Einheiten einer bestehenden Verordnung, z. B. SER-ABC123.',
    seriesLabel: 'Serie',
    seriesCodeShort: 'Serien-Code',
    seriesRemaining: '{remaining} von {total} Einheiten noch frei zum Buchen',
    homeVisitLabel: 'Hausbesuch',
    tooLarge: 'Die Verordnung ist zu groß (höchstens 5 MB).',
  },
  en: {
    stepTreatment: 'Treatment',
    stepTime: 'Time',
    stepDetails: 'Details',
    stepOf: 'Step {n} of 3',
    chooseTreatment: 'Choose a treatment',
    showTimes: 'Show times',
    notBookable: 'This treatment cannot be booked online at the moment. Please call us.',
    noPractitioners: 'No practitioner is currently available online for this treatment.',
    patientTypeError: 'Please choose whether you are new to the practice.',
    chooseSlot: 'Please choose a time.',
    dateInvalid: 'Please choose a valid date.',
    minutes: '{n} min',
    durationLabel: 'Duration',
    priceLabel: 'Cost',
    emergencyCall: 'Call the practice',
    cancelledTitle: 'Appointment cancelled',
    expiredTitle: 'Request expired',
    completedTitle: 'Appointment completed',
    noShowTitle: 'Appointment not attended',
    statusLabel: 'Status',
    rescheduleHeading: 'Choose a new time',
    cancelHeading: 'Cancel appointment',
    slotTakenShort: 'That time has just been taken. Please choose another time.',
    timeLabel: 'Time',
    treatmentLabel: 'Treatment',
    visitTitle: 'Home visit address',
    visitStreet: 'Street and number',
    visitZip: 'Postcode',
    visitCity: 'City',
    seriesTitle: 'Prescription & series (optional)',
    prescriptionLabel: 'Upload prescription (PDF, JPEG or PNG, at most 5 MB)',
    prescriptionHint: 'The prescription is stored confidentially and seen only by the practice team.',
    seriesSessionsLabel: 'Sessions on the prescription',
    seriesSessionsHint: 'Only when you upload a prescription (e.g. 6).',
    seriesCodeLabel: 'Existing series code (optional)',
    seriesCodeHint: 'For further sessions of an existing prescription, e.g. SER-ABC123.',
    seriesLabel: 'Series',
    seriesCodeShort: 'Series code',
    seriesRemaining: '{remaining} of {total} sessions still free to book',
    homeVisitLabel: 'Home visit',
    tooLarge: 'The prescription is too large (at most 5 MB).',
  },
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** The prefix the app is mounted under when the frame or a WebBoxes box serves it (`/app`); empty on its own server. */
function prefixOf(request: Request): string {
  const pathname = new URL(request.url).pathname
  return pathname === '/app' || pathname.startsWith('/app/') ? '/app' : ''
}

function formField(form: Record<string, unknown>, name: string): string {
  const value = form[name]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    const last = value.at(-1)
    return typeof last === 'string' ? last : ''
  }
  return ''
}

function treatmentName(treatment: Treatment, locale: Locale): string {
  return locale === 'de' ? treatment.nameDe : treatment.nameEn
}

function treatmentPrice(treatment: Treatment, locale: Locale): string {
  return locale === 'de' ? treatment.priceTextDe : treatment.priceTextEn
}

function tref(locale: Locale): LocaleConfig {
  return LOCALES.find((item) => item.locale === locale)!
}

/** The absolute path of a booking step page in a locale. */
function bookingPath(locale: Locale, ...parts: string[]): string {
  const base = tref(locale).base
  return parts.length === 0 ? base : `${base}/${parts.join('/')}`
}

export const name = 'book-online'
export const inject = ['router', 'booking', 'practice', 'series', 'site', 'legal']

export function apply(ctx: Context): void {
  const site = ctx.site
  const booking = ctx.booking
  const practice = ctx.practice
  const series = ctx.series
  const publicOrigin = process.env.PUBLIC_ORIGIN

  const pageTexts = async (locale: Locale, request: Request) => {
    const [texts, info, opening, settings] = await Promise.all([site.texts(locale), practice.info(), practice.openingHours(), practice.bookingSettings()])
    return { texts, info, opening, settings, consent: site.consentOf(request), origin: site.originOf(request), path: new URL(request.url).pathname }
  }

  const renderPage = async (
    c: Route,
    locale: Locale,
    title: string,
    body: string,
    actions: { status?: 200 | 400 | 404 | 409 | 500 } = {},
  ): Promise<Response> => {
    const data = await pageTexts(locale, c.req.raw)
    const other = locale === 'de' ? 'en' : 'de'
    const html = site.page({
      request: c.req.raw,
      locale,
      texts: data.texts,
      info: data.info,
      opening: data.opening,
      active: 'booking',
      altPath: site.href(other, 'booking'),
      title,
      description: data.texts['booking.intro'] ?? '',
      body,
    })
    return c.html(html, actions.status ?? 200)
  }

  const stepper = (locale: Locale, texts: Record<string, string>, current: 1 | 2 | 3): string => {
    const ui = UI[locale]
    const steps: Array<[number, string]> = [
      [1, texts['booking.step1'] ?? ui.stepTreatment ?? ''],
      [2, texts['booking.step2'] ?? ui.stepTime ?? ''],
      [3, texts['booking.step3'] ?? ui.stepDetails ?? ''],
    ]
    return `<ol class="dc-stepper" aria-label="${e(fill(ui.stepOf ?? 'Schritt {n} von 3', { n: current }))}">${steps
      .map(([number, label]) => `<li${number === current ? ' aria-current="step"' : ''}>${number}. ${e(label)}</li>`)
      .join('')}</ol>`
  }

  const errorBox = (messages: readonly string[]): string =>
    messages.length === 0 ? '' : `<div class="dc-error-box" role="alert"><ul>${messages.map((message) => `<li>${e(message)}</li>`).join('')}</ul></div>`

  const durationLabel = (locale: Locale, minutes: number): string => fill(UI[locale].minutes ?? '{n} Min.', { n: minutes })

  const practitionerName = async (id: string, locale: Locale, texts: Record<string, string>): Promise<string> => {
    if (id === 'any') return texts['booking.step2.any'] ?? 'Any'
    const practitioner = await practice.practitioner(id)
    return practitioner?.name ?? id
  }

  const treatmentSlug = async (treatmentId: string): Promise<string | undefined> => (await practice.treatment(treatmentId))?.slug

  // ---------- step 1 and step 2 ----------

  const renderStepOneOrTwo = async (
    c: Route,
    config: LocaleConfig,
    options: { errors?: string[]; status?: 200 | 400 | 409 } = {},
  ): Promise<Response> => {
    const locale = config.locale
    const ui = UI[locale]
    const data = await pageTexts(locale, c.req.raw)
    const texts = data.texts
    const slug = text(c.req.query('treatment'))
    const active = await practice.treatments({ activeOnly: true })
    const chosen = slug === '' ? undefined : active.find((treatment) => treatment.slug === slug)

    if (chosen === undefined || !chosen.bookableOnline) {
      const choices = active
        .filter((treatment) => treatment.bookableOnline)
        .map(
          (treatment) =>
            `<a class="dc-choice" href="${bookingPath(locale)}?treatment=${encodeURIComponent(treatment.slug)}"><strong>${e(treatmentName(treatment, locale))}</strong><span>${e(durationLabel(locale, treatment.durationMin))} · ${e(treatmentPrice(treatment, locale))}</span></a>`,
        )
        .join('')
      const emergency = active.find((treatment) => treatment.emergency)
      const body = `
<section class="dc-page-head"><div class="dc-wrap"><h1>${e(texts['booking.title'] ?? '')}</h1><p class="dc-lead">${e(texts['booking.intro'] ?? '')}</p></div></section>
<section class="dc-section" style="padding-top:0"><div class="dc-wrap" style="max-width:900px">
  ${stepper(locale, texts, 1)}
  ${errorBox([...(options.errors ?? []), ...(slug !== '' ? [ui.notBookable ?? ''] : [])].filter((message) => message !== ''))}
  <h2>${e(texts['booking.step1.title'] ?? '')}</h2>
  <p class="dc-card-muted">${e(texts['booking.step1.hint'] ?? '')}</p>
  <div class="dc-choice-grid" style="margin-top:1.1rem">${choices}</div>
  ${emergency === undefined ? '' : `<div class="dc-emergency" style="margin-top:2rem"><h3>${e(texts['booking.emergencyTitle'] ?? '')}</h3><p>${e(texts['booking.emergencyText'] ?? '')}</p><a class="dc-phone" href="tel:${e(data.info.phone.replace(/[^+0-9]/g, ''))}">${PHONE_ICON}<span>${e(data.info.phone)}</span></a></div>`}
</div></section>`
      return renderPage(c, locale, texts['booking.title'] ?? 'Termin', body, options.status === undefined ? {} : { status: options.status })
    }

    // Step 2: practitioner, date and free slots.
    const availAny = await booking.availability({ treatmentId: chosen.id, practitionerId: 'any', date: practice.today() })
    const eligible = availAny.practitioners
    let practitionerId = text(c.req.query('practitioner'))
    if (practitionerId === '' || (practitionerId !== 'any' && !eligible.some((item) => item.id === practitionerId))) practitionerId = 'any'

    let date = text(c.req.query('date'))
    if (!practice.isValidDate(date)) date = ''
    if (date === '') {
      // The first open day in the coming two weeks for this treatment and practitioner.
      const today = practice.today()
      for (let offset = 0; offset < 21; offset += 1) {
        const candidate = practice.addDays(today, offset)
        const probe = await booking.availability({ treatmentId: chosen.id, practitionerId, date: candidate })
        if (probe.result.kind === 'ok' && probe.result.slots.length > 0) {
          date = candidate
          break
        }
      }
      if (date === '') date = today
    }

    let availability: AvailabilityResult
    try {
      availability = await booking.availability({ treatmentId: chosen.id, practitionerId, date })
    } catch {
      availability = { treatment: chosen, result: { kind: 'ok', slots: [] }, practitioners: eligible }
    }

    const today = practice.today()
    const maxDate = practice.addDays(today, data.settings.maxDaysAhead)
    const practitionerOptions = [
      `<option value="any"${practitionerId === 'any' ? ' selected' : ''}>${e(texts['booking.step2.any'] ?? '')}</option>`,
      ...eligible.map((item) => `<option value="${e(item.id)}"${item.id === practitionerId ? ' selected' : ''}>${e(item.name)}</option>`),
    ].join('')

    let slotsArea = ''
    let closedMessage = ''
    if (availability.result.kind === 'ok') {
      if (availability.result.slots.length === 0) {
        slotsArea = `<p class="dc-notice-warn" role="status">${e(texts['booking.step2.noSlots'] ?? '')}</p>`
      } else {
        const radios = availability.result.slots
          .map((slot) => {
            const label = practice.formatTime(slot.startMin)
            return `<label class="dc-slot"><input type="radio" name="start" value="${label}" required><span>${label}</span></label>`
          })
          .join('')
        slotsArea = `<form method="get" action="${bookingPath(locale, config.details)}" style="margin-top:1.2rem">
          <input type="hidden" name="treatment" value="${e(chosen.slug)}">
          <input type="hidden" name="practitioner" value="${e(practitionerId)}">
          <input type="hidden" name="date" value="${e(date)}">
          <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:.6rem">${e(texts['booking.step2.slots'] ?? '')} · ${e(practice.dateLabel(date, locale))}</legend><div class="dc-slots">${radios}</div></fieldset>
          <div style="margin-top:1.2rem"><button class="dc-btn dc-btn-primary" type="submit">${e(texts['booking.step2.continue'] ?? 'Weiter')}</button></div>
        </form>`
      }
    } else {
      closedMessage =
        availability.result.reason === 'closure' || availability.result.reason === 'invalid'
          ? (texts['booking.step2.closed'] ?? '')
          : (texts['booking.step2.noSlots'] ?? '')
    }

    const body = `
<section class="dc-page-head"><div class="dc-wrap"><h1>${e(texts['booking.title'] ?? '')}</h1><p class="dc-lead">${e(treatmentName(chosen, locale))} · ${e(durationLabel(locale, chosen.durationMin))} · ${e(treatmentPrice(chosen, locale))}</p></div></section>
<section class="dc-section" style="padding-top:0"><div class="dc-wrap" style="max-width:960px">
  ${stepper(locale, texts, 2)}
  ${errorBox(options.errors ?? [])}
  <h2>${e(texts['booking.step2.title'] ?? '')}</h2>
  <form method="get" action="${bookingPath(locale)}" class="dc-grid dc-grid-2" style="margin:1rem 0 1.4rem;align-items:end">
    <input type="hidden" name="treatment" value="${e(chosen.slug)}">
    <div class="dc-field" style="margin:0"><label for="bk-practitioner">${e(texts['booking.step2.practitioner'] ?? '')}</label><select id="bk-practitioner" name="practitioner">${practitionerOptions}</select></div>
    <div class="dc-field" style="margin:0"><label for="bk-date">${e(texts['booking.step2.date'] ?? '')}</label><input id="bk-date" type="date" name="date" value="${e(date)}" min="${e(today)}" max="${e(maxDate)}" required></div>
    <div><button class="dc-btn dc-btn-outline" type="submit">${e(ui.showTimes ?? '')}</button></div>
  </form>
  ${closedMessage === '' ? '' : `<p class="dc-notice-warn" role="status">${e(closedMessage)}</p>`}
  ${eligible.length === 0 ? `<p class="dc-notice-warn">${e(ui.noPractitioners ?? '')}</p>` : ''}
  ${slotsArea}
  <p style="margin-top:1.6rem"><a href="${bookingPath(locale)}?treatment=${encodeURIComponent(chosen.slug)}">← ${e(texts['booking.step2.back'] ?? 'Zurück')}</a></p>
</div></section>`
    return renderPage(c, locale, texts['booking.title'] ?? 'Termin', body, options.status === undefined ? {} : { status: options.status })
  }

  // ---------- step 3 (details) ----------

  interface DetailValues {
    name: string
    phone: string
    email: string
    patientType: string
    note: string
    consent: boolean
    visitStreet: string
    visitZip: string
    visitCity: string
    seriesCode: string
    seriesSessions: string
  }

  const noShowRule = (texts: Record<string, string>): string => {
    const title = (texts['booking.rules.title'] ?? '').trim()
    const body = (texts['booking.rules.text'] ?? '').trim()
    if (title === '' && body === '') return ''
    return `<div class="dc-notice-warn" role="note" style="margin:1rem 0"><strong>${e(title)}</strong>${body === '' ? '' : `<br>${e(body)}`}</div>`
  }

  const seriesDetails = async (record: Booking, locale: Locale, texts: Record<string, string>): Promise<string> => {
    if (record.seriesId === null) return ''
    const item = await series.get(record.seriesId)
    if (item === undefined) return ''
    return `<div><dt>${e(UI[locale].seriesCodeShort ?? '')}</dt><dd><code>${e(item.code)}</code> · ${e(fill(UI[locale].seriesRemaining ?? '', { remaining: item.remainingSessions, total: item.totalSessions }))}</dd></div>`
  }

  const renderDetails = async (
    c: Route,
    config: LocaleConfig,
    params: { treatment: Treatment; practitionerId: string; date: string; startMin: number },
    values: DetailValues,
    errors: readonly string[] = [],
    status: 200 | 400 | 409 = 200,
  ): Promise<Response> => {
    const locale = config.locale
    const data = await pageTexts(locale, c.req.raw)
    const texts = data.texts
    const summary = {
      treatment: treatmentName(params.treatment, locale),
      practitioner: await practitionerName(params.practitionerId, locale, texts),
      date: practice.dateLabel(params.date, locale),
      time: `${practice.formatTime(params.startMin)}-${practice.formatTime(params.startMin + params.treatment.durationMin)}`,
      duration: durationLabel(locale, params.treatment.durationMin),
      price: treatmentPrice(params.treatment, locale),
    }
    const body = `
<section class="dc-page-head"><div class="dc-wrap"><h1>${e(texts['booking.title'] ?? '')}</h1></div></section>
<section class="dc-section" style="padding-top:0"><div class="dc-wrap">
  ${stepper(locale, texts, 3)}
  <div class="dc-booking dc-booking-with-aside">
    <div>
      <h2>${e(texts['booking.step3.title'] ?? '')}</h2>
      ${errorBox(errors)}
      <form method="post" action="${bookingPath(locale, config.book)}" enctype="multipart/form-data" novalidate>
        <input type="hidden" name="treatmentId" value="${e(params.treatment.id)}">
        <input type="hidden" name="practitionerId" value="${e(params.practitionerId)}">
        <input type="hidden" name="date" value="${e(params.date)}">
        <input type="hidden" name="start" value="${e(practice.formatTime(params.startMin))}">
        <input type="hidden" name="locale" value="${e(locale)}">
        <div class="dc-field"><label for="bk-name">${e(texts['booking.step3.name'] ?? '')} *</label><input id="bk-name" name="patientName" type="text" required autocomplete="name" maxlength="100" value="${e(values.name)}"></div>
        <div class="dc-grid dc-grid-2">
          <div class="dc-field"><label for="bk-phone">${e(texts['booking.step3.phone'] ?? '')} *</label><input id="bk-phone" name="patientPhone" type="tel" required autocomplete="tel" maxlength="40" value="${e(values.phone)}"></div>
          <div class="dc-field"><label for="bk-email">${e(texts['booking.step3.email'] ?? '')} *</label><input id="bk-email" name="patientEmail" type="email" required autocomplete="email" maxlength="200" value="${e(values.email)}"></div>
        </div>
        <fieldset style="border:0;padding:0;margin:0 0 1.05rem"><legend style="font-weight:600;font-size:.93rem;margin-bottom:.35rem">${e(texts['booking.step3.patientType'] ?? '')} *</legend><div class="dc-radio-row">
          <label class="dc-radio"><input type="radio" name="patientType" value="new" required${values.patientType === 'new' ? ' checked' : ''}><span>${e(texts['booking.step3.newPatient'] ?? '')}</span></label>
          <label class="dc-radio"><input type="radio" name="patientType" value="returning"${values.patientType === 'returning' ? ' checked' : ''}><span>${e(texts['booking.step3.returning'] ?? '')}</span></label>
        </div></fieldset>
        <div class="dc-field"><label for="bk-note">${e(texts['booking.step3.note'] ?? '')}</label><textarea id="bk-note" name="note" maxlength="500" rows="3" aria-describedby="bk-note-hint">${e(values.note)}</textarea><span class="dc-hint" id="bk-note-hint">${e(texts['booking.step3.noteHint'] ?? '')}</span></div>
        ${params.treatment.homeVisit ? `<fieldset style="border:0;padding:0;margin:0 0 1.05rem"><legend style="font-weight:600;font-size:.93rem;margin-bottom:.35rem">${e(UI[locale].visitTitle ?? '')} *</legend>
          <div class="dc-field"><label for="bk-visit-street">${e(UI[locale].visitStreet ?? '')} *</label><input id="bk-visit-street" name="visitStreet" type="text" required autocomplete="street-address" maxlength="120" value="${e(values.visitStreet)}"></div>
          <div class="dc-grid dc-grid-2">
            <div class="dc-field"><label for="bk-visit-zip">${e(UI[locale].visitZip ?? '')} *</label><input id="bk-visit-zip" name="visitZip" type="text" required autocomplete="postal-code" maxlength="12" value="${e(values.visitZip)}"></div>
            <div class="dc-field"><label for="bk-visit-city">${e(UI[locale].visitCity ?? '')} *</label><input id="bk-visit-city" name="visitCity" type="text" required autocomplete="address-level2" maxlength="80" value="${e(values.visitCity)}"></div>
          </div></fieldset>` : ''}
        <fieldset style="border:0;padding:0;margin:0 0 1.05rem"><legend style="font-weight:600;font-size:.93rem;margin-bottom:.35rem">${e(UI[locale].seriesTitle ?? '')}</legend>
          <div class="dc-field"><label for="bk-prescription">${e(UI[locale].prescriptionLabel ?? '')}</label><input id="bk-prescription" name="prescription" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-describedby="bk-prescription-hint"><span class="dc-hint" id="bk-prescription-hint">${e(UI[locale].prescriptionHint ?? '')}</span></div>
          <div class="dc-field"><label for="bk-series-sessions">${e(UI[locale].seriesSessionsLabel ?? '')}</label><input id="bk-series-sessions" name="seriesSessions" type="number" min="1" max="30" value="${e(values.seriesSessions === '' ? '6' : values.seriesSessions)}"><span class="dc-hint">${e(UI[locale].seriesSessionsHint ?? '')}</span></div>
          <div class="dc-field"><label for="bk-series-code">${e(UI[locale].seriesCodeLabel ?? '')}</label><input id="bk-series-code" name="seriesCode" type="text" maxlength="20" placeholder="SER-ABC123" value="${e(values.seriesCode)}" aria-describedby="bk-series-code-hint"><span class="dc-hint" id="bk-series-code-hint">${e(UI[locale].seriesCodeHint ?? '')}</span></div>
        </fieldset>
        <div class="dc-field"><label class="dc-check"><input type="checkbox" name="consent" value="on" required${values.consent ? ' checked' : ''}><span>${e(texts['booking.step3.consent'] ?? '')} <a href="${site.href(locale, 'privacy')}" target="_blank" rel="noopener">${e(texts['booking.step3.consentLink'] ?? '')}</a></span></label></div>
        <p class="dc-card-muted" style="font-size:.9rem">${e(texts['booking.step3.hint'] ?? '')}</p>
        ${noShowRule(texts)}
        <div style="display:flex;gap:.7rem;flex-wrap:wrap;align-items:center"><button class="dc-btn dc-btn-primary" type="submit">${e(texts['booking.step3.submit'] ?? '')}</button><a href="${bookingPath(locale)}?treatment=${encodeURIComponent(params.treatment.slug)}&practitioner=${encodeURIComponent(params.practitionerId)}&date=${encodeURIComponent(params.date)}">${e(texts['booking.step3.back'] ?? 'Zurück')}</a></div>
      </form>
    </div>
    <aside class="dc-summary">
      <h2>${e(texts['booking.step3.summary'] ?? '')}</h2>
      <dl>
        <dt>${e(UI[locale].treatmentLabel ?? '')}</dt><dd>${e(summary.treatment)}</dd>
        <dt>${e(texts['booking.step2.practitioner'] ?? '')}</dt><dd>${e(summary.practitioner)}</dd>
        <dt>${e(texts['booking.step2.date'] ?? '')}</dt><dd>${e(summary.date)}</dd>
        <dt>${e(UI[locale].timeLabel ?? '')}</dt><dd>${e(summary.time)}</dd>
        <dt>${e(UI[locale].durationLabel ?? 'Dauer')}</dt><dd>${e(summary.duration)}</dd>
        <dt>${e(UI[locale].priceLabel ?? 'Kosten')}</dt><dd>${e(summary.price)}</dd>
        ${params.treatment.homeVisit ? `<dt>${e(UI[locale].homeVisitLabel ?? '')}</dt><dd>${e(UI[locale].visitTitle ?? '')}</dd>` : ''}
      </dl>
    </aside>
  </div>
</div></section>`
    return renderPage(c, locale, texts['booking.title'] ?? 'Termin', body, { status })
  }

  // ---------- confirmation ----------

  const renderConfirmation = async (c: Route, config: LocaleConfig, reference: string): Promise<Response> => {
    const locale = config.locale
    const data = await pageTexts(locale, c.req.raw)
    const texts = data.texts
    const record = await booking.byReference(reference)
    if (record === undefined) {
      return renderPage(c, locale, texts['booking.title'] ?? 'Termin', `<section class="dc-section"><div class="dc-wrap" style="max-width:720px"><h1>${e(texts['booking.manage.invalid'] ?? '')}</h1><p><a class="dc-btn dc-btn-primary" href="${site.href(locale, 'home')}">${e(texts['booking.confirmed.home'] ?? '')}</a></p></div></section>`, { status: 404 })
    }
    const token = text(c.req.query('t'))
    const showDetails = token !== '' && token === record.manageToken
    const isRequested = record.status === 'requested'
    const title =
      record.status === 'requested'
        ? (texts['booking.confirmed.requestTitle'] ?? '')
        : record.status === 'confirmed'
          ? (texts['booking.confirmed.confirmedTitle'] ?? '')
          : record.status === 'cancelled'
            ? (texts['booking.manage.cancelled'] ?? '')
            : record.status === 'expired'
              ? (texts['booking.manage.invalid'] ?? '')
              : (texts['booking.manage.title'] ?? '')
    const textBody =
      record.status === 'requested'
        ? fill(texts['booking.confirmed.requestText'] ?? '', { hours: data.settings.holdHours })
        : record.status === 'confirmed'
          ? (texts['booking.confirmed.confirmedText'] ?? '')
          : ''
    const treatment = await practice.treatment(record.treatmentId)
    const manageUrl = `${bookingPath(locale, config.manage, record.manageToken)}`
    const calendarUrl = `${bookingPath(locale, config.calendar, `${record.manageToken}.ics`)}`
    const body = showDetails
      ? `
<section class="dc-page-head"><div class="dc-wrap" style="max-width:820px"><p class="dc-kicker">${e(texts['booking.confirmed.reference'] ?? '')}: ${e(record.reference)}</p><h1>${e(title)}</h1><p class="dc-lead">${e(textBody)}</p></div></section>
<section class="dc-section" style="padding-top:0"><div class="dc-wrap" style="max-width:820px">
  <h2>${e(texts['booking.confirmed.details'] ?? '')}</h2>
  <dl class="dc-detail-list">
    <div><dt>${e(UI[locale].treatmentLabel ?? '')}</dt><dd>${e(treatment === undefined ? '' : treatmentName(treatment, locale))}</dd></div>
    <div><dt>${e(texts['booking.step2.practitioner'] ?? '')}</dt><dd>${e(await practitionerName(record.practitionerId, locale, texts))}</dd></div>
    <div><dt>${e(texts['booking.step2.date'] ?? '')}</dt><dd>${e(practice.dateLabel(record.date, locale))}</dd></div>
    <div><dt>${e(UI[locale].timeLabel ?? '')}</dt><dd>${e(practice.formatTime(record.startMin))}-${e(practice.formatTime(record.startMin + record.durationMin))}</dd></div>
    <div><dt>${e(texts['booking.confirmed.reference'] ?? '')}</dt><dd>${e(record.reference)}</dd></div>
    <div><dt>${e(UI[locale].statusLabel ?? 'Status')}</dt><dd>${e(texts[`booking.manage.status.${record.status}`] ?? record.status)}</dd></div>
    ${await seriesDetails(record, locale, texts)}
  </dl>
  <p>${e(fill(texts['booking.confirmed.emailNote'] ?? '', { email: record.patientEmail }))}</p>
  <div style="display:flex;gap:.7rem;flex-wrap:wrap;margin-top:1rem"><a class="dc-btn dc-btn-primary" href="${manageUrl}">${e(texts['booking.confirmed.manage'] ?? '')}</a><a class="dc-btn dc-btn-outline" href="${calendarUrl}">${e(texts['booking.confirmed.calendar'] ?? '')}</a><a class="dc-btn dc-btn-outline" href="${site.href(locale, 'home')}">${e(texts['booking.confirmed.home'] ?? '')}</a></div>
</div></section>`
      : `
<section class="dc-section"><div class="dc-wrap" style="max-width:720px">
  <p class="dc-kicker">${e(texts['booking.confirmed.reference'] ?? '')}: ${e(record.reference)}</p>
  <h1>${e(title)}</h1>
  <p class="dc-lead">${e(textBody)}</p>
  <p><a class="dc-btn dc-btn-primary" href="${site.href(locale, 'home')}">${e(texts['booking.confirmed.home'] ?? '')}</a></p>
</div></section>`
    return renderPage(c, locale, title, body)
  }

  // ---------- manage (cancel and reschedule) ----------

  const renderManage = async (
    c: Route,
    config: LocaleConfig,
    token: string,
    options: { errors?: string[]; status?: 200 | 400 | 404 | 409; queryDate?: string; queryPractitioner?: string } = {},
  ): Promise<Response> => {
    const locale = config.locale
    const data = await pageTexts(locale, c.req.raw)
    const texts = data.texts
    const record = await booking.byToken(token)
    if (record === undefined) {
      return renderPage(c, locale, texts['booking.manage.title'] ?? 'Termin', `<section class="dc-section"><div class="dc-wrap" style="max-width:720px"><h1>${e(texts['booking.manage.title'] ?? '')}</h1><p class="dc-notice-warn">${e(texts['booking.manage.invalid'] ?? '')}</p><p><a class="dc-btn dc-btn-primary" href="${site.href(locale, 'home')}">${e(texts['booking.manage.backHome'] ?? '')}</a></p></div></section>`, { status: 404 })
    }
    const treatment = await practice.treatment(record.treatmentId)
    const active = record.status === 'requested' || record.status === 'confirmed'
    const state = text(c.req.query('state'))
    const notice = state === 'cancelled' ? texts['booking.manage.cancelled'] ?? '' : state === 'moved' ? texts['booking.manage.moved'] ?? '' : ''
    const manageUrl = bookingPath(locale, config.manage, record.manageToken)

    let actionsHtml = ''
    if (active && treatment !== undefined) {
      const requestedPractitioner = options.queryPractitioner ?? (text(c.req.query('practitioner')) || record.practitionerId)
      const date = options.queryDate ?? (text(c.req.query('date')) || record.date)
      let practitioners: AvailabilityResult['practitioners'] = []
      try {
        practitioners = (await booking.availability({ treatmentId: treatment.id, practitionerId: 'any', date: practice.today() })).practitioners
      } catch {
        practitioners = []
      }
      const validPractitioner = requestedPractitioner === 'any' || practitioners.some((item) => item.id === requestedPractitioner) ? requestedPractitioner : 'any'
      let availability: AvailabilityResult
      try {
        availability = await booking.availability({ treatmentId: treatment.id, practitionerId: validPractitioner, date })
      } catch {
        availability = { treatment, result: { kind: 'ok', slots: [] }, practitioners }
      }
      const today = practice.today()
      const maxDate = practice.addDays(today, data.settings.maxDaysAhead)
      const practitionerOptions = [
        `<option value="any"${validPractitioner === 'any' ? ' selected' : ''}>${e(texts['booking.step2.any'] ?? '')}</option>`,
        ...practitioners.map((item) => `<option value="${e(item.id)}"${item.id === validPractitioner ? ' selected' : ''}>${e(item.name)}</option>`),
      ].join('')
      let slotsHtml = ''
      if (options.errors === undefined || options.errors.length === 0) {
        if (availability.result.kind === 'ok' && availability.result.slots.length > 0) {
          const slots = availability.result.slots
            .map((slot) => `<label class="dc-slot"><input type="radio" name="start" value="${practice.formatTime(slot.startMin)}" required><span>${practice.formatTime(slot.startMin)}</span></label>`)
            .join('')
          slotsHtml = `<form method="post" action="${manageUrl}/${config.reschedule}" style="margin-top:1rem"><input type="hidden" name="date" value="${e(date)}"><input type="hidden" name="practitionerId" value="${e(validPractitioner)}"><fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:.6rem">${e(texts['booking.manage.newSlots'] ?? '')} · ${e(practice.dateLabel(date, locale))}</legend><div class="dc-slots">${slots}</div></fieldset><div style="margin-top:1rem"><button class="dc-btn dc-btn-primary" type="submit">${e(texts['booking.manage.submit'] ?? '')}</button></div></form>`
        } else {
          const reason =
            availability.result.kind === 'ok'
              ? (texts['booking.step2.noSlots'] ?? '')
              : availability.result.reason === 'closure' || availability.result.reason === 'invalid'
                ? (texts['booking.step2.closed'] ?? '')
                : (texts['booking.step2.noSlots'] ?? '')
          slotsHtml = `<p class="dc-notice-warn" role="status">${e(reason)}</p>`
        }
      }
      actionsHtml = `
  <div class="dc-two-col" style="margin-top:1.6rem">
    <div class="dc-card">
      <h2 style="font-size:1.35rem">${e(texts['booking.manage.reschedule'] ?? '')}</h2>
      <form method="get" action="${manageUrl}" class="dc-grid dc-grid-2" style="margin:.8rem 0 0;align-items:end">
        <div class="dc-field" style="margin:0"><label for="mg-practitioner">${e(texts['booking.step2.practitioner'] ?? '')}</label><select id="mg-practitioner" name="practitioner">${practitionerOptions}</select></div>
        <div class="dc-field" style="margin:0"><label for="mg-date">${e(texts['booking.manage.newDate'] ?? '')}</label><input id="mg-date" type="date" name="date" value="${e(date)}" min="${e(today)}" max="${e(maxDate)}" required></div>
        <div><button class="dc-btn dc-btn-outline" type="submit">${e(UI[locale].showTimes ?? '')}</button></div>
      </form>
      ${slotsHtml}
    </div>
    <div class="dc-card">
      <h2 style="font-size:1.35rem">${e(texts['booking.manage.cancel'] ?? '')}</h2>
      <p class="dc-card-muted">${e(texts['booking.manage.cancelConfirm'] ?? '')}</p>
      <form method="post" action="${manageUrl}/${config.cancel}"><button class="dc-btn dc-btn-danger" type="submit">${e(texts['booking.manage.cancel'] ?? '')}</button></form>
    </div>
  </div>`
    }

    const statusText = texts[`booking.manage.status.${record.status}`] ?? record.status
    const body = `
<section class="dc-page-head"><div class="dc-wrap" style="max-width:900px"><h1>${e(texts['booking.manage.title'] ?? '')}</h1><p class="dc-lead">${e(texts['booking.manage.intro'] ?? '')}</p></div></section>
<section class="dc-section" style="padding-top:0"><div class="dc-wrap" style="max-width:900px">
  ${notice === '' ? '' : `<p class="dc-notice-ok" role="status">${e(notice)}</p>`}
  ${errorBox(options.errors ?? [])}
  <dl class="dc-detail-list">
    <div><dt>${e(texts['booking.confirmed.reference'] ?? '')}</dt><dd>${e(record.reference)}</dd></div>
    <div><dt>${e(UI[locale].treatmentLabel ?? '')}</dt><dd>${e(treatment === undefined ? '' : treatmentName(treatment, locale))}</dd></div>
    <div><dt>${e(texts['booking.step2.practitioner'] ?? '')}</dt><dd>${e(await practitionerName(record.practitionerId, locale, texts))}</dd></div>
    <div><dt>${e(texts['booking.step2.date'] ?? '')}</dt><dd>${e(practice.dateLabel(record.date, locale))}, ${e(practice.formatTime(record.startMin))}-${e(practice.formatTime(record.startMin + record.durationMin))}</dd></div>
    <div><dt>${e(UI[locale].statusLabel ?? 'Status')}</dt><dd>${e(statusText)}</dd></div>
    ${await seriesDetails(record, locale, texts)}
  </dl>
  ${noShowRule(texts)}
  ${actionsHtml}
  <p style="margin-top:1.6rem;display:flex;gap:1rem;flex-wrap:wrap"><a class="dc-btn dc-btn-outline dc-btn-sm" href="${bookingPath(locale, config.calendar, `${record.manageToken}.ics`)}">${e(texts['booking.confirmed.calendar'] ?? '')}</a><a class="dc-btn dc-btn-outline dc-btn-sm" href="${site.href(locale, 'home')}">${e(texts['booking.manage.backHome'] ?? '')}</a></p>
</div></section>`
    return renderPage(c, locale, texts['booking.manage.title'] ?? 'Termin', body, options.status === undefined ? {} : { status: options.status })
  }

  const appFor = (config: LocaleConfig): Acryl => {
    const locale = config.locale
    const app = new Acryl()
    app.use(trimTrailingSlash())
    app.use(
      csrf(
        publicOrigin !== undefined && publicOrigin !== ''
          ? { origin: [publicOrigin.replace(/\/+$/, '')] }
          : { origin: (origin, c) => origin === site.originOf(c.req.raw) || origin === new URL(c.req.url).origin },
      ),
    )

    app.get('/', (c) => renderStepOneOrTwo(c, config))
    app.get(`/${config.details}`, async (c) => {
      const data = await pageTexts(locale, c.req.raw)
      const texts = data.texts
      const slug = text(c.req.query('treatment'))
      const practitionerId = text(c.req.query('practitioner')) || 'any'
      const date = text(c.req.query('date'))
      const startMin = practice.parseTime(text(c.req.query('start')))
      const treatment = slug === '' ? undefined : await practice.treatmentBySlug(slug)
      if (treatment === undefined || !treatment.bookableOnline || startMin === undefined || !practice.isValidDate(date)) {
        const url = new URL(c.req.url)
        return c.redirect(`${prefixOf(c.req.raw)}${bookingPath(locale)}${url.search}`, 303)
      }
      const availability = await booking.availability({ treatmentId: treatment.id, practitionerId, date })
      if (availability.result.kind !== 'ok' || !availability.result.slots.some((slot) => slot.startMin === startMin)) {
        return renderStepOneOrTwo(c, config, { errors: [texts['booking.error.slotTaken'] ?? UI[locale].slotTakenShort ?? ''], status: 409 })
      }
      return renderDetails(
        c,
        config,
        { treatment, practitionerId, date, startMin },
        { name: '', phone: '', email: '', patientType: '', note: '', consent: false, visitStreet: '', visitZip: '', visitCity: '', seriesCode: '', seriesSessions: '' },
      )
    })

    app.post(
      `/${config.book}`,
      bodyLimit({
        maxSize: MAX_BOOKING_BODY_BYTES,
        onError: (c) => c.text(UI[locale].tooLarge ?? 'Die Verordnung ist zu groß.', 413),
      }),
      async (c) => {
        const form = await c.req.parseBody()
        const data = await pageTexts(locale, c.req.raw)
        const texts = data.texts
        const treatmentId = formField(form, 'treatmentId')
        const practitionerId = formField(form, 'practitionerId') || 'any'
        const date = formField(form, 'date')
        const startText = formField(form, 'start')
        const startMin = practice.parseTime(startText)
        const patientType = formField(form, 'patientType')
        const treatment = await practice.treatment(treatmentId)
        const values: DetailValues = {
          name: formField(form, 'patientName'),
          phone: formField(form, 'patientPhone'),
          email: formField(form, 'patientEmail'),
          patientType,
          note: formField(form, 'note'),
          consent: formField(form, 'consent') !== '',
          visitStreet: formField(form, 'visitStreet'),
          visitZip: formField(form, 'visitZip'),
          visitCity: formField(form, 'visitCity'),
          seriesCode: formField(form, 'seriesCode'),
          seriesSessions: formField(form, 'seriesSessions'),
        }
        const detailsAgain = (errors: string[], status: 400 | 409) => {
          if (treatment === undefined || startMin === undefined || !practice.isValidDate(date))
            return renderStepOneOrTwo(c, config, { errors, status })
          return renderDetails(c, config, { treatment, practitionerId, date, startMin }, values, errors, status)
        }
        const collected: string[] = []
        if (values.name.trim().length < 2) collected.push(texts['booking.error.name'] ?? '')
        if (!/^[+0-9 ()\/.-]{5,40}$/.test(values.phone.trim()) || (values.phone.match(/\d/g)?.length ?? 0) < 5)
          collected.push(texts['booking.error.phone'] ?? '')
        if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(values.email.trim())) collected.push(texts['booking.error.email'] ?? '')
        if (patientType !== 'new' && patientType !== 'returning') collected.push(UI[locale].patientTypeError ?? '')
        if (values.note.length > 500) collected.push(texts['booking.error.note'] ?? '')
        if (!values.consent) collected.push(texts['booking.error.consent'] ?? '')
        let prescription: PrescriptionUpload | undefined
        const rawFile = form.prescription
        if (rawFile !== undefined && typeof rawFile !== 'string' && !Array.isArray(rawFile)) {
          const file = rawFile as File
          if (file.size > MAX_PRESCRIPTION_BYTES) collected.push(UI[locale].tooLarge ?? '')
          else if (file.size > 0 || file.name !== '')
            prescription = { filename: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }
        }
        const problems = collected.filter((message) => message !== '')
        if (problems.length > 0) return detailsAgain(problems, 400)
        try {
          const created = await booking.create(
            {
              treatmentId,
              practitionerId,
              date,
              start: startText,
              patientName: values.name,
              patientPhone: values.phone,
              patientEmail: values.email,
              isNewPatient: patientType === 'new' ? 'on' : '',
              note: values.note,
              visitStreet: values.visitStreet,
              visitZip: values.visitZip,
              visitCity: values.visitCity,
              seriesCode: values.seriesCode,
              seriesSessions: values.seriesSessions,
              ...(prescription === undefined ? {} : { prescription }),
              consent: values.consent ? 'on' : '',
              locale,
            },
            { source: 'online', baseUrl: data.origin + prefixOf(c.req.raw) },
          )
          return c.redirect(
            `${prefixOf(c.req.raw)}${bookingPath(locale, config.confirm, encodeURIComponent(created.reference))}?t=${encodeURIComponent(created.manageToken)}`,
            303,
          )
        } catch (error) {
          if (error instanceof BookingError) {
            if (error.code === 'conflict') return detailsAgain([texts['booking.error.slotTaken'] ?? UI[locale].slotTakenShort ?? ''], 409)
            const fieldKey: Record<string, string> = {
              name: 'booking.error.name',
              phone: 'booking.error.phone',
              email: 'booking.error.email',
              consent: 'booking.error.consent',
              note: 'booking.error.note',
              treatment: 'booking.error.treatment',
              visitAddress: 'booking.error.visitAddress',
              series: 'booking.error.series',
              seriesEmail: 'booking.error.seriesEmail',
              seriesEmpty: 'booking.error.seriesEmpty',
              seriesSessions: 'booking.error.seriesSessions',
              prescription: 'booking.error.prescription',
            }
            const message = error.field !== undefined && fieldKey[error.field] !== undefined ? texts[fieldKey[error.field]!] ?? error.message : error.message
            return detailsAgain([message], 400)
          }
          throw error
        }
      },
    )

    app.get(`/${config.confirm}/:reference`, (c) => renderConfirmation(c, config, c.req.param('reference')))
    app.get(`/${config.manage}/:token`, (c) => renderManage(c, config, c.req.param('token')))

    app.post(`/${config.manage}/:token/${config.cancel}`, async (c) => {
      const token = c.req.param('token')
      const prefix = prefixOf(c.req.raw)
      const origin = site.originOf(c.req.raw) + prefix
      const record = await booking.byToken(token)
      if (record === undefined) return renderManage(c, config, token)
      try {
        await booking.cancel(record.id, `patient:${token}`, { byPatient: true, baseUrl: origin })
        return c.redirect(`${prefix}${bookingPath(locale, config.manage, token)}?state=cancelled`, 303)
      } catch (error) {
        if (!(error instanceof BookingError)) throw error
        return renderManage(c, config, token, { errors: [error.message], status: 400 })
      }
    })

    app.post(`/${config.manage}/:token/${config.reschedule}`, async (c) => {
      const token = c.req.param('token')
      const form = await c.req.parseBody()
      const record = await booking.byToken(token)
      if (record === undefined) return renderManage(c, config, token)
      const date = formField(form, 'date')
      const startMin = practice.parseTime(formField(form, 'start'))
      const practitionerId = formField(form, 'practitionerId') || 'any'
      const prefix = prefixOf(c.req.raw)
      const origin = site.originOf(c.req.raw) + prefix
      if (startMin === undefined || !practice.isValidDate(date)) {
        return renderManage(c, config, token, { errors: [UI[locale].chooseSlot ?? ''], status: 400, queryDate: date, queryPractitioner: practitionerId })
      }
      try {
        await booking.move(record.id, { date, startMin, practitionerId }, `patient:${token}`, { byPatient: true, baseUrl: origin })
        return c.redirect(`${prefix}${bookingPath(locale, config.manage, token)}?state=moved`, 303)
      } catch (error) {
        if (!(error instanceof BookingError)) throw error
        const data = await pageTexts(locale, c.req.raw)
        const message = error.code === 'conflict' ? (data.texts['booking.error.slotTaken'] ?? UI[locale].slotTakenShort ?? '') : error.message
        return renderManage(c, config, token, { errors: [message], status: error.code === 'conflict' ? 409 : 400, queryDate: date, queryPractitioner: practitionerId })
      }
    })

    app.get(`/${config.calendar}/:file`, async (c) => {
      const raw = c.req.param('file') ?? ''
      if (!raw.toLowerCase().endsWith('.ics')) return c.text('Not found', 404)
      const token = raw.slice(0, -4)
      const calendar = await booking.calendarForToken(token, new Date(), site.originOf(c.req.raw) + prefixOf(c.req.raw))
      if (calendar === undefined) return c.text('Not found', 404)
      return c.body(calendar.content, 200, {
        'content-type': 'text/calendar; charset=utf-8',
        'content-disposition': `attachment; filename="${calendar.filename}"`,
      })
    })

    app.notFound((c) => renderStepOneOrTwo(c, config))
    return app
  }

  for (const config of LOCALES) ctx.router.route(config.base, appFor(config))
}
