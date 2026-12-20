/**
 * Series admin: treatment series on a prescription with their remaining sessions, and the private prescription download. The download is
 * served only here: a signed-in admin session locally, or `permissions.may(request, 'box.admin')` inside a WebBoxes box.
 */
import { readFile } from 'node:fs/promises'
import type { Context } from '@deepseek-ai/cordis'
import type { Context as RouteContext } from '@acryldev/blends'
import type { AdminEnv } from '../admin/index.ts'
import type {} from '../admin/index.ts'
import type {} from '../box/index.ts'
import { prescriptionExtension, type PrescriptionMime, type TreatmentSeries } from '../series/index.ts'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

const MIME_LABEL: Record<PrescriptionMime, string> = { 'application/pdf': 'PDF', 'image/jpeg': 'JPEG', 'image/png': 'PNG' }

export const name = 'admin-series'
export const inject = ['router', 'adminShell', 'series', 'box']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const series = ctx.series
  const app = shell.createApp()

  const render = (c: RouteContext<AdminEnv>, title: string, body: string, notice?: Parameters<typeof shell.layout>[0]['notice']) =>
    shell.layout({ request: c.req.raw, title, active: 'serien', user: c.get('user'), body, notice: notice ?? shell.noticeFrom(c.req.raw) })

  const prescriptionLink = (item: TreatmentSeries): string => {
    if (item.prescription === undefined) return '<span style="color:var(--muted)">–</span>'
    const p = item.prescription
    return `<a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/serien/verordnung/${esc(p.id)}">${esc(MIME_LABEL[p.mime])} öffnen</a><small>${esc(p.filename)}</small>`
  }

  app.get('/serien', shell.guard(), async (c) => {
    const list = await series.list()
    const rows = list
      .map(
        (item) => `<tr>
          <td><strong>${esc(item.patientName)}</strong><small>${esc(item.patientEmail)}</small>${item.demo ? ' <span class="ad-badge">Demo</span>' : ''}</td>
          <td><code>${esc(item.code)}</code></td>
          <td>${String(item.totalSessions)}</td>
          <td>${String(item.countedSessions)}</td>
          <td><strong>${String(item.remainingSessions)}</strong></td>
          <td>${prescriptionLink(item)}</td>
          <td>${esc(item.createdAt.slice(0, 10))}</td>
        </tr>`,
      )
      .join('')
    const body = `
      <div class="ad-page-head"><div><h1>Serien &amp; Verordnungen</h1><p>Verordnungsserien mit der Zahl der Einheiten, den belegten und den noch freien Einheiten.</p></div></div>
      <div class="ad-notice ad-notice-info">Eine Einheit gilt als belegt, solange der Termin angefragt, bestätigt, abgeschlossen oder nicht erschienen ist. Eine Absage oder ein abgelaufener Termin gibt die Einheit wieder frei; ein danach neu gebuchter Termin zählt einmal. Die Verordnung wird nur hier im geschützten Verwaltungsbereich ausgeliefert und ist nie öffentlich.</div>
      <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Patient:in</th><th>Serien-Code</th><th>Einheiten</th><th>Belegt</th><th>Übrig</th><th>Verordnung</th><th>Angelegt</th></tr></thead><tbody>
        ${rows === '' ? '<tr><td colspan="7" class="ad-empty">Noch keine Serien. Patient:innen können bei der Buchung eine Verordnung hochladen oder einen Serien-Code angeben.</td></tr>' : rows}
      </tbody></table></div>`
    return c.html(render(c, 'Serien & Verordnungen', body))
  })

  // Admin-only prescription file: a signed-in team session, or in a box the platform's box.admin permission. Never public, never cached.
  app.get('/serien/verordnung/:id', async (c) => {
    const user = await shell.userOf(c)
    const allowed = user !== undefined || (await ctx.box.may(c.req.raw, 'box.admin'))
    if (!allowed) return c.text('Zugriff verweigert.', 403)
    const id = c.req.param('id') ?? ''
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.text('Nicht gefunden.', 404)
    const found = await series.prescriptionFile(id)
    if (found === undefined) return c.text('Nicht gefunden.', 404)
    let bytes: Buffer
    try {
      bytes = await readFile(found.path)
    } catch {
      return c.text('Nicht gefunden.', 404)
    }
    const ext = prescriptionExtension(found.info.mime)
    const ascii = found.info.filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
    return c.body(new Uint8Array(bytes), 200, {
      'content-type': found.info.mime,
      'content-disposition': `attachment; filename="${ascii || `verordnung.${ext}`}"; filename*=UTF-8''${encodeURIComponent(found.info.filename)}`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
      'content-security-policy': "default-src 'none'; sandbox",
    })
  })

  ctx.router.route('/admin', app)
}
