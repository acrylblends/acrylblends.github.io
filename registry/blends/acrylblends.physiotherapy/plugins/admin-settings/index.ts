/** Settings admin: practice facts and legal fields, booking rules (lead time, horizon, slot step, hold hours, auto-accept, reminder) and team accounts. */
import type { Context } from '@deepseek-ai/cordis'
import type { Context as RouteContext } from '@acryldev/blends'
import type { AdminEnv } from '../admin/index.ts'
import type {} from '../admin/index.ts'
import type {} from '../auth/index.ts'
import type { PracticeInfo } from '../practice/index.ts'
import type {} from '../series/index.ts'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
}

function formList(form: Record<string, unknown>, key: string): string[] {
  const value = form[key]
  if (typeof value === 'string') return value === '' ? [] : [value]
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string' && item !== '')
  return []
}

const PRACTICE_FIELDS: readonly { field: keyof PracticeInfo; label: string; hint?: string }[] = [
  { field: 'name', label: 'Praxisname' },
  { field: 'legalName', label: 'Rechtlicher Name' },
  { field: 'owner', label: 'Inhaber:in' },
  { field: 'street', label: 'Straße' },
  { field: 'zip', label: 'PLZ' },
  { field: 'city', label: 'Ort' },
  { field: 'country', label: 'Land' },
  { field: 'phone', label: 'Telefon' },
  { field: 'emergencyPhone', label: 'Notfallnummer' },
  { field: 'emergencyService', label: 'Notdienst (Bezeichnung)' },
  { field: 'email', label: 'E-Mail' },
  { field: 'website', label: 'Website (öffentliche Adresse)', hint: 'Für Links in E-Mails, wenn PUBLIC_ORIGIN nicht gesetzt ist.' },
  { field: 'uid', label: 'UID-Nummer (Impressum)' },
  { field: 'professionalTitle', label: 'Berufsbezeichnung (Impressum)' },
  { field: 'chamber', label: 'Kammer (Impressum)' },
  { field: 'professionalLaw', label: 'Berufsrechtliche Vorschriften (Impressum)' },
  { field: 'supervisoryAuthority', label: 'Aufsichtsbehörde (Impressum)' },
  { field: 'mapLat', label: 'Karte: Breitengrad' },
  { field: 'mapLng', label: 'Karte: Längengrad' },
]

export const name = 'admin-settings'
export const inject = ['router', 'adminShell', 'practice', 'auth', 'booking', 'series']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const practice = ctx.practice
  const auth = ctx.auth
  const booking = ctx.booking
  const series = ctx.series
  const app = shell.createApp()

  const render = (c: RouteContext<AdminEnv>, title: string, body: string, notice?: Parameters<typeof shell.layout>[0]['notice']) =>
    shell.layout({ request: c.req.raw, title, active: 'einstellungen', user: c.get('user'), body, notice: notice ?? shell.noticeFrom(c.req.raw) })

  interface PractitionerValues {
    name: string
    title: string
    roleDe: string
    roleEn: string
    specialtyDe: string
    specialtyEn: string
    bioDe: string
    bioEn: string
    treatmentIds: string[]
    sort: string
    active: boolean
  }

  const valuesFromForm = (form: Record<string, unknown>): PractitionerValues => ({
    name: formText(form, 'name'),
    title: formText(form, 'title'),
    roleDe: formText(form, 'roleDe'),
    roleEn: formText(form, 'roleEn'),
    specialtyDe: formText(form, 'specialtyDe'),
    specialtyEn: formText(form, 'specialtyEn'),
    bioDe: formText(form, 'bioDe'),
    bioEn: formText(form, 'bioEn'),
    treatmentIds: formList(form, 'treatmentIds'),
    sort: formText(form, 'sort') || '0',
    active: formText(form, 'active') !== '',
  })

  const valuesFromPractitioner = (item: Awaited<ReturnType<typeof practice.practitioner>>): PractitionerValues => ({
    name: item!.name,
    title: item!.title,
    roleDe: item!.roleDe,
    roleEn: item!.roleEn,
    specialtyDe: item!.specialtyDe,
    specialtyEn: item!.specialtyEn,
    bioDe: item!.bioDe,
    bioEn: item!.bioEn,
    treatmentIds: [...item!.treatmentIds],
    sort: String(item!.sort),
    active: item!.active,
  })

  const practitionerFormHtml = async (id: string | undefined, v: PractitionerValues, error = ''): Promise<string> => {
    const treatments = await practice.treatments()
    const isNew = id === undefined
    const action = isNew ? '/admin/einstellungen/behandler/neu' : `/admin/einstellungen/behandler/${esc(id)}`
    const scheduleLink = isNew ? '' : `<a class="ad-btn ad-btn-outline" href="/admin/zeiten/mitarbeiter/${esc(id)}">Arbeitszeiten</a>`
    return `
      <div class="ad-page-head"><div><h1>${isNew ? 'Neue:r Therapeut:in' : esc(v.name)}</h1><p>Profil auf der Team-Seite und was diese Person behandeln darf.${isNew ? ' Nach dem Anlegen legen Sie unter Arbeitszeiten fest, wann die Person arbeitet.' : ''}</p></div><div class="ad-actions">${scheduleLink}<a class="ad-btn ad-btn-outline" href="/admin/einstellungen">← Einstellungen</a></div></div>
      ${error === '' ? '' : `<div class="ad-notice ad-notice-error" role="alert">${esc(error)}</div>`}
      <form method="post" action="${action}" class="ad-card">
        <div class="ad-grid ad-grid-2">
          <div class="ad-field"><label for="pr-name">Name</label><input id="pr-name" type="text" name="name" required maxlength="120" value="${esc(v.name)}"></div>
          <div class="ad-field"><label for="pr-title">Titel (z. B. Physiotherapeutin)</label><input id="pr-title" type="text" name="title" maxlength="120" value="${esc(v.title)}"></div>
          <div class="ad-field"><label for="pr-role-de">Rolle (Deutsch)</label><input id="pr-role-de" type="text" name="roleDe" maxlength="200" value="${esc(v.roleDe)}"></div>
          <div class="ad-field"><label for="pr-role-en">Role (English)</label><input id="pr-role-en" type="text" name="roleEn" maxlength="200" value="${esc(v.roleEn)}"></div>
        </div>
        <div class="ad-grid ad-grid-2">
          <div class="ad-field"><label for="pr-spec-de">Spezialisierungen (Deutsch)</label><input id="pr-spec-de" type="text" name="specialtyDe" maxlength="300" value="${esc(v.specialtyDe)}"></div>
          <div class="ad-field"><label for="pr-spec-en">Specialisations (English)</label><input id="pr-spec-en" type="text" name="specialtyEn" maxlength="300" value="${esc(v.specialtyEn)}"></div>
        </div>
        <div class="ad-grid ad-grid-2">
          <div class="ad-field"><label for="pr-bio-de">Lebenslauf (Deutsch)</label><textarea id="pr-bio-de" name="bioDe" rows="4" maxlength="4000">${esc(v.bioDe)}</textarea></div>
          <div class="ad-field"><label for="pr-bio-en">Biography (English)</label><textarea id="pr-bio-en" name="bioEn" rows="4" maxlength="4000">${esc(v.bioEn)}</textarea></div>
        </div>
        <fieldset style="border:0;padding:0;margin:0 0 1rem"><legend style="font-weight:600;font-size:.86rem;margin-bottom:.35rem">Darf behandeln (nichts angekreuzt = alle Leistungen)</legend><div class="ad-grid ad-grid-3">${treatments.filter((item) => item.active).map((item) => `<label class="ad-check"><input type="checkbox" name="treatmentIds" value="${esc(item.id)}"${v.treatmentIds.includes(item.id) ? ' checked' : ''}><span>${esc(item.nameDe)}</span></label>`).join('')}</div></fieldset>
        <div class="ad-form-row" style="margin-bottom:1rem">
          <div class="ad-field" style="max-width:180px"><label for="pr-sort">Reihenfolge</label><input id="pr-sort" type="number" name="sort" value="${esc(v.sort)}"></div>
          <label class="ad-check"><input type="checkbox" name="active" value="1"${v.active ? ' checked' : ''}><span>Aktiv (auf der Website und bei der Online-Buchung sichtbar)</span></label>
        </div>
        <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">${isNew ? 'Profil anlegen' : 'Profil speichern'}</button><a class="ad-btn ad-btn-outline" href="/admin/einstellungen">Abbrechen</a></div>
      </form>`
  }

  const practitionerForm = async (id: string, values?: PractitionerValues, error = ''): Promise<string | undefined> => {
    const existing = await practice.practitioner(id)
    if (existing === undefined) return undefined
    return practitionerFormHtml(id, values ?? valuesFromPractitioner(existing), error)
  }

  app.get('/einstellungen/behandler/neu', shell.guard(), async (c) => {
    const practitioners = await practice.practitioners()
    const nextSort = practitioners.reduce((max, item) => Math.max(max, item.sort), 0) + 1
    const html = await practitionerFormHtml(undefined, { name: '', title: '', roleDe: '', roleEn: '', specialtyDe: '', specialtyEn: '', bioDe: '', bioEn: '', treatmentIds: [], sort: String(nextSort), active: true })
    return c.html(render(c, 'Neue:r Therapeut:in', html))
  })

  app.post('/einstellungen/behandler/neu', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const values = valuesFromForm(form)
    try {
      const sort = Number(values.sort)
      if (!Number.isInteger(sort)) throw new Error('Die Reihenfolge muss eine ganze Zahl sein.')
      const created = await practice.createPractitioner({
        name: values.name,
        title: values.title,
        roleDe: values.roleDe,
        roleEn: values.roleEn,
        specialtyDe: values.specialtyDe,
        specialtyEn: values.specialtyEn,
        bioDe: values.bioDe,
        bioEn: values.bioEn,
        treatmentIds: values.treatmentIds,
        sort,
        active: values.active,
      })
      return shell.redirect(c, shell.urlWithNotice(`/admin/einstellungen/behandler/${created.id}`, 'ok', 'Profil angelegt. Legen Sie jetzt unter Arbeitszeiten fest, wann diese Person arbeitet.'))
    } catch (error) {
      const html = await practitionerFormHtml(undefined, values, error instanceof Error ? error.message : 'Anlegen fehlgeschlagen.')
      return c.html(render(c, 'Neue:r Therapeut:in', html, null), 400)
    }
  })

  app.get('/einstellungen/behandler/:id', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const html = await practitionerForm(id)
    if (html === undefined) return c.html(render(c, 'Therapeut:in', `<div class="ad-card ad-locked"><h1>Nicht gefunden</h1><a class="ad-btn ad-btn-primary" href="/admin/einstellungen">Zurück</a></div>`, null), 404)
    return c.html(render(c, 'Therapeut:in', html))
  })

  app.post('/einstellungen/behandler/:id', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const form = await c.req.parseBody()
    const values = valuesFromForm(form)
    try {
      const sort = Number(values.sort)
      if (!Number.isInteger(sort)) throw new Error('Die Reihenfolge muss eine ganze Zahl sein.')
      await practice.savePractitioner({
        id,
        name: values.name,
        title: values.title,
        roleDe: values.roleDe,
        roleEn: values.roleEn,
        specialtyDe: values.specialtyDe,
        specialtyEn: values.specialtyEn,
        bioDe: values.bioDe,
        bioEn: values.bioEn,
        treatmentIds: values.treatmentIds,
        sort,
        active: values.active,
      })
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'ok', 'Profil gespeichert. Änderungen gelten sofort auf der Website und bei der Online-Buchung.'))
    } catch (error) {
      const html = await practitionerForm(id, values, error instanceof Error ? error.message : 'Speichern fehlgeschlagen.')
      if (html === undefined) return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'error', 'Diese:r Therapeut:in existiert nicht.'))
      return c.html(render(c, 'Therapeut:in', html, null), 400)
    }
  })

  app.get('/einstellungen', shell.guard(), async (c) => {
    const [info, booking, users, practitioners] = await Promise.all([practice.info(), practice.bookingSettings(), auth.listUsers(), practice.practitioners()])
    const practiceInputs = PRACTICE_FIELDS.map(
      (item) => `<div class="ad-field"><label for="p-${item.field}">${esc(item.label)}</label><input id="p-${item.field}" type="text" name="${item.field}" maxlength="300" value="${esc(info[item.field])}">${item.hint === undefined ? '' : `<span class="ad-hint">${esc(item.hint)}</span>`}</div>`,
    ).join('')
    const practitionerRows = practitioners
      .map((item) => `<tr><td><strong>${esc(item.name)}</strong><small>${esc(item.roleDe)}${item.specialtyDe === '' ? '' : ` · ${esc(item.specialtyDe)}`}</small></td><td>${item.treatmentIds.length === 0 ? 'Alle Leistungen' : esc(item.treatmentIds.join(', '))}</td><td>${String(item.sort)}</td><td>${item.active ? '<span class="ad-badge ad-badge-confirmed">Aktiv</span>' : '<span class="ad-badge">Inaktiv</span>'}</td><td><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/einstellungen/behandler/${esc(item.id)}">Bearbeiten</a></td></tr>`)
      .join('')
    const userRows = users
      .map((user) => `<tr><td><strong>${esc(user.name === '' ? user.email : user.name)}</strong><small>${esc(user.email)}</small></td><td>${user.role === 'admin' ? 'Administrator' : 'Team'}</td><td>${esc(user.createdAt.slice(0, 10))}</td></tr>`)
      .join('')
    const body = `
      <div class="ad-page-head"><div><h1>Einstellungen</h1><p>Praxisdaten, Therapeut:innen, rechtliche Angaben, Buchungsregeln und Team-Konten. Änderungen gelten sofort.</p></div></div>
      <section class="ad-card">
        <h2>Praxis &amp; Impressum</h2>
        <p style="color:var(--muted)">Diese Angaben erscheinen auf der Website, im Impressum, in der Datenschutzerklärung und in E-Mails.</p>
        <form method="post" action="/admin/einstellungen/praxis">
          <div class="ad-grid ad-grid-2">${practiceInputs}</div>
          <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">Praxisangaben speichern</button></div>
        </form>
      </section>
      <section class="ad-card">
        <div class="ad-actions" style="justify-content:space-between;margin-bottom:.6rem"><h2 style="margin:0">Therapeut:innen</h2><a class="ad-btn ad-btn-primary ad-btn-sm" href="/admin/einstellungen/behandler/neu">＋ Neue:r Therapeut:in</a></div>
        <p style="color:var(--muted)">Die Profile auf der Team-Seite und ihre erlaubten Leistungen. Die Demo-Profile werden für die Praxis umbenannt oder inaktiv geschaltet; weitere Personen legen Sie mit "Neue:r Therapeut:in" an und tragen danach unter Zeiten &amp; Sperren ihre Arbeitszeiten ein.</p>
        <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Person</th><th>Leistungen</th><th>Sort</th><th>Status</th><th></th></tr></thead><tbody>${practitionerRows}</tbody></table></div>
      </section>
      <section class="ad-card">
        <h2>Online-Buchung</h2>
        <form method="post" action="/admin/einstellungen/buchung">
          <div class="ad-grid ad-grid-3">
            <div class="ad-field"><label for="b-lead">Vorlaufzeit in Minuten</label><input id="b-lead" type="number" name="leadTimeMinutes" min="0" max="10080" value="${String(booking.leadTimeMinutes)}"><span class="ad-hint">So kurzfristig vor jetzt kann online niemand buchen.</span></div>
            <div class="ad-field"><label for="b-max">Buchbar bis Tage im Voraus</label><input id="b-max" type="number" name="maxDaysAhead" min="1" max="365" value="${String(booking.maxDaysAhead)}"></div>
            <div class="ad-field"><label for="b-step">Raster in Minuten</label><input id="b-step" type="number" name="slotStepMinutes" min="5" max="120" value="${String(booking.slotStepMinutes)}"><span class="ad-hint">Abstand zwischen angebotenen Terminen.</span></div>
            <div class="ad-field"><label for="b-hold">Reservierung offener Anfragen in Stunden</label><input id="b-hold" type="number" name="holdHours" min="1" max="336" value="${String(booking.holdHours)}"><span class="ad-hint">Danach wird die Anfrage automatisch freigegeben und die Patient:in informiert.</span></div>
            <div class="ad-field"><label for="b-remind">Erinnerung Tage vorher</label><input id="b-remind" type="number" name="reminderDaysBefore" min="1" max="7" value="${String(booking.reminderDaysBefore)}"></div>
            <div class="ad-field"><label class="ad-check"><input type="checkbox" name="autoAccept" value="1"${booking.autoAccept ? ' checked' : ''}><span>Anfragen automatisch bestätigen (ohne Prüfung durch das Team)</span></label></div>
          </div>
          <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">Buchungsregeln speichern</button></div>
        </form>
      </section>
      <section class="ad-card">
        <h2>Team</h2>
        <div class="ad-table-wrap" style="margin-bottom:1rem"><table class="ad-table"><thead><tr><th>Person</th><th>Rolle</th><th>Angelegt</th></tr></thead><tbody>${userRows}</tbody></table></div>
        <form method="post" action="/admin/einstellungen/team" class="ad-form-row">
          <div class="ad-field"><label for="u-name">Name</label><input id="u-name" type="text" name="name" maxlength="100"></div>
          <div class="ad-field"><label for="u-email">E-Mail</label><input id="u-email" type="email" name="email" required></div>
          <div class="ad-field"><label for="u-password">Passwort (mindestens 8 Zeichen)</label><input id="u-password" type="password" name="password" required minlength="8" autocomplete="new-password"></div>
          <div class="ad-field"><label for="u-role">Rolle</label><select id="u-role" name="role"><option value="staff">Team</option><option value="admin">Administrator</option></select></div>
          <div><button class="ad-btn ad-btn-outline" type="submit">Konto anlegen</button></div>
        </form>
      </section>
      <section class="ad-card">
        <h2>Demo-Daten</h2>
        <p style="color:var(--muted)">Das Startpaket legt einige fiktive Demo-Termine, Demo-Anfragen und eine Demo-Serie mit Verordnung auf den nächsten offenen Tagen an. Für den Echtbetrieb entfernen Sie diese Termine, bevor echte Patient:innen buchen. Echte Termine, Leistungen, Zeiten und Inhalte bleiben unberührt; es werden keine E-Mails verschickt.</p>
        <form method="post" action="/admin/einstellungen/demo-termine/entfernen"><button class="ad-btn ad-btn-outline" type="submit">Demo-Daten entfernen</button></form>
      </section>`
    return c.html(render(c, 'Einstellungen', body))
  })

  app.post('/einstellungen/demo-termine/entfernen', shell.guard(), async (c) => {
    const removed = await booking.deleteDemoBookings()
    const removedSeries = await series.deleteDemoSeries()
    return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'ok', removed === 0 && removedSeries === 0 ? 'Keine Demo-Daten mehr vorhanden.' : `${String(removed)} Demo-Termine und ${String(removedSeries)} Demo-Serien entfernt.`))
  })

  app.post('/einstellungen/praxis', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const patch: Record<string, string> = {}
    for (const item of PRACTICE_FIELDS) {
      if (Object.hasOwn(form, item.field)) patch[item.field] = formText(form, item.field)
    }
    try {
      await practice.saveInfo(patch as Partial<PracticeInfo>)
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'ok', 'Praxisangaben gespeichert.'))
    } catch (error) {
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'error', error instanceof Error ? error.message : 'Speichern fehlgeschlagen.'))
    }
  })

  app.post('/einstellungen/buchung', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    try {
      await practice.saveBookingSettings({
        leadTimeMinutes: Number(formText(form, 'leadTimeMinutes')),
        maxDaysAhead: Number(formText(form, 'maxDaysAhead')),
        slotStepMinutes: Number(formText(form, 'slotStepMinutes')),
        holdHours: Number(formText(form, 'holdHours')),
        reminderDaysBefore: Number(formText(form, 'reminderDaysBefore')),
        autoAccept: formText(form, 'autoAccept') !== '',
      })
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'ok', 'Buchungsregeln gespeichert.'))
    } catch (error) {
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'error', error instanceof Error ? error.message : 'Speichern fehlgeschlagen.'))
    }
  })

  app.post('/einstellungen/team', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    try {
      const user = await auth.createUser({
        email: formText(form, 'email'),
        password: formText(form, 'password'),
        name: formText(form, 'name'),
        role: formText(form, 'role') === 'admin' ? 'admin' : 'staff',
      })
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'ok', `Konto für ${user.email} angelegt.`))
    } catch (error) {
      return shell.redirect(c, shell.urlWithNotice('/admin/einstellungen', 'error', error instanceof Error ? error.message : 'Konto konnte nicht angelegt werden.'))
    }
  })

  ctx.router.route('/admin', app)
}
