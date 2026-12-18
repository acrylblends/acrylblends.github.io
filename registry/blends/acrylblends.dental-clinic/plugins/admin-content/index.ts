/**
 * Content admin: every public text in German and English (edited by page/group, live at once), the hero video source (YouTube link, uploaded
 * mp4/webm or none, with start time and loop) and the queue of agent proposals a person approves or rejects.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Context as RouteContext } from '@acryldev/blends'
import type {} from '@acryldev/blends/cordis/db'
import type {} from '@acryldev/instance'
import type { AdminEnv } from '../admin/index.ts'
import type {} from '../admin/index.ts'
import type { ContentService } from '../content/index.ts'
import type { PracticeService } from '../practice/index.ts'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

const PRACTICE_FIELDS = [
  'name', 'legalName', 'owner', 'street', 'zip', 'city', 'country', 'phone', 'emergencyPhone', 'emergencyService',
  'email', 'website', 'uid', 'professionalTitle', 'chamber', 'professionalLaw', 'supervisoryAuthority', 'mapLat', 'mapLng',
] as const
const BOOKING_FIELDS = ['leadTimeMinutes', 'maxDaysAhead', 'slotStepMinutes', 'autoAccept', 'holdHours', 'reminderDaysBefore'] as const
const YOUTUBE = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/[A-Za-z0-9_-]{11}|youtube(?:-nocookie)?\.com\/(?:watch\?[^\s]*v=|embed\/|shorts\/|live\/)[A-Za-z0-9_-]{11})/
const MEDIA_FILE = /^[a-z0-9][a-z0-9-]{0,80}\.(mp4|webm|jpg|jpeg|png|svg)$/
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
}

function groupSlug(group: string): string {
  return group.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

interface ProposalRow {
  id: string
  kind: string
  target: string
  locale: string
  old_value: string | null
  new_value: string
  reason: string
  status: string
  created_at: string
  decided_at: string | null
  decided_by: string | null
}

export const name = 'admin-content'
export const inject = ['router', 'adminShell', 'content', 'practice', 'db', 'appInstance']

export function apply(ctx: Context): void {
  const shell = ctx.adminShell
  const content = ctx.content
  const practice = ctx.practice
  const app = shell.createApp()

  const render = (c: RouteContext<AdminEnv>, title: string, active: string, body: string, notice?: Parameters<typeof shell.layout>[0]['notice']) =>
    shell.layout({ request: c.req.raw, title, active, user: c.get('user'), body, notice: notice ?? shell.noticeFrom(c.req.raw) })

  const mediaDir = (): string => join(ctx.appInstance.home, 'media')
  const videoFiles = (): string[] => {
    if (!existsSync(mediaDir())) return []
    return readdirSync(mediaDir()).filter((file) => /^[a-z0-9][a-z0-9-]{0,80}\.(mp4|webm)$/.test(file)).sort()
  }

  const heroSection = async (): Promise<string> => {
    const hero = await practice.hero()
    const files = videoFiles()
    const fileOptions = files.length === 0 ? '<option value="">Noch keine Datei hochgeladen</option>' : files.map((file) => `<option value="${esc(file)}"${hero.kind === 'file' && hero.file === file ? ' selected' : ''}>${esc(file)}</option>`).join('')
    return `<section class="ad-card" id="hero">
      <h2>Hero-Video der Startseite</h2>
      <p style="color:var(--muted)">Der Hero zeigt entweder ein YouTube-Video (nach Einwilligung zu externen Medien), eine hochgeladene Datei (mp4 oder webm, bis 25 MB) oder keine Videofläche. Änderungen gelten sofort.</p>
      <form method="post" action="/admin/inhalte/hero" class="ad-grid ad-grid-2">
        <div class="ad-field"><label for="hero-kind">Videoquelle</label><select id="hero-kind" name="kind">
          <option value="youtube"${hero.kind === 'youtube' ? ' selected' : ''}>YouTube-Link</option>
          <option value="file"${hero.kind === 'file' ? ' selected' : ''}>Hochgeladene Datei</option>
          <option value="none"${hero.kind === 'none' ? ' selected' : ''}>Kein Video (nur Gestaltung)</option>
        </select></div>
        <div class="ad-field"><label for="hero-url">YouTube-Link</label><input id="hero-url" type="url" name="youtubeUrl" value="${esc(hero.youtubeUrl)}" placeholder="https://youtu.be/..."></div>
        <div class="ad-field"><label for="hero-file">Hochgeladene Datei</label><select id="hero-file" name="file"><option value="">Keine Datei</option>${fileOptions}</select></div>
        <div class="ad-field"><label for="hero-start">Start bei Sekunde</label><input id="hero-start" type="number" name="startSeconds" min="0" max="86400" value="${String(hero.startSeconds)}"></div>
        <div class="ad-field"><label class="ad-check"><input type="checkbox" name="loop" value="1"${hero.loop ? ' checked' : ''}><span>Video wiederholen</span></label></div>
        <div class="ad-field" style="display:flex;align-items:flex-end"><button class="ad-btn ad-btn-primary" type="submit">Hero-Video speichern</button></div>
      </form>
      <hr style="border:0;border-top:1px solid var(--border);margin:1rem 0">
      <form method="post" action="/admin/inhalte/hero/datei" enctype="multipart/form-data" class="ad-form-row">
        <div class="ad-field" style="flex:3 1 260px"><label for="hero-upload">Video hochladen (mp4 oder webm, max. 25 MB)</label><input id="hero-upload" type="file" name="video" accept="video/mp4,video/webm" required></div>
        <div><button class="ad-btn ad-btn-outline" type="submit">Hochladen und als Hero setzen</button></div>
      </form>
    </section>`
  }

  app.get('/inhalte', shell.guard(), async (c) => {
    const catalog = await content.catalog()
    const groups = [...new Set(catalog.map((entry) => entry.group))]
    const requestedSlug = c.req.query('gruppe') ?? ''
    const activeGroup = groups.find((group) => groupSlug(group) === requestedSlug)
    let editor = ''
    if (activeGroup !== undefined) {
      const entries = catalog.filter((entry) => entry.group === activeGroup)
      const fields = entries
        .map((entry) => {
          const input = (locale: 'de' | 'en'): string => {
            const id = `${locale}-${entry.key}`
            const value = esc(locale === 'de' ? entry.de : entry.en)
            return entry.multiline
              ? `<textarea id="${esc(id)}" name="${locale}:${esc(entry.key)}" rows="4" maxlength="20000">${value}</textarea>`
              : `<input id="${esc(id)}" type="text" name="${locale}:${esc(entry.key)}" maxlength="20000" value="${value}">`
          }
          return `<article class="ad-card ad-card-tight" style="margin-bottom:.8rem">
            <p style="margin:0 0 .6rem"><strong>${esc(entry.label)}</strong> <code style="color:var(--muted)">${esc(entry.key)}</code></p>
            <div class="ad-grid ad-grid-2">
              <div class="ad-field" style="margin:0"><label for="de-${esc(entry.key)}">Deutsch</label>${input('de')}</div>
              <div class="ad-field" style="margin:0"><label for="en-${esc(entry.key)}">English</label>${input('en')}</div>
            </div>
          </article>`
        })
        .join('')
      editor = `<section class="ad-card">
        <div class="ad-actions" style="justify-content:space-between;margin-bottom:.6rem"><h2 style="margin:0">${esc(activeGroup)}</h2><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/inhalte">← Alle Bereiche</a></div>
        <form method="post" action="/admin/inhalte">
          <input type="hidden" name="gruppe" value="${esc(groupSlug(activeGroup))}">
          ${fields}
          <div class="ad-actions"><button class="ad-btn ad-btn-primary" type="submit">Texte speichern und veröffentlichen</button></div>
        </form>
      </section>`
    } else {
      const rows = groups
        .map((group) => {
          const count = catalog.filter((entry) => entry.group === group).length
          return `<tr><td><a href="/admin/inhalte?gruppe=${encodeURIComponent(groupSlug(group))}"><strong>${esc(group)}</strong></a></td><td>${String(count)} Texte</td><td><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/inhalte?gruppe=${encodeURIComponent(groupSlug(group))}">Bearbeiten</a></td></tr>`
        })
        .join('')
      editor = `<section class="ad-card">
        <div class="ad-actions" style="justify-content:space-between;margin-bottom:.6rem"><h2 style="margin:0">Seitentexte</h2><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/vorschlaege">Vorschläge der Agenten</a></div>
        <p style="color:var(--muted)">Jede Seite und jeder Text auf Deutsch und Englisch. Gespeicherte Texte sind sofort öffentlich.</p>
        <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Bereich</th><th>Umfang</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      </section>`
    }
    const body = `
      <div class="ad-page-head"><div><h1>Inhalte &amp; Hero-Video</h1><p>Alle Texte der Website auf Deutsch und Englisch, die Hero-Videoquelle und die Vorschläge der Agenten.</p></div></div>
      ${await heroSection()}
      ${editor}`
    return c.html(render(c, 'Inhalte & Hero-Video', 'inhalte', body))
  })

  app.post('/inhalte', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const catalog = await content.catalog()
    const slug = formText(form, 'gruppe')
    const groups = [...new Set(catalog.map((entry) => entry.group))]
    const group = groups.find((item) => groupSlug(item) === slug)
    const backTo = group === undefined ? '/admin/inhalte' : `/admin/inhalte?gruppe=${encodeURIComponent(groupSlug(group))}`
    if (group === undefined) return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Diesen Bereich gibt es nicht.'))
    try {
      const entries = catalog.filter((entry) => entry.group === group)
      for (const entry of entries) {
        if (Object.hasOwn(form, `de:${entry.key}`)) {
          const de = formText(form, `de:${entry.key}`)
          if (de !== entry.de) await content.set(entry.key, 'de', de)
        }
        if (Object.hasOwn(form, `en:${entry.key}`)) {
          const en = formText(form, `en:${entry.key}`)
          if (en !== entry.en) await content.set(entry.key, 'en', en)
        }
      }
      return shell.redirect(c, shell.urlWithNotice(backTo, 'ok', `Texte in „${group}“ gespeichert und veröffentlicht.`))
    } catch (error) {
      return shell.redirect(c, shell.urlWithNotice(backTo, 'error', error instanceof Error ? error.message : 'Speichern fehlgeschlagen.'))
    }
  })

  app.post('/inhalte/hero/datei', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const raw = form.video
    if (raw === undefined || typeof raw === 'string' || Array.isArray(raw)) {
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Bitte eine Videodatei auswählen.'))
    }
    const file = raw as File
    if (file.size > MAX_UPLOAD_BYTES) return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Die Datei ist größer als 25 MB.'))
    const type = file.type === '' ? (file.name.toLowerCase().endsWith('.webm') ? 'video/webm' : file.name.toLowerCase().endsWith('.mp4') ? 'video/mp4' : '') : file.type
    if (type !== 'video/mp4' && type !== 'video/webm')
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Nur mp4- oder webm-Videos werden unterstützt.'))
    const extension = type === 'video/webm' ? '.webm' : '.mp4'
    const filename = `hero-${Date.now().toString(36)}${extension}`
    mkdirSync(mediaDir(), { recursive: true })
    writeFileSync(join(mediaDir(), filename), Buffer.from(await file.arrayBuffer()))
    await practice.saveHero({ kind: 'file', file: filename })
    return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'ok', 'Video hochgeladen und als Hero-Video gesetzt.'))
  })

  app.post('/inhalte/hero', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const kindRaw = formText(form, 'kind')
    const kind = kindRaw === 'youtube' || kindRaw === 'file' || kindRaw === 'none' ? kindRaw : undefined
    const youtubeUrl = formText(form, 'youtubeUrl').trim()
    const file = formText(form, 'file').trim()
    const startSeconds = Number(formText(form, 'startSeconds') || '0')
    const loop = formText(form, 'loop') !== ''
    if (kind === undefined) return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Bitte eine Videoquelle wählen.'))
    if (!Number.isInteger(startSeconds) || startSeconds < 0 || startSeconds > 86400)
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Die Startzeit muss eine ganze Zahl zwischen 0 und 86400 Sekunden sein.'))
    if (kind === 'youtube' && !YOUTUBE.test(youtubeUrl))
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Bitte einen gültigen YouTube-Link eingeben (z. B. https://youtu.be/...).'))
    if (kind === 'file' && !videoFiles().includes(file))
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', 'Bitte zuerst ein Video hochladen oder eine vorhandene Datei wählen.'))
    try {
      await practice.saveHero({ kind, youtubeUrl, file: kind === 'file' ? file : '', startSeconds, loop })
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'ok', 'Hero-Video gespeichert.'))
    } catch (error) {
      return shell.redirect(c, shell.urlWithNotice('/admin/inhalte', 'error', error instanceof Error ? error.message : 'Speichern fehlgeschlagen.'))
    }
  })

  app.get('/vorschlaege', shell.guard(), async (c) => {
    const rows = await ctx.db.all<ProposalRow>('SELECT * FROM proposals ORDER BY CASE status WHEN \'pending\' THEN 0 ELSE 1 END, created_at DESC')
    const statusLabel: Record<string, string> = { pending: 'Offen', approved: 'Genehmigt', rejected: 'Abgelehnt' }
    const kindLabel: Record<string, string> = { content: 'Text', setting: 'Einstellung' }
    const cards = rows.length === 0
      ? '<div class="ad-card ad-empty">Keine Vorschläge. Der Agent der Box kann Texte und Einstellungen vorschlagen; sie erscheinen hier zur Freigabe.</div>'
      : rows
          .map((row) => `<article class="ad-card">
            <div class="ad-actions" style="justify-content:space-between;margin-bottom:.5rem"><strong>${esc(kindLabel[row.kind] ?? row.kind)}: <code>${esc(row.target)}</code>${row.locale === '' ? '' : ` · ${row.locale.toUpperCase()}`}</strong><span class="ad-badge ad-badge-${row.status === 'approved' ? 'confirmed' : row.status === 'rejected' ? 'cancelled' : 'requested'}">${esc(statusLabel[row.status] ?? row.status)}</span></div>
            <p style="color:var(--muted);margin:0 0 .5rem">${esc(row.reason === '' ? 'Kein Grund angegeben.' : row.reason)} <small>· ${esc(row.created_at.replace('T', ' ').slice(0, 16))}${row.decided_by === null ? '' : ` · entschieden von ${esc(row.decided_by)}`}</small></p>
            <div class="ad-grid ad-grid-2">
              <div class="ad-card ad-card-tight" style="margin:0;background:var(--surface-2)"><p style="margin:0;font-size:.8rem;color:var(--muted)">Bisher</p><p style="margin:.3rem 0 0;white-space:pre-wrap">${esc(row.old_value ?? '–')}</p></div>
              <div class="ad-card ad-card-tight" style="margin:0;background:var(--ok-soft)"><p style="margin:0;font-size:.8rem;color:var(--muted)">Vorschlag</p><p style="margin:.3rem 0 0;white-space:pre-wrap">${esc(row.new_value)}</p></div>
            </div>
            ${row.status !== 'pending' ? '' : `<div class="ad-actions" style="margin-top:.8rem"><form method="post" action="/admin/vorschlaege/${esc(row.id)}/genehmigen" class="ad-inline-form"><button class="ad-btn ad-btn-primary" type="submit">Genehmigen und veröffentlichen</button></form><form method="post" action="/admin/vorschlaege/${esc(row.id)}/ablehnen" class="ad-inline-form"><button class="ad-btn ad-btn-outline" type="submit">Ablehnen</button></form></div>`}
          </article>`)
          .join('')
    const body = `
      <div class="ad-page-head"><div><h1>Vorschläge</h1><p>Änderungen, die der Agent vorgeschlagen hat. Nichts davon ist öffentlich, bis ein Teammitglied hier genehmigt.</p></div><a class="ad-btn ad-btn-outline" href="/admin/inhalte">Zu den Inhalten</a></div>
      ${cards}`
    return c.html(render(c, 'Vorschläge', 'vorschlaege', body))
  })

  app.post('/vorschlaege/:id/genehmigen', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const row = await ctx.db.get<ProposalRow>('SELECT * FROM proposals WHERE id = ?', id)
    if (row === undefined || row.status !== 'pending') return shell.redirect(c, shell.urlWithNotice('/admin/vorschlaege', 'error', 'Dieser Vorschlag ist nicht mehr offen.'))
    try {
      if (row.kind === 'content') {
        const catalog = await content.catalog()
        if (!catalog.some((entry) => entry.key === row.target)) throw new Error('Diesen Textschlüssel gibt es nicht.')
        if (row.locale !== 'de' && row.locale !== 'en') throw new Error('Ungültige Sprache.')
        await content.set(row.target, row.locale, row.new_value)
      } else if (row.kind === 'setting') {
        if (row.target.startsWith('practice.')) {
          const field = row.target.slice('practice.'.length)
          if (!(PRACTICE_FIELDS as readonly string[]).includes(field)) throw new Error('Diese Einstellung kann der Agent nicht ändern.')
          await practice.saveInfo({ [field]: row.new_value } as Record<string, string>)
        } else if (row.target.startsWith('booking.')) {
          const field = row.target.slice('booking.'.length)
          if (!(BOOKING_FIELDS as readonly string[]).includes(field)) throw new Error('Diese Einstellung kann der Agent nicht ändern.')
          if (field === 'autoAccept') {
            const value = row.new_value.trim().toLowerCase()
            if (value !== 'true' && value !== 'false') throw new Error('autoAccept muss true oder false sein.')
            await practice.saveBookingSettings({ autoAccept: value === 'true' })
          } else {
            const value = Number(row.new_value)
            if (!Number.isInteger(value)) throw new Error('Der Wert muss eine ganze Zahl sein.')
            await practice.saveBookingSettings({ [field]: value } as Record<string, number>)
          }
        } else {
          throw new Error('Diese Einstellung kann der Agent nicht ändern.')
        }
      } else {
        throw new Error('Unbekannte Art von Vorschlag.')
      }
      const now = new Date().toISOString()
      await ctx.db.run('UPDATE proposals SET status = \'approved\', decided_at = ?, decided_by = ? WHERE id = ?', now, c.get('user').email, id)
      return shell.redirect(c, shell.urlWithNotice('/admin/vorschlaege', 'ok', 'Vorschlag genehmigt und veröffentlicht.'))
    } catch (error) {
      return shell.redirect(c, shell.urlWithNotice('/admin/vorschlaege', 'error', error instanceof Error ? error.message : 'Der Vorschlag konnte nicht angewendet werden.'))
    }
  })

  app.post('/vorschlaege/:id/ablehnen', shell.guard(), async (c) => {
    const id = c.req.param('id') ?? ''
    const now = new Date().toISOString()
    await ctx.db.run('UPDATE proposals SET status = \'rejected\', decided_at = ?, decided_by = ? WHERE id = ? AND status = \'pending\'', now, c.get('user').email, id)
    return shell.redirect(c, shell.urlWithNotice('/admin/vorschlaege', 'ok', 'Vorschlag abgelehnt.'))
  })

  ctx.router.route('/admin', app)
}

export type { ContentService, PracticeService }
