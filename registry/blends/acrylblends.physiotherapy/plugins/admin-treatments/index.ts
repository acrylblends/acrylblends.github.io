/** Treatments admin: names and descriptions in German and English, duration, price note, online bookable, emergency-only, active and order. */
import type { Context } from '@deepseek-ai/cordis'
import type { Context as RouteContext } from '@acryldev/blends'
import type { AdminEnv } from '../admin/index.ts'
import type {} from '../admin/index.ts'
import { PracticeError, SESSION_LENGTHS, type Treatment } from '../practice/index.ts'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
}

export const name = 'admin-treatments'
export const inject = ['router', 'adminShell', 'practice']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const practice = ctx.practice
  const app = shell.createApp()

  const render = (c: RouteContext<AdminEnv>, title: string, body: string, notice?: Parameters<typeof shell.layout>[0]['notice']) =>
    shell.layout({ request: c.req.raw, title, active: 'leistungen', user: c.get('user'), body, notice: notice ?? shell.noticeFrom(c.req.raw) })

  const formHtml = (treatment: Partial<Treatment> & { id: string }, isNew: boolean, error = ''): string => `
    ${error === '' ? '' : `<div class="ad-notice ad-notice-error" role="alert">${esc(error)}</div>`}
    <form method="post" action="/admin/leistungen" class="ad-card">
      <input type="hidden" name="id" value="${esc(treatment.id)}">
      <div class="ad-grid ad-grid-2">
        <div class="ad-field"><label for="t-slug">Slug (Adresse der Leistung, z. B. prophylaxe)</label><input id="t-slug" type="text" name="slug" required maxlength="60" value="${esc(treatment.slug ?? '')}"></div>
        <div class="ad-field"><label for="t-duration">Sitzungsdauer</label><select id="t-duration" name="durationMin" required>${SESSION_LENGTHS.map((minutes) => `<option value="${String(minutes)}"${(treatment.durationMin ?? 30) === minutes ? ' selected' : ''}>${String(minutes)} Minuten</option>`).join('')}</select></div>
        <div class="ad-field"><label for="t-name-de">Name (Deutsch)</label><input id="t-name-de" type="text" name="nameDe" required maxlength="120" value="${esc(treatment.nameDe ?? '')}"></div>
        <div class="ad-field"><label for="t-name-en">Name (English)</label><input id="t-name-en" type="text" name="nameEn" required maxlength="120" value="${esc(treatment.nameEn ?? '')}"></div>
      </div>
      <div class="ad-grid ad-grid-2">
        <div class="ad-field"><label for="t-desc-de">Beschreibung (Deutsch)</label><textarea id="t-desc-de" name="descriptionDe" rows="4" maxlength="4000">${esc(treatment.descriptionDe ?? '')}</textarea></div>
        <div class="ad-field"><label for="t-desc-en">Beschreibung (English)</label><textarea id="t-desc-en" name="descriptionEn" rows="4" maxlength="4000">${esc(treatment.descriptionEn ?? '')}</textarea></div>
        <div class="ad-field"><label for="t-price-de">Kostenhinweis (Deutsch)</label><input id="t-price-de" type="text" name="priceTextDe" maxlength="200" value="${esc(treatment.priceTextDe ?? '')}"></div>
        <div class="ad-field"><label for="t-price-en">Cost note (English)</label><input id="t-price-en" type="text" name="priceTextEn" maxlength="200" value="${esc(treatment.priceTextEn ?? '')}"></div>
      </div>
      <div class="ad-form-row" style="margin-bottom:.9rem">
        <label class="ad-check"><input type="checkbox" name="bookableOnline" value="1"${treatment.bookableOnline === true ? ' checked' : ''}><span>Online buchbar</span></label>
        <label class="ad-check"><input type="checkbox" name="emergency" value="1"${treatment.emergency === true ? ' checked' : ''}><span>Nur telefonisch (Akut): zeigt die Telefonnummer statt des Formulars</span></label>
        <label class="ad-check"><input type="checkbox" name="homeVisit" value="1"${treatment.homeVisit === true ? ' checked' : ''}><span>Hausbesuch: verlangt bei der Buchung die Adresse der Patient:in</span></label>
        <label class="ad-check"><input type="checkbox" name="active" value="1"${treatment.active !== false ? ' checked' : ''}><span>Aktiv (auf der Website sichtbar)</span></label>
      </div>
      <div class="ad-field" style="max-width:180px"><label for="t-sort">Reihenfolge</label><input id="t-sort" type="number" name="sort" value="${String(treatment.sort ?? 100)}"></div>
      <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">${isNew ? 'Leistung anlegen' : 'Leistung speichern'}</button><a class="ad-btn ad-btn-outline" href="/admin/leistungen">Abbrechen</a></div>
    </form>`

  app.get('/leistungen', shell.guard(), async (c) => {
    const treatments = await practice.treatments()
    const rows = treatments
      .map(
        (item) => `<tr>
          <td><a href="/admin/leistungen/${esc(item.id)}"><strong>${esc(item.nameDe)}</strong></a><small>${esc(item.nameEn)} · <code>${esc(item.slug)}</code></small></td>
          <td>${String(item.durationMin)} Min.</td>
          <td>${esc(item.priceTextDe)}</td>
          <td>${item.emergency ? '<span class="ad-badge ad-badge-requested">Nur telefonisch</span>' : item.bookableOnline ? '<span class="ad-badge ad-badge-confirmed">Online buchbar</span>' : '<span class="ad-badge">Nicht buchbar</span>'} ${item.homeVisit ? '<span class="ad-badge">Hausbesuch</span>' : ''} ${item.active ? '' : '<span class="ad-badge">Inaktiv</span>'}</td>
          <td>${String(item.sort)}</td>
          <td><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/leistungen/${esc(item.id)}">Bearbeiten</a></td>
        </tr>`,
      )
      .join('')
    const body = `
      <div class="ad-page-head"><div><h1>Leistungen</h1><p>Leistungen, ihre Sitzungsdauer (30, 45 oder 60 Minuten), Texte, Kosten, Hausbesuch und Reihenfolge.</p></div><a class="ad-btn ad-btn-primary" href="/admin/leistungen/neu">＋ Neue Leistung</a></div>
      <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Leistung</th><th>Dauer</th><th>Kosten</th><th>Online</th><th>Sort</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
    return c.html(render(c, 'Leistungen', body))
  })

  app.get('/leistungen/neu', shell.guard(), (c) => {
    const blank: Partial<Treatment> & { id: string } = { id: '', slug: '', nameDe: '', nameEn: '', descriptionDe: '', descriptionEn: '', durationMin: 30, priceTextDe: '', priceTextEn: '', bookableOnline: true, emergency: false, homeVisit: false, active: true, sort: 100 }
    return c.html(render(c, 'Neue Leistung', `<div class="ad-page-head"><div><h1>Neue Leistung</h1></div></div>${formHtml(blank, true)}`))
  })

  app.get('/leistungen/:id', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const treatment = await practice.treatment(id)
    if (treatment === undefined) return c.html(render(c, 'Leistung', `<div class="ad-card ad-locked"><h1>Nicht gefunden</h1><a class="ad-btn ad-btn-primary" href="/admin/leistungen">Zurück</a></div>`, null), 404)
    return c.html(render(c, treatment.nameDe, `<div class="ad-page-head"><div><h1>${esc(treatment.nameDe)}</h1><p>${esc(treatment.nameEn)}</p></div><a class="ad-btn ad-btn-outline" href="/admin/leistungen">← Alle Leistungen</a></div>${formHtml(treatment, false)}`))
  })

  app.post('/leistungen', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const idRaw = formText(form, 'id')
    const slug = formText(form, 'slug').trim()
    const id = idRaw !== '' ? idRaw : slug
    const existing = idRaw !== '' ? await practice.treatment(id) : undefined
    const treatment: Partial<Treatment> & { id: string } = {
      id,
      slug,
      nameDe: formText(form, 'nameDe').trim(),
      nameEn: formText(form, 'nameEn').trim(),
      descriptionDe: formText(form, 'descriptionDe').trim(),
      descriptionEn: formText(form, 'descriptionEn').trim(),
      durationMin: Number(formText(form, 'durationMin')),
      priceTextDe: formText(form, 'priceTextDe').trim(),
      priceTextEn: formText(form, 'priceTextEn').trim(),
      bookableOnline: formText(form, 'bookableOnline') !== '',
      emergency: formText(form, 'emergency') !== '',
      homeVisit: formText(form, 'homeVisit') !== '',
      active: formText(form, 'active') !== '',
      sort: Number(formText(form, 'sort') || '100'),
    }
    try {
      if (!Number.isInteger(treatment.sort)) throw new PracticeError('invalid', 'Die Reihenfolge muss eine ganze Zahl sein.')
      if (!SESSION_LENGTHS.includes(treatment.durationMin ?? 0)) throw new PracticeError('invalid', `Eine Sitzung dauert ${SESSION_LENGTHS.join(', ')} Minuten.`)
      await practice.saveTreatment(treatment)
      return shell.redirect(c, shell.urlWithNotice('/admin/leistungen', 'ok', idRaw === '' ? 'Leistung angelegt.' : 'Leistung gespeichert. Änderungen gelten sofort für die Online-Buchung.'))
    } catch (error) {
      if (!(error instanceof PracticeError)) throw error
      return c.html(render(c, existing === undefined ? 'Neue Leistung' : existing.nameDe, `<div class="ad-page-head"><div><h1>${existing === undefined ? 'Neue Leistung' : esc(existing.nameDe)}</h1></div></div>${formHtml(treatment, existing === undefined, error.message)}`, null), 400)
    }
  })

  ctx.router.route('/admin', app)
}
