/** Schedule admin: opening hours, closures and holidays, blocked times, and each practitioner's working hours and breaks. */
import type { Context } from '@deepseek-ai/cordis'
import type { Context as RouteContext } from '@acryldev/blends'
import type { AdminEnv, AdminNotice } from '../admin/index.ts'
import { PracticeError } from '../practice/index.ts'
import type {} from '../admin/index.ts'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
}

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const

export const name = 'admin-schedule'
export const inject = ['router', 'adminShell', 'practice']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const practice = ctx.practice
  const app = shell.createApp()

  const render = (c: RouteContext<AdminEnv>, title: string, active: string, body: string, notice?: AdminNotice | null): string =>
    shell.layout({ request: c.req.raw, title, active, user: c.get('user'), body, notice: notice ?? shell.noticeFrom(c.req.raw) })

  app.get('/zeiten', shell.guard(), async (c) => {
    const [opening, practitioners, schedules, breaks, closures, blocks] = await Promise.all([
      practice.openingHours(),
      practice.practitioners(),
      practice.schedules(),
      practice.breaks(),
      practice.closures(),
      practice.blocks(),
    ])
    const windowsFor = (weekday: number, practitionerId?: string) =>
      (practitionerId === undefined ? opening : schedules.filter((row) => row.practitionerId === practitionerId))
        .filter((row) => row.weekday === weekday)
        .map((row) => ({ startMin: row.startMin, endMin: row.endMin }))
        .sort((a, b) => a.startMin - b.startMin)
    const timeInput = (name: string, value: number | undefined, label: string) =>
      `<input type="time" name="${name}" aria-label="${esc(label)}" value="${value === undefined ? '' : practice.formatTime(value)}" step="300">`
    const openingRows = DAYS.map((weekday) => {
      const windows = windowsFor(weekday)
      const first = windows[0]
      const second = windows[1]
      const dayName = practice.weekdayLabel(weekday, 'de')
      return `<div class="ad-day-name">${esc(dayName)}</div>
        <div class="ad-window">${timeInput(`open-${weekday}-0-start`, first?.startMin, `${dayName} Vormittag Beginn`)}<span>–</span>${timeInput(`open-${weekday}-0-end`, first?.endMin, `${dayName} Vormittag Ende`)}</div>
        <div class="ad-window">${timeInput(`open-${weekday}-1-start`, second?.startMin, `${dayName} Nachmittag Beginn`)}<span>–</span>${timeInput(`open-${weekday}-1-end`, second?.endMin, `${dayName} Nachmittag Ende`)}</div>`
    }).join('')
    const breaksCount = (id: string) => breaks.filter((item) => item.practitionerId === id).length
    const practitionerRows = practitioners
      .map((item) => {
        const windows = schedules
          .filter((row) => row.practitionerId === item.id)
          .map((row) => `${practice.weekdayLabel(row.weekday, 'de').slice(0, 2)} ${practice.formatTime(row.startMin)}–${practice.formatTime(row.endMin)}`)
        const unique = [...new Set(windows)]
        return `<tr><td><strong>${esc(item.name)}</strong><small>${esc(item.roleDe)}</small></td><td>${unique.length === 0 ? '<span style="color:var(--muted)">Keine Arbeitszeiten</span>' : esc(unique.join(' · '))}<small>${String(breaksCount(item.id))} Pause(n)</small></td><td><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/zeiten/mitarbeiter/${esc(item.id)}">Bearbeiten</a></td></tr>`
      })
      .join('')
    const closureRows = closures.length === 0
      ? '<tr><td colspan="4" class="ad-empty">Keine Sperren eingetragen.</td></tr>'
      : closures.map((item) => `<tr><td><strong>${esc(item.dateFrom === item.dateTo ? item.dateFrom : `${item.dateFrom} – ${item.dateTo}`)}</strong></td><td>${esc(item.label)}</td><td style="text-align:right"><form method="post" action="/admin/zeiten/sperren/${String(item.id)}/loeschen" class="ad-inline-form"><button class="ad-btn ad-btn-outline ad-btn-sm" type="submit">Entfernen</button></form></td></tr>`).join('')
    const practitionerName = (id: string | null) => (id === null ? 'Ganze Praxis' : practitioners.find((item) => item.id === id)?.name ?? id)
    const blockRows = blocks.length === 0
      ? '<tr><td colspan="5" class="ad-empty">Keine Sperren bei einzelnen Behandler:innen oder der ganzen Praxis.</td></tr>'
      : blocks.map((item) => `<tr><td><strong>${esc(item.date)}</strong></td><td>${esc(practice.formatTime(item.startMin))}–${esc(practice.formatTime(item.endMin))}</td><td>${esc(practitionerName(item.practitionerId))}</td><td>${esc(item.reason)}</td><td><form method="post" action="/admin/zeiten/blocks/${String(item.id)}/loeschen" class="ad-inline-form"><button class="ad-btn ad-btn-outline ad-btn-sm" type="submit">Entfernen</button></form></td></tr>`).join('')
    const today = practice.today()
    const body = `
      <div class="ad-page-head"><div><h1>Zeiten &amp; Sperren</h1><p>Ordinationszeiten, Urlaub und Feiertage, Arbeitszeiten mit Pausen und gesperrte Zeiten. Änderungen gelten sofort für die Online-Buchung.</p></div></div>

      <section class="ad-card">
        <h2>Ordinationszeiten</h2>
        <p style="color:var(--muted)">Zwei Zeitfenster pro Tag (Vormittag und Nachmittag). Leer lassen, wenn die Praxis geschlossen ist.</p>
        <form method="post" action="/admin/zeiten/oeffnungszeiten">
          <div class="ad-week-grid">${openingRows}</div>
          <div class="ad-actions" style="margin-top:1rem"><button class="ad-btn ad-btn-primary" type="submit">Ordinationszeiten speichern</button></div>
        </form>
      </section>

      <section class="ad-card">
        <h2>Arbeitszeiten &amp; Pausen</h2>
        <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Behandler:in</th><th>Arbeitszeiten</th><th></th></tr></thead><tbody>${practitionerRows}</tbody></table></div>
      </section>

      <section class="ad-card">
        <h2>Urlaub, Feiertage &amp; Schließtage</h2>
        <div class="ad-table-wrap" style="margin-bottom:1rem"><table class="ad-table"><thead><tr><th>Zeitraum</th><th>Bezeichnung</th><th></th></tr></thead><tbody>${closureRows}</tbody></table></div>
        <form method="post" action="/admin/zeiten/sperren" class="ad-form-row">
          <div class="ad-field"><label for="cl-from">Von</label><input id="cl-from" type="date" name="dateFrom" required value="${today}"></div>
          <div class="ad-field"><label for="cl-to">Bis</label><input id="cl-to" type="date" name="dateTo" required value="${today}"></div>
          <div class="ad-field" style="flex:2 1 220px"><label for="cl-label">Bezeichnung</label><input id="cl-label" type="text" name="label" maxlength="120" placeholder="z. B. Betriebsurlaub" required></div>
          <div><button class="ad-btn ad-btn-outline" type="submit">Sperre hinzufügen</button></div>
        </form>
      </section>

      <section class="ad-card">
        <h2>Gesperrte Zeiten (einzelne Tage)</h2>
        <div class="ad-table-wrap" style="margin-bottom:1rem"><table class="ad-table"><thead><tr><th>Datum</th><th>Zeit</th><th>Wer</th><th>Grund</th><th></th></tr></thead><tbody>${blockRows}</tbody></table></div>
        <form method="post" action="/admin/zeiten/blocks" class="ad-form-row">
          <div class="ad-field"><label for="b-date">Datum</label><input id="b-date" type="date" name="date" required value="${today}"></div>
          <div class="ad-field"><label for="b-start">Beginn</label><input id="b-start" type="time" name="start" required value="09:00" step="300"></div>
          <div class="ad-field"><label for="b-end">Ende</label><input id="b-end" type="time" name="end" required value="10:00" step="300"></div>
          <div class="ad-field"><label for="b-prac">Wer</label><select id="b-prac" name="practitionerId"><option value="">Ganze Praxis</option>${practitioners.map((item) => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}</select></div>
          <div class="ad-field" style="flex:2 1 200px"><label for="b-reason">Grund</label><input id="b-reason" type="text" name="reason" maxlength="120" placeholder="z. B. Fortbildung"></div>
          <div><button class="ad-btn ad-btn-outline" type="submit">Zeit sperren</button></div>
        </form>
      </section>`
    return c.html(render(c, 'Zeiten & Sperren', 'zeiten', body))
  })

  app.post('/zeiten/oeffnungszeiten', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const rows: Array<{ weekday: number; start: string; end: string }> = []
    for (const weekday of DAYS) {
      for (const index of [0, 1]) {
        const start = formText(form, `open-${weekday}-${index}-start`).trim()
        const end = formText(form, `open-${weekday}-${index}-end`).trim()
        if (start === '' && end === '') continue
        rows.push({ weekday, start, end })
      }
    }
    try {
      await practice.replaceOpeningHours(rows)
      return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'ok', 'Ordinationszeiten gespeichert.'), 303)
    } catch (error) {
      if (error instanceof PracticeError) return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'error', error.message), 303)
      throw error
    }
  })

  app.post('/zeiten/sperren', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    try {
      await practice.addClosure({ dateFrom: formText(form, 'dateFrom'), dateTo: formText(form, 'dateTo'), label: formText(form, 'label') })
      return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'ok', 'Sperre hinzugefügt.'), 303)
    } catch (error) {
      if (error instanceof PracticeError) return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'error', error.message), 303)
      throw error
    }
  })

  app.post('/zeiten/sperren/:id/loeschen', shell.guard(), async (c) => {
    const id = Number(c.req.param('id'))
    await practice.removeClosure(id)
    return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'ok', 'Sperre entfernt.'), 303)
  })

  app.post('/zeiten/blocks', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    try {
      await practice.addBlock({
        practitionerId: formText(form, 'practitionerId'),
        date: formText(form, 'date'),
        start: formText(form, 'start'),
        end: formText(form, 'end'),
        reason: formText(form, 'reason'),
      })
      return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'ok', 'Zeit gesperrt.'), 303)
    } catch (error) {
      if (error instanceof PracticeError) return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'error', error.message), 303)
      throw error
    }
  })

  app.post('/zeiten/blocks/:id/loeschen', shell.guard(), async (c) => {
    const id = Number(c.req.param('id'))
    await practice.removeBlock(id)
    return shell.redirect(c, shell.urlWithNotice('/admin/zeiten', 'ok', 'Sperre entfernt.'), 303)
  })

  const scheduleEditor = async (
    c: RouteContext<AdminEnv>,
    practitionerId: string,
    values?: { windows: Map<number, { start: string; end: string }>; breaks: Map<string, { start: string; end: string; label: string }> },
    error = '',
  ): Promise<Response> => {
    const practitioner = await practice.practitioner(practitionerId)
    if (practitioner === undefined) {
      const body = `<div class="ad-card ad-locked"><h1>Nicht gefunden</h1><a class="ad-btn ad-btn-primary" href="/admin/zeiten">Zurück</a></div>`
      return c.html(render(c, 'Arbeitszeiten', 'zeiten', body, null), 404)
    }
    const [schedules, breaks] = await Promise.all([practice.scheduleFor(practitionerId), practice.breaks()])
    const dayRows = DAYS.map((weekday) => {
      const dayName = practice.weekdayLabel(weekday, 'de')
      const windowRow = schedules.find((row) => row.weekday === weekday)
      const startValue = values === undefined ? (windowRow === undefined ? '' : practice.formatTime(windowRow.startMin)) : (values.windows.get(weekday)?.start ?? '')
      const endValue = values === undefined ? (windowRow === undefined ? '' : practice.formatTime(windowRow.endMin)) : (values.windows.get(weekday)?.end ?? '')
      const dayBreaks = breaks.filter((item) => item.practitionerId === practitionerId && item.weekday === weekday)
      const breakInputs = [0, 1]
        .map((index) => {
          const key = `${weekday}-${index}`
          const saved = dayBreaks[index]
          const start = values === undefined ? (saved === undefined ? '' : practice.formatTime(saved.startMin)) : (values.breaks.get(key)?.start ?? '')
          const end = values === undefined ? (saved === undefined ? '' : practice.formatTime(saved.endMin)) : (values.breaks.get(key)?.end ?? '')
          const label = values === undefined ? (saved?.label ?? '') : (values.breaks.get(key)?.label ?? '')
          return `<div class="ad-window"><label for="br-${key}-start">Pause ${String(index + 1)}</label><input id="br-${key}-start" type="time" name="break-${key}-start" value="${esc(start)}" step="300" aria-label="${esc(dayName)} Pause ${String(index + 1)} Beginn"><span>–</span><input type="time" name="break-${key}-end" value="${esc(end)}" step="300" aria-label="${esc(dayName)} Pause ${String(index + 1)} Ende"><input type="text" name="break-${key}-label" value="${esc(label)}" placeholder="Bezeichnung" maxlength="80" aria-label="${esc(dayName)} Pause ${String(index + 1)} Bezeichnung"></div>`
        })
        .join('')
      return `<div class="ad-day-name">${esc(dayName)}</div>
        <div>
          <div class="ad-window"><input type="time" name="sched-${weekday}-start" value="${esc(startValue)}" step="300" aria-label="${esc(dayName)} Arbeitszeit Beginn"><span>–</span><input type="time" name="sched-${weekday}-end" value="${esc(endValue)}" step="300" aria-label="${esc(dayName)} Arbeitszeit Ende"></div>
          <div class="ad-breaks" style="margin-top:.35rem">${breakInputs}</div>
        </div>`
    }).join('')
    const body = `
      <div class="ad-page-head">
        <div><h1>${esc(practitioner.name)}</h1><p>Arbeitszeiten und Pausen. Die Online-Buchung bietet nur Zeiten an, die in die Ordinationszeiten und in diese Arbeitszeit passen.</p></div>
        <div class="ad-actions"><a class="ad-btn ad-btn-outline" href="/admin/zeiten">← Alle Zeiten</a></div>
      </div>
      ${error === '' ? '' : `<div class="ad-notice ad-notice-error" role="alert">${esc(error)}</div>`}
      <form method="post" action="/admin/zeiten/mitarbeiter/${esc(practitionerId)}" class="ad-card">
        <div class="ad-week-grid" style="grid-template-columns: 100px minmax(0,1fr)">${dayRows}</div>
        <div class="ad-actions" style="margin-top:1rem"><button class="ad-btn ad-btn-primary" type="submit">Arbeitszeiten speichern</button></div>
      </form>`
    return c.html(render(c, practitioner.name, 'zeiten', body))
  }

  app.get('/zeiten/mitarbeiter/:id', shell.guard(), (c) => scheduleEditor(c, c.req.param('id') ?? ''))

  app.post('/zeiten/mitarbeiter/:id', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const form = await c.req.parseBody()
    const windows: Array<{ weekday: number; startMin: number; endMin: number }> = []
    const breaks: Array<{ weekday: number; startMin: number; endMin: number; label: string }> = []
    const keep = { windows: new Map<number, { start: string; end: string }>(), breaks: new Map<string, { start: string; end: string; label: string }>() }
    let error = ''
    for (const weekday of DAYS) {
      const dayName = practice.weekdayLabel(weekday, 'de')
      const startText = formText(form, `sched-${weekday}-start`).trim()
      const endText = formText(form, `sched-${weekday}-end`).trim()
      keep.windows.set(weekday, { start: startText, end: endText })
      if (startText === '' && endText === '') {
        // day off
      } else if (startText === '' || endText === '') {
        error = `${dayName}: Bitte Beginn und Ende angeben oder beide leer lassen.`
      } else {
        const startMin = practice.parseTime(startText)
        const endMin = practice.parseTime(endText)
        if (startMin === undefined || endMin === undefined) error = `${dayName}: Bitte Zeiten als HH:MM eingeben.`
        else if (startMin >= endMin) error = `${dayName}: Das Ende muss nach dem Beginn liegen.`
        else windows.push({ weekday, startMin, endMin })
      }
      for (const index of [0, 1]) {
        const key = `${weekday}-${index}`
        const bStart = formText(form, `break-${key}-start`).trim()
        const bEnd = formText(form, `break-${key}-end`).trim()
        const bLabel = formText(form, `break-${key}-label`).trim()
        keep.breaks.set(key, { start: bStart, end: bEnd, label: bLabel })
        if (bStart === '' && bEnd === '') continue
        if (bStart === '' || bEnd === '') {
          error = `${dayName}: Bitte bei jeder Pause Beginn und Ende angeben.`
          continue
        }
        const startMin = practice.parseTime(bStart)
        const endMin = practice.parseTime(bEnd)
        if (startMin === undefined || endMin === undefined) error = `${dayName}: Pause bitte als HH:MM eingeben.`
        else if (startMin >= endMin) error = `${dayName}: Das Ende der Pause muss nach dem Beginn liegen.`
        else breaks.push({ weekday, startMin, endMin, label: bLabel === '' ? 'Pause' : bLabel })
      }
    }
    if (error !== '') return scheduleEditor(c, id, keep, error)
    try {
      await practice.replacePractitionerSchedule(id, windows, breaks)
      return shell.redirect(c, shell.urlWithNotice(`/admin/zeiten/mitarbeiter/${id}`, 'ok', 'Arbeitszeiten gespeichert.'), 303)
    } catch (cause) {
      if (cause instanceof PracticeError) return scheduleEditor(c, id, keep, cause.message)
      throw cause
    }
  })

  ctx.router.route('/admin', app)
}
