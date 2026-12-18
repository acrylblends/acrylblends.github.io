/** Settings admin: practice facts and legal fields, booking rules (lead time, horizon, slot step, hold hours, auto-accept, reminder) and team accounts. */
import type { Context } from '@deepseek-ai/cordis'
import type { Context as RouteContext } from '@acryldev/blends'
import type { AdminEnv } from '../admin/index.ts'
import type {} from '../admin/index.ts'
import type {} from '../auth/index.ts'
import type { PracticeInfo } from '../practice/index.ts'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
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
  { field: 'website', label: 'Website (öffentliche Adresse, für Links in E-Mails, wenn PUBLIC_ORIGIN nicht gesetzt ist)' },
  { field: 'uid', label: 'UID-Nummer (Impressum)' },
  { field: 'professionalTitle', label: 'Berufsbezeichnung (Impressum)' },
  { field: 'chamber', label: 'Kammer (Impressum)' },
  { field: 'professionalLaw', label: 'Berufsrechtliche Vorschriften (Impressum)' },
  { field: 'supervisoryAuthority', label: 'Aufsichtsbehörde (Impressum)' },
  { field: 'mapLat', label: 'Karte: Breitengrad' },
  { field: 'mapLng', label: 'Karte: Längengrad' },
]

export const name = 'admin-settings'
export const inject = ['router', 'adminShell', 'practice', 'auth']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const practice = ctx.practice
  const auth = ctx.auth
  const app = shell.createApp()

  const render = (c: RouteContext<AdminEnv>, title: string, body: string, notice?: Parameters<typeof shell.layout>[0]['notice']) =>
    shell.layout({ request: c.req.raw, title, active: 'einstellungen', user: c.get('user'), body, notice: notice ?? shell.noticeFrom(c.req.raw) })

  app.get('/einstellungen', shell.guard(), async (c) => {
    const [info, booking, users] = await Promise.all([practice.info(), practice.bookingSettings(), auth.listUsers()])
    const practiceInputs = PRACTICE_FIELDS.map(
      (item) => `<div class="ad-field"><label for="p-${item.field}">${esc(item.label)}</label><input id="p-${item.field}" type="text" name="${item.field}" maxlength="300" value="${esc(info[item.field])}"></div>`,
    ).join('')
    const userRows = users
      .map((user) => `<tr><td><strong>${esc(user.name === '' ? user.email : user.name)}</strong><small>${esc(user.email)}</small></td><td>${user.role === 'admin' ? 'Administrator' : 'Team'}</td><td>${esc(user.createdAt.slice(0, 10))}</td></tr>`)
      .join('')
    const body = `
      <div class="ad-page-head"><div><h1>Einstellungen</h1><p>Praxisdaten, rechtliche Angaben, Buchungsregeln und Team-Konten. Änderungen gelten sofort.</p></div></div>
      <section class="ad-card">
        <h2>Praxis &amp; Impressum</h2>
        <p style="color:var(--muted)">Diese Angaben erscheinen auf der Website, im Impressum, in der Datenschutzerklärung und in E-Mails.</p>
        <form method="post" action="/admin/einstellungen/praxis">
          <div class="ad-grid ad-grid-2">${practiceInputs}</div>
          <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">Praxisangaben speichern</button></div>
        </form>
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
      </section>`
    return c.html(render(c, 'Einstellungen', body))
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
