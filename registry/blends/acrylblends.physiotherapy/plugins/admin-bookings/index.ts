/** Bookings admin: day and week schedule, list with filters, booking detail with accept, cancel, move, complete and no-show, and a new booking form. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import type { Context as RouteContext } from '@acryldev/blends'
import { bodyLimit } from '@acryldev/blends/body-limit'
import type { AdminEnv, AdminNotice } from '../admin/index.ts'
import { BookingError, type Booking } from '../booking/index.ts'
import type { Locale, PracticeService, Treatment } from '../practice/index.ts'
import { MAX_PRESCRIPTION_BYTES, type PrescriptionUpload } from '../series/index.ts'
import type {} from '../admin/index.ts'

const DAY_START = 7 * 60
const DAY_END = 19 * 60
const PX_PER_MIN = 1.2
const DAY_HEIGHT = Math.round((DAY_END - DAY_START) * PX_PER_MIN)

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

const STATUS_LABEL: Record<string, string> = {
  requested: 'Angefragt',
  confirmed: 'Bestätigt',
  cancelled: 'Abgesagt',
  expired: 'Abgelaufen',
  completed: 'Abgeschlossen',
  no_show: 'Nicht erschienen',
}

const WEEKDAY_SHORT = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
}


function shortDate(practice: PracticeService, date: string, locale: Locale = 'de'): string {
  const label = practice.dateLabel(date, locale)
  return label
}

function slotStyle(startMin: number, durationMin: number): string {
  const top = Math.round((Math.max(startMin, DAY_START) - DAY_START) * PX_PER_MIN)
  const height = Math.max(20, Math.round(durationMin * PX_PER_MIN))
  return `top:${String(top)}px;height:${String(height)}px`
}

export const name = 'admin-bookings'
export const inject = ['router', 'db', 'adminShell', 'booking', 'practice', 'mail', 'series']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const booking = ctx.booking
  const practice = ctx.practice
  const app = shell.createApp()

  const statusBadge = (status: string): string => `<span class="ad-badge ad-badge-${esc(status)}">${esc(STATUS_LABEL[status] ?? status)}</span>`

  const render = (c: RouteContext<AdminEnv>, title: string, active: string, body: string, notice?: AdminNotice | null): string =>
    shell.layout({
      request: c.req.raw,
      title,
      active,
      user: c.get('user'),
      body,
      notice: notice ?? shell.noticeFrom(c.req.raw),
    })

  const treatmentName = (treatments: readonly Treatment[], id: string): string => {
    const treatment = treatments.find((item) => item.id === id)
    return treatment?.nameDe ?? id
  }

  // ---------- schedule views ----------

  app.get('/termine', shell.guard(), async (c) => {
    const [practitioners, treatments, opening, closures, blocks, breaks, settings] = await Promise.all([
      ctx.practice.practitioners({ activeOnly: true }),
      ctx.practice.treatments(),
      ctx.practice.openingHours(),
      ctx.practice.closures(),
      ctx.practice.blocks(),
      ctx.practice.breaks(),
      ctx.practice.bookingSettings(),
    ])
    const today = ctx.practice.today()
    const view = c.req.query('view') ?? 'day'
    const rawDate = c.req.query('date') ?? today
    const date = ctx.practice.isValidDate(rawDate) ? rawDate : today
    const practitionerFilter = c.req.query('practitioner') ?? ''
    const practitionerName = (id: string): string => practitioners.find((item) => item.id === id)?.name ?? id

    const tabs = (['day', 'week', 'list'] as const)
      .map((item) => {
        const label = item === 'day' ? 'Tag' : item === 'week' ? 'Woche' : 'Liste'
        const params = new URLSearchParams({ view: item, date })
        if (practitionerFilter !== '') params.set('practitioner', practitionerFilter)
        return `<a href="/admin/termine?${params.toString()}"${view === item ? ' aria-current="page"' : ''}>${label}</a>`
      })
      .join('')

    const dateNav = (() => {
      const step = view === 'week' ? 7 : 1
      const prev = ctx.practice.addDays(date, -step)
      const next = ctx.practice.addDays(date, step)
      const params = (d: string) => {
        const p = new URLSearchParams({ view, date: d })
        if (practitionerFilter !== '') p.set('practitioner', practitionerFilter)
        return `/admin/termine?${p.toString()}`
      }
      return `<div class="ad-date-nav"><a href="${params(prev)}" aria-label="Zurück">‹</a><span class="ad-date-label">${esc(shortDate(ctx.practice, date))}</span><a href="${params(next)}" aria-label="Weiter">›</a><a href="${params(today)}">Heute</a></div>`
    })()

    const filterForm = `<form method="get" action="/admin/termine" class="ad-form-row" style="margin:0">
      <input type="hidden" name="view" value="${esc(view)}">
      <div class="ad-field"><label for="f-date">Datum</label><input id="f-date" type="date" name="date" value="${esc(date)}"></div>
      <div class="ad-field"><label for="f-prac">Therapeut:in</label><select id="f-prac" name="practitioner"><option value="">Alle</option>${practitioners.map((item) => `<option value="${esc(item.id)}"${item.id === practitionerFilter ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select></div>
      <div><button class="ad-btn ad-btn-outline" type="submit">Anzeigen</button></div>
    </form>`

    const toolbar = `<div class="ad-toolbar"><div class="ad-tabs" role="navigation" aria-label="Ansicht">${tabs}</div>${view === 'list' ? '' : dateNav}${view === 'list' ? '' : filterForm}<a class="ad-btn ad-btn-primary" href="/admin/termine/neu" style="margin-left:auto">＋ Neuer Termin</a></div>`

    let content = ''
    if (view === 'week') {
      const weekday = ctx.practice.isoWeekday(date)
      const monday = ctx.practice.addDays(date, -(weekday - 1))
      const sunday = ctx.practice.addDays(monday, 6)
      const list = await booking.list({
        from: monday,
        to: sunday,
        ...(practitionerFilter === '' ? {} : { practitionerId: practitionerFilter }),
      })
      const columns = Array.from({ length: 7 }, (_, index) => {
        const day = ctx.practice.addDays(monday, index)
        const closed = closures.find((item) => item.dateFrom <= day && day <= item.dateTo)
        const open = opening.some((window) => window.weekday === ctx.practice.isoWeekday(day))
        const items = list.filter((item) => item.date === day && item.status !== 'cancelled' && item.status !== 'expired')
        const p = new URLSearchParams({ view: 'day', date: day })
        if (practitionerFilter !== '') p.set('practitioner', practitionerFilter)
        return `<div class="ad-week-day">
          <h3><a href="/admin/termine?${p.toString()}">${WEEKDAY_SHORT[ctx.practice.isoWeekday(day)] ?? ''} ${esc(day.slice(8))}.${esc(day.slice(5, 7))}.</a></h3>
          ${closed === undefined ? '' : `<p class="ad-notice ad-notice-warn" style="padding:.3rem .5rem;font-size:.75rem;margin-bottom:.4rem">${esc(closed.label || 'Geschlossen')}</p>`}
          ${items.length === 0 ? `<p class="ad-week-empty">${open && closed === undefined ? 'Keine Termine' : ''}</p>` : items.map((item) => `<a class="ad-week-item ${esc(item.status)}" href="/admin/termine/${esc(item.id)}"><strong>${esc(ctx.practice.formatTime(item.startMin))} ${esc(item.patientName)}</strong><small>${esc(treatmentName(treatments, item.treatmentId))} · ${esc(practitionerName(item.practitionerId))}</small></a>`).join('')}
        </div>`
      })
      content = `<div class="ad-week">${columns.join('')}</div>`
    } else if (view === 'list') {
      const from = ctx.practice.isValidDate(c.req.query('from') ?? '') ? (c.req.query('from') as string) : today
      const to = ctx.practice.isValidDate(c.req.query('to') ?? '') ? (c.req.query('to') as string) : ctx.practice.addDays(today, 30)
      const status = c.req.query('status') ?? 'active'
      const q = c.req.query('q') ?? ''
      const list = await booking.list({
        from,
        to,
        status,
        ...(practitionerFilter === '' ? {} : { practitionerId: practitionerFilter }),
        ...(q === '' ? {} : { q }),
      })
      const listForm = `<form method="get" action="/admin/termine" class="ad-card ad-card-tight" style="margin-bottom:1rem">
        <input type="hidden" name="view" value="list">
        <div class="ad-form-row">
          <div class="ad-field"><label for="l-from">Von</label><input id="l-from" type="date" name="from" value="${esc(from)}"></div>
          <div class="ad-field"><label for="l-to">Bis</label><input id="l-to" type="date" name="to" value="${esc(to)}"></div>
          <div class="ad-field"><label for="l-status">Status</label><select id="l-status" name="status">${(['active', 'all', 'requested', 'confirmed', 'cancelled', 'expired', 'completed', 'no_show'] as const).map((item) => `<option value="${item}"${item === status ? ' selected' : ''}>${item === 'active' ? 'Offen & bestätigt' : item === 'all' ? 'Alle' : STATUS_LABEL[item]}</option>`).join('')}</select></div>
          <div class="ad-field"><label for="l-prac">Therapeut:in</label><select id="l-prac" name="practitioner"><option value="">Alle</option>${practitioners.map((item) => `<option value="${esc(item.id)}"${item.id === practitionerFilter ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select></div>
          <div class="ad-field"><label for="l-q">Suche</label><input id="l-q" type="text" name="q" value="${esc(q)}" placeholder="Name, Telefon, Referenz"></div>
          <div><button class="ad-btn ad-btn-outline" type="submit">Filtern</button></div>
        </div>
      </form>`
      content = `${listForm}<div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Termin</th><th>Patient:in</th><th>Leistung</th><th>Therapeut:in</th><th>Status</th><th>Quelle</th><th></th></tr></thead><tbody>
        ${list.length === 0 ? '<tr><td colspan="7" class="ad-empty">Keine Termine im gewählten Zeitraum.</td></tr>' : list.map((item) => `<tr>
          <td><strong>${WEEKDAY_SHORT[ctx.practice.isoWeekday(item.date)] ?? ''} ${esc(item.date.slice(8, 10))}.${esc(item.date.slice(5, 7))}.${esc(item.date.slice(0, 4))}</strong><small>${esc(ctx.practice.formatTime(item.startMin))}–${esc(ctx.practice.formatTime(item.startMin + item.durationMin))}</small></td>
          <td><strong>${esc(item.patientName)}</strong><small>${esc(item.patientPhone)}</small><small>${esc(item.patientEmail)}</small></td>
          <td>${esc(treatmentName(treatments, item.treatmentId))}${item.visitStreet === '' ? '' : ' <span class="ad-badge">Hausbesuch</span>'}<small>${esc(item.reference)}</small></td>
          <td>${esc(practitionerName(item.practitionerId))}</td>
          <td>${statusBadge(item.status)}</td>
          <td>${item.source === 'staff' ? 'Praxis' : 'Online'}</td>
          <td><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/termine/${esc(item.id)}">Öffnen</a></td>
        </tr>`).join('')}
      </tbody></table></div>`
    } else {
      const list = await booking.list({ from: date, to: date, ...(practitionerFilter === '' ? {} : { practitionerId: practitionerFilter }) })
      const closed = closures.find((item) => item.dateFrom <= date && date <= item.dateTo)
      const weekday = ctx.practice.isoWeekday(date)
      const open = opening.some((window) => window.weekday === weekday)
      const columns = practitioners.filter((item) => practitionerFilter === '' || item.id === practitionerFilter)
      const blocksToday = blocks.filter((block) => block.date === date)
      const breaksToday = breaks.filter((item) => item.weekday === weekday)
      const gridColumns = `54px repeat(${String(Math.max(1, columns.length))}, minmax(170px, 1fr))`
      const hourLabels = Array.from({ length: Math.floor((DAY_END - DAY_START) / 60) + 1 }, (_, index) => {
        const minutes = DAY_START + index * 60
        return `<span class="ad-hour" style="top:${String(Math.round(index * 60 * PX_PER_MIN))}px">${esc(ctx.practice.formatTime(minutes))}</span>`
      }).join('')
      const colHtml = columns.map((practitioner) => {
        const appts = list.filter((item) => item.practitionerId === practitioner.id)
        const colBreaks = breaksToday
          .filter((item) => item.practitionerId === null || item.practitionerId === practitioner.id)
          .map((item) => `<div class="ad-sched-break" style="${slotStyle(item.startMin, item.endMin - item.startMin)}" title="${esc(item.label)}"></div>`)
          .join('')
        const colBlocks = blocksToday
          .filter((item) => item.practitionerId === null || item.practitionerId === practitioner.id)
          .map((item) => `<div class="ad-sched-block" style="${slotStyle(item.startMin, item.endMin - item.startMin)}">${esc(item.reason || 'Gesperrt')}</div>`)
          .join('')
        const cards = appts
          .filter((item) => item.startMin >= DAY_START - 30 && item.startMin < DAY_END)
          .map((item) => {
            const time = ctx.practice.formatTime(item.startMin)
            const treatment = treatmentName(treatments, item.treatmentId)
            const full = `${time} ${item.patientName} · ${treatment} · ${STATUS_LABEL[item.status] ?? item.status}`
            if (item.durationMin <= 30) {
              return `<a class="ad-appt ad-appt-${esc(item.status)} ad-appt-short" style="${slotStyle(item.startMin, item.durationMin)}" href="/admin/termine/${esc(item.id)}" aria-label="${esc(full)}"><span class="ad-appt-line"><strong>${esc(time)}</strong> ${esc(item.patientName)} · ${esc(treatment)}</span><span class="ad-appt-tip" aria-hidden="true">${esc(full)}</span></a>`
            }
            return `<a class="ad-appt ad-appt-${esc(item.status)}" style="${slotStyle(item.startMin, item.durationMin)}" href="/admin/termine/${esc(item.id)}" title="${esc(full)}" aria-label="${esc(full)}"><strong>${esc(time)} ${esc(item.patientName)}</strong><small>${esc(treatment)}</small></a>`
          })
          .join('')
        return `<div class="ad-sched-col" style="height:${String(DAY_HEIGHT)}px">${colBreaks}${colBlocks}${cards}</div>`
      })
      content = `
        ${closed === undefined ? '' : `<div class="ad-notice ad-notice-warn">${esc(closed.label || 'Geschlossen')}: Die Praxis ist an diesem Tag geschlossen.</div>`}
        ${open || closed !== undefined ? '' : '<div class="ad-notice ad-notice-info">An diesem Tag ist laut Ordinationszeiten normalerweise geschlossen.</div>'}
        <div class="ad-sched"><div class="ad-sched-cols" style="grid-template-columns:${gridColumns}">
          <div></div>
          ${columns.map((practitioner) => `<div class="ad-sched-col-title">${esc(practitioner.name)}</div>`).join('')}
          <div class="ad-sched-time" style="height:${String(DAY_HEIGHT)}px">${hourLabels}</div>
          ${colHtml.join('')}
        </div></div>
        <div class="ad-legend"><span><i class="ad-dot amber"></i>Angefragt</span><span><i class="ad-dot"></i>Bestätigt</span><span><i class="ad-dot muted"></i>Abgesagt / erledigt</span><span>Schraffiert: Sperre · Grau: Pause</span></div>`
      if (list.length === 0) content += `<p class="ad-empty">An diesem Tag sind keine Termine eingetragen.</p>`
    }

    const body = `
      <div class="ad-page-head"><div><h1>Termine</h1><p>Anfragen annehmen, Termine verschieben oder absagen · Reservierung offener Anfragen: ${String(settings.holdHours)} Stunden</p></div></div>
      ${toolbar}
      ${content}`
    return c.html(render(c, 'Termine', 'termine', body))
  })

  // ---------- new booking by staff ----------

  const newFormHtml = async (
    values: {
      treatmentId: string
      practitionerId: string
      date: string
      start: string
      patientName: string
      patientPhone: string
      patientEmail: string
      patientType: string
      note: string
      visitStreet: string
      visitZip: string
      visitCity: string
      seriesCode: string
      seriesSessions: string
    },
    error: string,
  ): Promise<string> => {
    const [treatments, practitioners] = await Promise.all([practice.treatments({ activeOnly: true }), practice.practitioners({ activeOnly: true })])
    const bookable = treatments.filter((treatment) => !treatment.emergency)
    const today = practice.today()
    return `
      ${error === '' ? '' : `<div class="ad-notice ad-notice-error" role="alert">${esc(error)}</div>`}
      <form method="post" action="/admin/termine" enctype="multipart/form-data" class="ad-card">
        <div class="ad-grid ad-grid-2">
          <div class="ad-field"><label for="n-treatment">Leistung</label><select id="n-treatment" name="treatmentId" required>${bookable.map((treatment) => `<option value="${esc(treatment.id)}"${treatment.id === values.treatmentId ? ' selected' : ''}>${esc(treatment.nameDe)} (${String(treatment.durationMin)} Min.)${treatment.homeVisit ? ' · Hausbesuch' : ''}</option>`).join('')}</select></div>
          <div class="ad-field"><label for="n-practitioner">Therapeut:in</label><select id="n-practitioner" name="practitionerId"><option value="any"${values.practitionerId === 'any' ? ' selected' : ''}>Beliebig – wer zuerst frei ist</option>${practitioners.map((item) => `<option value="${esc(item.id)}"${item.id === values.practitionerId ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select></div>
          <div class="ad-field"><label for="n-date">Datum</label><input id="n-date" type="date" name="date" required value="${esc(values.date)}" min="${today}"></div>
          <div class="ad-field"><label for="n-start">Beginn</label><input id="n-start" type="time" name="start" required value="${esc(values.start)}"></div>
          <div class="ad-field"><label for="n-name">Name</label><input id="n-name" type="text" name="patientName" required maxlength="100" value="${esc(values.patientName)}"></div>
          <div class="ad-field"><label for="n-phone">Telefon</label><input id="n-phone" type="tel" name="patientPhone" required maxlength="40" value="${esc(values.patientPhone)}"></div>
          <div class="ad-field"><label for="n-email">E-Mail</label><input id="n-email" type="email" name="patientEmail" required maxlength="200" value="${esc(values.patientEmail)}"></div>
          <div class="ad-field"><span style="display:block;font-weight:600;font-size:.86rem;margin-bottom:.25rem">Patiententyp</span><div class="ad-radio-row"><label class="ad-radio"><input type="radio" name="patientType" value="new"${values.patientType === 'new' ? ' checked' : ''}><span>Neue Patient:in</span></label><label class="ad-radio"><input type="radio" name="patientType" value="returning"${values.patientType === 'returning' ? ' checked' : ''}><span>Bereits bei uns</span></label></div></div>
        </div>
        <div class="ad-field"><label for="n-note">Notiz (optional)</label><textarea id="n-note" name="note" maxlength="500">${esc(values.note)}</textarea></div>
        <fieldset style="border:0;padding:0;margin:0 0 1rem"><legend style="font-weight:600;font-size:.86rem;margin-bottom:.35rem">Hausbesuch-Adresse (erforderlich bei Hausbesuch-Leistungen)</legend>
          <div class="ad-grid ad-grid-3">
            <div class="ad-field"><label for="n-visit-street">Straße und Hausnummer</label><input id="n-visit-street" type="text" name="visitStreet" maxlength="120" value="${esc(values.visitStreet)}"></div>
            <div class="ad-field"><label for="n-visit-zip">PLZ</label><input id="n-visit-zip" type="text" name="visitZip" maxlength="12" value="${esc(values.visitZip)}"></div>
            <div class="ad-field"><label for="n-visit-city">Ort</label><input id="n-visit-city" type="text" name="visitCity" maxlength="80" value="${esc(values.visitCity)}"></div>
          </div>
        </fieldset>
        <fieldset style="border:0;padding:0;margin:0 0 1rem"><legend style="font-weight:600;font-size:.86rem;margin-bottom:.35rem">Verordnung &amp; Serie (optional)</legend>
          <div class="ad-grid ad-grid-3">
            <div class="ad-field"><label for="n-prescription">Verordnung (PDF, JPEG oder PNG, max. 5 MB)</label><input id="n-prescription" type="file" name="prescription" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"></div>
            <div class="ad-field"><label for="n-series-sessions">Einheiten auf der Verordnung</label><input id="n-series-sessions" type="number" name="seriesSessions" min="1" max="30" value="${esc(values.seriesSessions === '' ? '6' : values.seriesSessions)}"></div>
            <div class="ad-field"><label for="n-series-code">Vorhandener Serien-Code</label><input id="n-series-code" type="text" name="seriesCode" maxlength="20" placeholder="SER-ABC123" value="${esc(values.seriesCode)}"></div>
          </div>
          <p class="ad-hint" style="margin:0">Die Verordnung wird privat im App-Verzeichnis gespeichert und nur hier im Verwaltungsbereich ausgeliefert. Eine neue Datei legt eine neue Serie an; mit einem Serien-Code zählt der Termin von einer bestehenden Serie ab.</p>
        </fieldset>
        <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">Termin anlegen</button><a class="ad-btn ad-btn-outline" href="/admin/termine">Abbrechen</a></div>
      </form>`
  }

  app.get('/termine/neu', shell.guard(), async (c) => {
    const body = `<div class="ad-page-head"><div><h1>Neuer Termin</h1><p>Ein Termin für die Praxis: sofort bestätigt, die Patient:in bekommt eine Bestätigungs-E-Mail.</p></div></div>${await newFormHtml({ treatmentId: '', practitionerId: 'any', date: practice.today(), start: '09:00', patientName: '', patientPhone: '', patientEmail: '', patientType: 'returning', note: '', visitStreet: '', visitZip: '', visitCity: '', seriesCode: '', seriesSessions: '' }, '')}`
    return c.html(render(c, 'Neuer Termin', 'termine', body, null))
  })

  app.post('/termine', bodyLimit({ maxSize: MAX_PRESCRIPTION_BYTES + 128 * 1024, onError: (c) => c.text('Die Verordnung ist zu groß (höchstens 5 MB).', 413) }), shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const user = c.get('user')
    const values = {
      treatmentId: formText(form, 'treatmentId'),
      practitionerId: formText(form, 'practitionerId') || 'any',
      date: formText(form, 'date'),
      start: formText(form, 'start'),
      patientName: formText(form, 'patientName'),
      patientPhone: formText(form, 'patientPhone'),
      patientEmail: formText(form, 'patientEmail'),
      patientType: formText(form, 'patientType') || 'returning',
      note: formText(form, 'note'),
      visitStreet: formText(form, 'visitStreet'),
      visitZip: formText(form, 'visitZip'),
      visitCity: formText(form, 'visitCity'),
      seriesCode: formText(form, 'seriesCode'),
      seriesSessions: formText(form, 'seriesSessions'),
    }
    let prescription: PrescriptionUpload | undefined
    let preCheck = ''
    const rawFile = form.prescription
    if (rawFile !== undefined && typeof rawFile !== 'string' && !Array.isArray(rawFile)) {
      const file = rawFile as File
      if (file.size > MAX_PRESCRIPTION_BYTES) preCheck = 'Die Verordnung ist zu groß (höchstens 5 MB).'
      else if (file.size > 0 || file.name !== '') prescription = { filename: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }
    }
    if (preCheck !== '') {
      const body = `<div class="ad-page-head"><div><h1>Neuer Termin</h1></div></div>${await newFormHtml(values, preCheck)}`
      return c.html(render(c, 'Neuer Termin', 'termine', body, null), 400)
    }
    try {
      const created = await booking.create(
        {
          treatmentId: values.treatmentId,
          practitionerId: values.practitionerId,
          date: values.date,
          start: values.start,
          patientName: values.patientName,
          patientPhone: values.patientPhone,
          patientEmail: values.patientEmail,
          isNewPatient: values.patientType === 'new' ? 'on' : '',
          note: values.note,
          visitStreet: values.visitStreet,
          visitZip: values.visitZip,
          visitCity: values.visitCity,
          seriesCode: values.seriesCode,
          seriesSessions: values.seriesSessions,
          ...(prescription === undefined ? {} : { prescription }),
          consent: 'staff',
          locale: 'de',
        },
        { source: 'staff', baseUrl: shell.baseUrl(c.req.raw) },
      )
      return shell.redirect(c, shell.urlWithNotice(`/admin/termine/${created.id}`, 'ok', 'Termin angelegt und bestätigt.'), 303)
    } catch (error) {
      const message = error instanceof BookingError ? error.message : 'Der Termin konnte nicht angelegt werden.'
      const body = `<div class="ad-page-head"><div><h1>Neuer Termin</h1></div></div>${await newFormHtml(values, message)}`
      return c.html(render(c, 'Neuer Termin', 'termine', body, null), error instanceof BookingError ? 400 : 500)
    }
  })

  // ---------- detail and actions ----------

  app.get('/termine/:id', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const record = await booking.get(id)
    if (record === undefined) {
      const body = `<div class="ad-card ad-locked"><h1>Termin nicht gefunden</h1><p style="color:var(--muted)">Dieser Termin existiert nicht.</p><a class="ad-btn ad-btn-primary" href="/admin/termine">Zu den Terminen</a></div>`
      return c.html(render(c, 'Termin', 'termine', body, null), 404)
    }
    const [treatments, practitioners, events] = await Promise.all([
      ctx.practice.treatments(),
      ctx.practice.practitioners({ activeOnly: true }),
      ctx.db.all<{ id: number; kind: string; at: string; actor: string; detail: string }>('SELECT id, kind, at, actor, detail FROM booking_events WHERE booking_id = ? ORDER BY id DESC', record.id),
    ])
    const seriesItem = record.seriesId === null ? undefined : await ctx.series.get(record.seriesId)
    const treatment = treatments.find((item) => item.id === record.treatmentId)
    const practitioner = practitioners.find((item) => item.id === record.practitionerId)
    const active = record.status === 'requested' || record.status === 'confirmed'
    const actor = `staff:${c.get('user').email}`
    const bookable = treatments.filter((item) => !item.emergency && item.active)
    const eventLabel: Record<string, string> = {
      requested: 'Anfrage eingegangen',
      confirmed: 'Bestätigt',
      cancelled: 'Abgesagt',
      moved: 'Verschoben',
      completed: 'Abgeschlossen',
      no_show: 'Nicht erschienen',
      expired: 'Automatisch freigegeben',
    }
    const actions: string[] = []
    if (record.status === 'requested') {
      actions.push(`<form method="post" action="/admin/termine/${esc(record.id)}/annehmen" class="ad-inline-form"><button class="ad-btn ad-btn-primary" type="submit">Anfrage annehmen</button></form>`)
    }
    if (record.status === 'confirmed') {
      actions.push(`<form method="post" action="/admin/termine/${esc(record.id)}/abschliessen" class="ad-inline-form"><button class="ad-btn ad-btn-outline" type="submit">Abschließen</button></form>`)
      actions.push(`<form method="post" action="/admin/termine/${esc(record.id)}/nicht-erschienen" class="ad-inline-form"><button class="ad-btn ad-btn-outline" type="submit">Nicht erschienen</button></form>`)
    }
    const moveForm = active
      ? `<section class="ad-card"><h2>Termin verschieben</h2>
          <form method="post" action="/admin/termine/${esc(record.id)}/verschieben">
            <div class="ad-grid ad-grid-2">
              <div class="ad-field"><label for="m-treatment">Leistung</label><select id="m-treatment" name="treatmentId">${bookable.map((item) => `<option value="${esc(item.id)}"${item.id === record.treatmentId ? ' selected' : ''}>${esc(item.nameDe)} (${String(item.durationMin)} Min.)</option>`).join('')}</select></div>
              <div class="ad-field"><label for="m-practitioner">Therapeut:in</label><select id="m-practitioner" name="practitionerId">${practitioners.map((item) => `<option value="${esc(item.id)}"${item.id === record.practitionerId ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select></div>
              <div class="ad-field"><label for="m-date">Datum</label><input id="m-date" type="date" name="date" required value="${esc(record.date)}"></div>
              <div class="ad-field"><label for="m-start">Beginn</label><input id="m-start" type="time" name="start" required value="${esc(ctx.practice.formatTime(record.startMin))}"></div>
            </div>
            <button class="ad-btn ad-btn-primary" type="submit">Verschieben &amp; Patient:in informieren</button>
          </form>
        </section>`
      : ''
    const cancelForm = active
      ? `<section class="ad-card"><h2>Termin absagen</h2>
          <form method="post" action="/admin/termine/${esc(record.id)}/stornieren">
            <div class="ad-field"><label for="c-reason">Grund (optional, erscheint in der E-Mail)</label><input id="c-reason" type="text" name="reason" maxlength="300" placeholder="z. B. Krankheit oder Wunsch der Patient:in"></div>
            <button class="ad-btn ad-btn-danger" type="submit">Absagen &amp; Patient:in informieren</button>
          </form>
        </section>`
      : ''
    const body = `
      <div class="ad-page-head">
        <div><h1>${esc(record.patientName)}</h1><p>${esc(shortDate(ctx.practice, record.date))} · ${esc(ctx.practice.formatTime(record.startMin))}–${esc(ctx.practice.formatTime(record.startMin + record.durationMin))} · ${esc(treatment?.nameDe ?? record.treatmentId)}</p></div>
        <div class="ad-actions"><a class="ad-btn ad-btn-outline" href="/admin/termine?view=day&date=${esc(record.date)}">← Zum Kalender</a></div>
      </div>
      <div class="ad-detail-grid">
        <div>
          <section class="ad-card">
            <div class="ad-actions" style="justify-content:space-between;margin-bottom:.6rem"><h2 style="margin:0">Termindetails</h2>${statusBadge(record.status)}</div>
            <dl class="ad-dl">
              <dt>Referenz</dt><dd>${esc(record.reference)}</dd>
              <dt>Leistung</dt><dd>${esc(treatment?.nameDe ?? record.treatmentId)} (${String(record.durationMin)} Min.)</dd>
              <dt>Therapeut:in</dt><dd>${esc(practitioner?.name ?? record.practitionerId)}</dd>
              <dt>Datum &amp; Zeit</dt><dd>${esc(shortDate(ctx.practice, record.date))}, ${esc(ctx.practice.formatTime(record.startMin))}–${esc(ctx.practice.formatTime(record.startMin + record.durationMin))}</dd>
              <dt>Patient:in</dt><dd>${esc(record.patientName)} · ${record.isNewPatient ? 'neu' : 'bereits bei uns'}</dd>
              <dt>Telefon</dt><dd><a href="tel:${esc(record.patientPhone.replace(/[^+0-9]/g, ''))}">${esc(record.patientPhone)}</a></dd>
              <dt>E-Mail</dt><dd><a href="mailto:${esc(record.patientEmail)}">${esc(record.patientEmail)}</a></dd>
              ${record.visitStreet === '' ? '' : `<dt>Hausbesuch</dt><dd>${esc(record.visitStreet)}, ${esc(record.visitZip)} ${esc(record.visitCity)}</dd>`}
              ${seriesItem === undefined ? '' : `<dt>Serie</dt><dd><code>${esc(seriesItem.code)}</code> · ${String(seriesItem.remainingSessions)} von ${String(seriesItem.totalSessions)} Einheiten übrig (${String(seriesItem.countedSessions)} belegt)${seriesItem.prescription === undefined ? '' : ` · <a href="/admin/serien/verordnung/${esc(seriesItem.prescription.id)}">Verordnung öffnen</a>`}</dd>`}
              <dt>Nachricht</dt><dd>${record.note === '' ? '–' : esc(record.note)}</dd>
              <dt>Quelle</dt><dd>${record.source === 'staff' ? 'Praxis' : 'Online'}</dd>
              <dt>Einwilligung</dt><dd>${esc(record.gdprConsentAt)}</dd>
              ${record.holdExpiresAt === null ? '' : `<dt>Reserviert bis</dt><dd>${esc(record.holdExpiresAt)}</dd>`}
            </dl>
            ${actions.length === 0 ? '' : `<div class="ad-actions" style="margin-top:1rem">${actions.join('')}</div>`}
          </section>
          ${moveForm}
          ${cancelForm}
        </div>
        <div>
          <section class="ad-card">
            <h2>Verlauf</h2>
            <ul class="ad-events">${events.map((event) => `<li><time>${esc(event.at.replace('T', ' ').slice(0, 16))}</time><span>${esc(eventLabel[event.kind] ?? event.kind)}${event.detail === '' ? '' : ` · ${esc(event.detail)}`}<small style="display:block;color:var(--muted)">${esc(event.actor)}</small></span></li>`).join('')}</ul>
          </section>
        </div>
      </div>`
    return c.html(render(c, record.patientName, 'termine', body))
  })

  const action = (path: string, handler: (c: RouteContext<AdminEnv>, record: Booking, actor: string) => Promise<string>): void => {
    app.post(`/termine/:id/${path}`, shell.guard(), async (c) => {
      const id = c.req.param('id') ?? ''
      const record = await booking.get(id)
      if (record === undefined) return shell.redirect(c, shell.urlWithNotice('/admin/termine', 'error', 'Dieser Termin existiert nicht.'), 303)
      const actor = `staff:${c.get('user').email}`
      try {
        const message = await handler(c, record, actor)
        return shell.redirect(c, shell.urlWithNotice(`/admin/termine/${record.id}`, 'ok', message), 303)
      } catch (error) {
        if (error instanceof BookingError) return shell.redirect(c, shell.urlWithNotice(`/admin/termine/${record.id}`, 'error', error.message), 303)
        throw error
      }
    })
  }

  action('annehmen', async (_c, record, actor) => {
    await booking.accept(record.id, actor, { baseUrl: shell.baseUrl(_c.req.raw) })
    return 'Anfrage bestätigt. Die Patient:in hat eine Bestätigungs-E-Mail erhalten.'
  })

  action('stornieren', async (c, record, actor) => {
    const form = await c.req.parseBody()
    await booking.cancel(record.id, actor, { reason: formText(form, 'reason'), baseUrl: shell.baseUrl(c.req.raw) })
    return 'Termin abgesagt. Die Patient:in hat eine Absage-E-Mail erhalten.'
  })

  action('abschliessen', async (_c, record, actor) => {
    await booking.complete(record.id, actor)
    return 'Termin als abgeschlossen markiert.'
  })

  action('nicht-erschienen', async (_c, record, actor) => {
    await booking.noShow(record.id, actor)
    return 'Termin als nicht erschienen markiert.'
  })

  app.post('/termine/:id/verschieben', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const record = await booking.get(id)
    if (record === undefined) return shell.redirect(c, shell.urlWithNotice('/admin/termine', 'error', 'Dieser Termin existiert nicht.'), 303)
    const form = await c.req.parseBody()
    const date = formText(form, 'date')
    const startMin = practice.parseTime(formText(form, 'start'))
    const treatmentId = formText(form, 'treatmentId') || record.treatmentId
    const practitionerId = formText(form, 'practitionerId') || record.practitionerId
    const actor = `staff:${c.get('user').email}`
    if (startMin === undefined || !practice.isValidDate(date)) {
      return shell.redirect(c, shell.urlWithNotice(`/admin/termine/${record.id}`, 'error', 'Bitte ein gültiges Datum und eine Uhrzeit (HH:MM) wählen.'), 303)
    }
    try {
      await booking.move(record.id, { date, startMin, treatmentId, practitionerId }, actor, { baseUrl: shell.baseUrl(c.req.raw) })
      return shell.redirect(c, shell.urlWithNotice(`/admin/termine/${record.id}`, 'ok', 'Termin verschoben. Die Patient:in hat eine E-Mail erhalten.'), 303)
    } catch (error) {
      if (error instanceof BookingError) return shell.redirect(c, shell.urlWithNotice(`/admin/termine/${record.id}`, 'error', error.message), 303)
      throw error
    }
  })

  ctx.router.route('/admin', app)
}
