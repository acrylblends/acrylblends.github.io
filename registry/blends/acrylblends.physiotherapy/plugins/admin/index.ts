/**
 * Practice admin: the sign-in and first-run setup, the dashboard, and the admin shell (layout, navigation, session guard, csrf) that the other
 * admin plugins use for their screens. German, for the practice team.
 */
import type { Context } from '@deepseek-ai/cordis'
import { Acryl, type Context as RouteContext, type Env, type MiddlewareHandler } from '@acryldev/blends'
import { deleteCookie, getCookie, setCookie } from '@acryldev/blends/cookie'
import { csrf } from '@acryldev/blends/csrf'
import { trimTrailingSlash } from '@acryldev/blends/trailing-slash'
import { AuthError, PASSWORD_RESET_MINUTES, SESSION_COOKIE, SESSION_DAYS, SetupError, type AuthService, type User } from '../auth/index.ts'
import type {} from '../booking/index.ts'
import { renderPasswordResetMail } from '../mail/index.ts'
import type {} from '../practice/index.ts'
import { ADMIN_CSS } from './styles.ts'

export type AdminEnv = { Variables: { user: User } }

export interface AdminNotice {
  readonly kind: 'ok' | 'warn' | 'error' | 'info'
  readonly text: string
}

export interface AdminPageInput {
  readonly request: Request
  readonly title: string
  readonly active?: string
  readonly user: User
  readonly body: string
  readonly notice?: AdminNotice | null
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESC[char] ?? char)

const BRAND = `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#0e5a51"/><circle cx="29" cy="13.5" r="3.6" fill="#f7f3ea"/><path d="M17 39c2-8 6-12 12-13l7 2M29 26c-1 6-2 10-7 14M30 27l7 10" stroke="#f7f3ea" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`

const NAV: readonly { readonly href: string; readonly label: string; readonly key: string; readonly icon: string }[] = [
  { href: '/admin', label: 'Übersicht', key: 'dashboard', icon: '▦' },
  { href: '/admin/termine', label: 'Termine', key: 'termine', icon: '◷' },
  { href: '/admin/serien', label: 'Serien', key: 'serien', icon: '≋' },
  { href: '/admin/zeiten', label: 'Zeiten & Sperren', key: 'zeiten', icon: '▤' },
  { href: '/admin/leistungen', label: 'Leistungen', key: 'leistungen', icon: '✚' },
  { href: '/admin/inhalte', label: 'Inhalte & Hero', key: 'inhalte', icon: '✎' },
  { href: '/admin/vorschlaege', label: 'Vorschläge', key: 'vorschlaege', icon: '✓' },
  { href: '/admin/einstellungen', label: 'Einstellungen', key: 'einstellungen', icon: '⚙' },
]

const THEME_SCRIPT = `<script>try{var t=localStorage.getItem('dc-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>`
const THEME_TOGGLE = `<script>(function(){var b=document.getElementById('ad-theme');if(!b)return;b.addEventListener('click',function(){var r=document.documentElement;var cur=r.getAttribute('data-theme');var sys=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var next=(cur||sys)==='dark'?'light':'dark';r.setAttribute('data-theme',next);try{localStorage.setItem('dc-theme',next)}catch(e){}});})();</script>`

export class AdminShell {
  readonly css = ADMIN_CSS
  private readonly auth: AuthService

  constructor(auth: AuthService) {
    this.auth = auth
  }

  /** A new Acryl app for an admin plugin: csrf, trailing-slash redirect, error handling and basic headers. */
  /** The prefix the app is mounted under when the frame or a WebBoxes box serves it (`/app`); empty on its own server. */
  prefixOf(request: Request): string {
    const pathname = new URL(request.url).pathname
    return pathname === '/app' || pathname.startsWith('/app/') ? '/app' : ''
  }

  /** The public origin of a request: https for a public host behind a TLS proxy that does not forward the protocol. */
  originOf(request: Request): string {
    const configured = (process.env.PUBLIC_ORIGIN ?? '').trim()
    if (configured !== '') return configured.replace(/\/+$/, '')
    const url = new URL(request.url)
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host
    const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
    const local = host.startsWith('localhost') || host.startsWith('127.') || host.startsWith('[::1]') || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
    const proto = forwarded !== undefined && forwarded !== '' ? forwarded : url.protocol === 'https:' ? 'https' : local ? 'http' : 'https'
    return `${proto}://${host}`
  }

  /** The public address with the mount prefix, for links in emails. */
  baseUrl(request: Request): string {
    return `${this.originOf(request)}${this.prefixOf(request)}`
  }

  /** A redirect that keeps the app's mount prefix. */
  redirect(c: RouteContext<AdminEnv>, path: string, status = 303): Response {
    return c.redirect(path.startsWith('/') ? `${this.prefixOf(c.req.raw)}${path}` : path, status as 302)
  }

  private prefixLinks(html: string, prefix: string): string {
    if (prefix === '') return html
    return html.replace(/(\s(?:href|action))="\/(?!\/)/g, `$1="${prefix}/`)
  }

  createApp(): Acryl<AdminEnv> {
    const app = new Acryl<AdminEnv>()
    const publicOrigin = process.env.PUBLIC_ORIGIN
    app.use(trimTrailingSlash())
    app.use(
      csrf(
        publicOrigin !== undefined && publicOrigin !== ''
          ? { origin: [publicOrigin.replace(/\/+$/, '')] }
          : { origin: (origin, c) => origin === this.originOf(c.req.raw) || origin === new URL(c.req.url).origin },
      ),
    )
    app.use(async (c, next) => {
      await next()
      c.res.headers.set('x-content-type-options', 'nosniff')
      c.res.headers.set('referrer-policy', 'same-origin')
      c.res.headers.set('x-frame-options', 'SAMEORIGIN')
      if (c.res.headers.get('content-type')?.includes('text/html') === true) c.res.headers.set('cache-control', 'no-store')
    })
    app.onError((error, c) => {
      console.error(error)
      return c.text('Interner Fehler. Bitte erneut versuchen.', 500)
    })
    return app
  }

  /** The signed-in team member of this request, from the session cookie. */
  async userOf(c: RouteContext): Promise<User | undefined> {
    return this.auth.userFor(getCookie(c, SESSION_COOKIE))
  }

  /** Middleware: sends visitors without a session to sign in, or to the first-run setup when no account exists yet. */
  guard(): MiddlewareHandler<AdminEnv> {
    return async (c, next) => {
      const prefix = this.prefixOf(c.req.raw)
      if ((await this.auth.userCount()) === 0) return c.redirect(`${prefix}/admin/einrichten`)
      const user = await this.userOf(c)
      if (user === undefined) return c.redirect(`${prefix}/admin/anmeldung`)
      c.set('user', user)
      await next()
    }
  }

  cookieSecure(c: RouteContext): boolean {
    return this.originOf(c.req.raw).startsWith('https:')
  }

  setSession(c: RouteContext, token: string): void {
    setCookie(c, SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      maxAge: SESSION_DAYS * 86_400,
      secure: this.cookieSecure(c),
    })
  }

  clearSession(c: RouteContext): void {
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
  }

  noticeFrom(request: Request): AdminNotice | null {
    const params = new URL(request.url).searchParams
    for (const kind of ['ok', 'warn', 'error', 'info'] as const) {
      const text = params.get(kind)
      if (text !== null && text !== '') return { kind, text }
    }
    return null
  }

  urlWithNotice(path: string, kind: AdminNotice['kind'], text: string): string {
    const sep = path.includes('?') ? '&' : '?'
    return `${path}${sep}${kind}=${encodeURIComponent(text)}`
  }

  private noticeHtml(notice: AdminNotice | null | undefined): string {
    if (notice === null || notice === undefined) return ''
    const role = notice.kind === 'ok' || notice.kind === 'info' ? 'status' : 'alert'
    return `<div class="ad-notice ad-notice-${notice.kind}" role="${role}">${esc(notice.text)}</div>`
  }

  private navHtml(active: string | undefined, mobile: boolean): string {
    return NAV.map((item) => `<a href="${item.href}"${item.key === active ? ' aria-current="page"' : ''}>${mobile ? '' : `<span aria-hidden="true">${item.icon}</span> `}${esc(item.label)}</a>`).join('')
  }

  layout(input: AdminPageInput): string {
    const { request, title, active, user, body, notice } = input
    const year = new Date().getFullYear()
    const prefix = this.prefixOf(request)
    const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · Praxisverwaltung</title>
${THEME_SCRIPT}
<style>${ADMIN_CSS}</style>
</head>
<body>
<div class="ad-shell">
  <aside class="ad-side">
    <a class="ad-brand" href="/admin">${BRAND}<span>Praxisverwaltung<small>Praxisteam</small></span></a>
    <nav class="ad-nav" aria-label="Verwaltung">${this.navHtml(active, false)}</nav>
    <div class="ad-side-foot">
      <span>${esc(user.name !== '' ? user.name : user.email)}</span>
      <form method="post" action="/admin/abmelden"><button type="submit">Abmelden</button></form>
      <span>© ${String(year)} · Praxisverwaltung</span>
    </div>
  </aside>
  <div class="ad-main">
    <header class="ad-topbar">
      <details class="ad-mobile-nav"><summary>Menü</summary><nav aria-label="Verwaltung mobil">${this.navHtml(active, true)}</nav></details>
      <span class="ad-topbar-title">${esc(title)}</span>
      <div class="ad-topbar-right">
        <button class="ad-btn ad-btn-outline ad-btn-sm" id="ad-theme" type="button" aria-label="Farbschema wechseln">◐</button>
        <form method="post" action="/admin/abmelden" class="ad-inline-form"><button class="ad-btn ad-btn-outline ad-btn-sm" type="submit">Abmelden</button></form>
      </div>
    </header>
    <main class="ad-content">
      ${this.noticeHtml(notice)}
      ${body}
    </main>
  </div>
</div>
${THEME_TOGGLE}
</body>
</html>`
    return this.prefixLinks(html, prefix)
  }

  /** The centred card used by the sign-in and first-run setup pages. */
  publicLayout(request: Request, title: string, body: string): string {
    const prefix = this.prefixOf(request)
    const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · Praxisverwaltung</title>
${THEME_SCRIPT}
<style>${ADMIN_CSS}</style>
</head>
<body>
<div class="ad-center">
  <div class="ad-login-card">
    <span class="ad-brand">${BRAND}<span>Praxisverwaltung<small>Praxisteam</small></span></span>
    ${body}
  </div>
</div>
</body>
</html>`
    return this.prefixLinks(html, prefix)
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    adminShell: AdminShell
  }
}

export const name = 'admin'
export const inject = ['router', 'auth', 'practice', 'booking', 'mail']

function formText(form: Record<string, unknown>, key: string): string {
  const value = form[key]
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return typeof value.at(-1) === 'string' ? (value.at(-1) as string) : ''
  return ''
}

export function apply(ctx: Context): void {
  const shell = new AdminShell(ctx.auth)
  ctx.provide('adminShell', shell)

  const app = shell.createApp()

  app.get('/anmeldung', async (c) => {
    if ((await ctx.auth.userCount()) === 0) return shell.redirect(c, '/admin/einrichten')
    if ((await shell.userOf(c)) !== undefined) return shell.redirect(c, '/admin')
    const error = c.req.query('error')
    const ok = c.req.query('ok')
    const body = `
    <h1>Anmeldung</h1>
    <p style="color:var(--muted)">Für das Praxisteam. Bitte melden Sie sich mit Ihrer E-Mail-Adresse an.</p>
    ${error !== undefined && error !== '' ? `<div class="ad-notice ad-notice-error" role="alert">${esc(error)}</div>` : ''}
    ${ok !== undefined && ok !== '' ? `<div class="ad-notice ad-notice-ok" role="status">${esc(ok)}</div>` : ''}
    <form method="post" action="/admin/anmeldung">
      <div class="ad-field"><label for="login-email">E-Mail</label><input id="login-email" name="email" type="email" autocomplete="username" required autofocus></div>
      <div class="ad-field"><label for="login-password">Passwort</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>
      <button class="ad-btn ad-btn-primary ad-btn-block" type="submit">Anmelden</button>
    </form>
    <p style="margin:1rem 0 0;font-size:.85rem"><a href="/admin/passwort-vergessen">Passwort vergessen?</a> · <a href="/">← Zur Website</a></p>`
    return c.html(shell.publicLayout(c.req.raw, 'Anmeldung', body))
  })

  app.post('/anmeldung', async (c) => {
    const form = await c.req.parseBody()
    const user = await ctx.auth.verifyLogin(formText(form, 'email'), formText(form, 'password'))
    if (user === undefined) {
      const body = `
      <h1>Anmeldung</h1>
      <div class="ad-notice ad-notice-error" role="alert">E-Mail-Adresse oder Passwort stimmt nicht.</div>
      <form method="post" action="/admin/anmeldung">
        <div class="ad-field"><label for="login-email">E-Mail</label><input id="login-email" name="email" type="email" autocomplete="username" required value="${esc(formText(form, 'email'))}"></div>
        <div class="ad-field"><label for="login-password">Passwort</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>
        <button class="ad-btn ad-btn-primary ad-btn-block" type="submit">Anmelden</button>
      </form>
      <p style="margin:1rem 0 0;font-size:.85rem"><a href="/admin/passwort-vergessen">Passwort vergessen?</a></p>`
      return c.html(shell.publicLayout(c.req.raw, 'Anmeldung', body), 401)
    }
    shell.setSession(c, await ctx.auth.startSession(user.id))
    return shell.redirect(c, '/admin', 303)
  })

  const forgotPage = (): string => `
    <h1>Passwort zurücksetzen</h1>
    <p style="color:var(--muted)">Geben Sie die E-Mail-Adresse Ihres Team-Kontos ein. Wir senden einen Link, mit dem Sie ein neues Passwort setzen können.</p>
    <form method="post" action="/admin/passwort-vergessen">
      <div class="ad-field"><label for="forgot-email">E-Mail</label><input id="forgot-email" name="email" type="email" autocomplete="username" required autofocus></div>
      <button class="ad-btn ad-btn-primary ad-btn-block" type="submit">Link anfordern</button>
    </form>
    <p style="margin:1rem 0 0;font-size:.85rem"><a href="/admin/anmeldung">← Zur Anmeldung</a></p>`

  app.get('/passwort-vergessen', async (c) => {
    if ((await ctx.auth.userCount()) === 0) return shell.redirect(c, '/admin/einrichten')
    return c.html(shell.publicLayout(c.req.raw, 'Passwort zurücksetzen', forgotPage()))
  })

  app.post('/passwort-vergessen', async (c) => {
    if ((await ctx.auth.userCount()) === 0) return shell.redirect(c, '/admin/einrichten')
    const form = await c.req.parseBody()
    const request = await ctx.auth.requestPasswordReset(formText(form, 'email'))
    if (request !== undefined) {
      try {
        const info = await ctx.practice.info()
        const resetUrl = `${shell.baseUrl(c.req.raw)}/admin/passwort-neu?token=${encodeURIComponent(request.token)}`
        const rendered = renderPasswordResetMail({ resetUrl, name: request.user.name, practice: info, minutes: PASSWORD_RESET_MINUTES })
        await ctx.mail.send({ to: request.user.email, subject: rendered.subject, text: rendered.text, kind: 'password_reset' })
      } catch (error) {
        console.error(error)
      }
    }
    const body = `
      <h1>E-Mail unterwegs</h1>
      <div class="ad-notice ad-notice-ok" role="status">Wenn ein Konto mit dieser E-Mail-Adresse existiert, haben wir einen Link zum Zurücksetzen geschickt. Der Link ist ${String(PASSWORD_RESET_MINUTES)} Minuten gültig und kann nur einmal verwendet werden.</div>
      <p style="margin:1rem 0 0;font-size:.85rem"><a href="/admin/anmeldung">← Zur Anmeldung</a></p>`
    return c.html(shell.publicLayout(c.req.raw, 'Passwort zurücksetzen', body))
  })

  const resetFormPage = (token: string, message = ''): string => `
    <h1>Neues Passwort setzen</h1>
    <p style="color:var(--muted)">Wählen Sie ein neues Passwort für Ihr Team-Konto (mindestens 8 Zeichen). Der Link gilt nur einmal.</p>
    ${message === '' ? '' : `<div class="ad-notice ad-notice-error" role="alert">${esc(message)}</div>`}
    <form method="post" action="/admin/passwort-neu">
      <input type="hidden" name="token" value="${esc(token)}">
      <div class="ad-field"><label for="reset-password">Neues Passwort (mindestens 8 Zeichen)</label><input id="reset-password" name="password" type="password" autocomplete="new-password" required minlength="8"></div>
      <div class="ad-field"><label for="reset-password2">Passwort wiederholen</label><input id="reset-password2" name="password2" type="password" autocomplete="new-password" required minlength="8"></div>
      <button class="ad-btn ad-btn-primary ad-btn-block" type="submit">Passwort speichern</button>
    </form>`

  const invalidResetPage = (): string => `
    <h1>Link ungültig</h1>
    <div class="ad-notice ad-notice-error" role="alert">Der Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen Link an.</div>
    <p style="margin:1rem 0 0;font-size:.85rem"><a href="/admin/passwort-vergessen">Neuen Link anfordern</a> · <a href="/admin/anmeldung">Zur Anmeldung</a></p>`

  app.get('/passwort-neu', async (c) => {
    const token = c.req.query('token') ?? ''
    if (!(await ctx.auth.passwordResetIsValid(token))) return c.html(shell.publicLayout(c.req.raw, 'Neues Passwort', invalidResetPage()), 400)
    return c.html(shell.publicLayout(c.req.raw, 'Neues Passwort', resetFormPage(token)))
  })

  app.post('/passwort-neu', async (c) => {
    const form = await c.req.parseBody()
    const token = formText(form, 'token')
    const password = formText(form, 'password')
    const password2 = formText(form, 'password2')
    if (password !== password2) {
      return c.html(shell.publicLayout(c.req.raw, 'Neues Passwort', resetFormPage(token, 'Die beiden Passwörter stimmen nicht überein.')), 400)
    }
    try {
      await ctx.auth.resetPassword(token, password)
      return shell.redirect(c, shell.urlWithNotice('/admin/anmeldung', 'ok', 'Passwort gespeichert. Bitte melden Sie sich mit dem neuen Passwort an.'))
    } catch (error) {
      if (error instanceof AuthError) {
        if (error.code === 'reset') return c.html(shell.publicLayout(c.req.raw, 'Neues Passwort', invalidResetPage()), 400)
        return c.html(shell.publicLayout(c.req.raw, 'Neues Passwort', resetFormPage(token, error.message)), 400)
      }
      throw error
    }
  })

  app.post('/abmelden', async (c) => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token !== undefined) await ctx.auth.endSession(token)
    shell.clearSession(c)
    return shell.redirect(c, '/admin/anmeldung', 303)
  })

  const setupHint = 'Den Einrichtungs-Code finden Sie in den Protokollen der Box (Konsole) und in der Datei SETUP-CODE.txt im App-Verzeichnis (über webboxes.ai: Dateien der Box, box_file_read). Alternativ gilt der Wert von PHYSIO_SETUP_CODE, wenn er beim Start gesetzt ist.'
  const setupForm = (message = '', values: { name?: string; email?: string } = {}): string => `
    <h1>Praxisverwaltung einrichten</h1>
    <p style="color:var(--muted)">Legen Sie das erste Team-Konto an. Es ist der Administrator und kann später weitere Konten verwalten.</p>
    ${message === '' ? '' : `<div class="ad-notice ad-notice-error" role="alert">${esc(message)}</div>`}
    <div class="ad-notice ad-notice-info">${esc(setupHint)}</div>
    <form method="post" action="/admin/einrichten">
      <div class="ad-field"><label for="setup-code">Einrichtungs-Code</label><input id="setup-code" name="code" type="text" autocomplete="off" required maxlength="512" placeholder="Code aus Protokoll oder SETUP-CODE.txt"></div>
      <div class="ad-field"><label for="setup-name">Name</label><input id="setup-name" name="name" type="text" autocomplete="name" maxlength="100" value="${esc(values.name ?? '')}"></div>
      <div class="ad-field"><label for="setup-email">E-Mail</label><input id="setup-email" name="email" type="email" autocomplete="username" required value="${esc(values.email ?? '')}"></div>
      <div class="ad-field"><label for="setup-password">Passwort (mindestens 8 Zeichen)</label><input id="setup-password" name="password" type="password" autocomplete="new-password" required minlength="8"></div>
      <div class="ad-field"><label for="setup-password2">Passwort wiederholen</label><input id="setup-password2" name="password2" type="password" autocomplete="new-password" required minlength="8"></div>
      <button class="ad-btn ad-btn-primary ad-btn-block" type="submit">Konto anlegen und anmelden</button>
    </form>`

  app.get('/einrichten', async (c) => {
    if ((await ctx.auth.userCount()) > 0) return shell.redirect(c, '/admin/anmeldung')
    return c.html(shell.publicLayout(c.req.raw, 'Einrichten', setupForm()))
  })

  app.post('/einrichten', async (c) => {
    if ((await ctx.auth.userCount()) > 0) return shell.redirect(c, '/admin/anmeldung')
    const form = await c.req.parseBody()
    const password = formText(form, 'password')
    const password2 = formText(form, 'password2')
    const values = { name: formText(form, 'name'), email: formText(form, 'email') }
    if (password !== password2) return c.html(shell.publicLayout(c.req.raw, 'Einrichten', setupForm('Die beiden Passwörter stimmen nicht überein.', values)), 400)
    try {
      const user = await ctx.auth.completeSetup({ code: formText(form, 'code'), email: values.email, password, name: values.name })
      shell.setSession(c, await ctx.auth.startSession(user.id))
      return shell.redirect(c, '/admin', 303)
    } catch (error) {
      if (error instanceof SetupError) {
        if (error.code === 'already') return shell.redirect(c, '/admin/anmeldung')
        const status = error.code === 'locked' ? 429 : 403
        return c.html(shell.publicLayout(c.req.raw, 'Einrichten', setupForm(error.message, values)), status)
      }
      if (error instanceof Error) return c.html(shell.publicLayout(c.req.raw, 'Einrichten', setupForm(error.message, values)), 400)
      throw error
    }
  })

  app.get('/', shell.guard(), async (c) => {
    const user = c.get('user')
    const [info, practices, treatments, settings, hero] = await Promise.all([
      ctx.practice.info(),
      ctx.practice.practitioners({ activeOnly: true }),
      ctx.practice.treatments(),
      ctx.practice.bookingSettings(),
      ctx.practice.hero(),
    ])
    const today = ctx.practice.today()
    const weekEnd = ctx.practice.addDays(today, 7)
    const all = await ctx.booking.list({})
    const todayList = all.filter((item) => item.date === today)
    const pending = all.filter((item) => item.status === 'requested')
    const upcoming = all.filter((item) => item.date > today && item.date <= weekEnd && item.status === 'confirmed')
    const nameOf = (id: string) => practices.find((item) => item.id === id)?.name ?? id
    const treatmentName = (id: string) => treatments.find((item) => item.id === id)?.nameDe ?? id
    const statusLabel: Record<string, string> = {
      requested: 'Angefragt',
      confirmed: 'Bestätigt',
      cancelled: 'Abgesagt',
      expired: 'Abgelaufen',
      completed: 'Abgeschlossen',
      no_show: 'Nicht erschienen',
    }
    const provider = ctx.mail.provider()
    const mailNotice: AdminNotice =
      provider === 'outbox'
        ? { kind: 'info', text: 'E-Mail-Versand: lokaler Ausgang. Es wird nichts versendet; SMTP oder der WebBoxes-Mail-Connector übernehmen den Versand, sobald sie eingerichtet sind.' }
        : { kind: 'ok', text: `E-Mail-Versand aktiv über ${provider === 'webboxes' ? 'den WebBoxes-Mail-Connector' : 'SMTP'}.` }
    const shortDate = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`
    const bookingRow = (item: (typeof all)[number], showDate: boolean) => `<tr>
      <td><strong>${esc(ctx.practice.formatTime(item.startMin))}</strong><small>${showDate ? esc(shortDate(item.date)) : ''}</small></td>
      <td><a href="/admin/termine/${esc(item.id)}"><strong>${esc(item.patientName)}</strong></a><small>${esc(item.patientPhone)}</small></td>
      <td>${esc(treatmentName(item.treatmentId))}<small>${esc(nameOf(item.practitionerId))}</small></td>
      <td><span class="ad-badge ad-badge-${item.status}">${esc(statusLabel[item.status] ?? item.status)}</span></td>
      <td><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/termine/${esc(item.id)}">Öffnen</a></td>
    </tr>`
    const body = `
      <div class="ad-page-head">
        <div><h1>Übersicht</h1><p>${esc(ctx.practice.dateLabel(today, 'de'))} · ${esc(info.name)}</p></div>
        <div class="ad-actions"><a class="ad-btn ad-btn-primary" href="/admin/termine/neu">＋ Neuer Termin</a><a class="ad-btn ad-btn-outline" href="/admin/termine">Zum Terminkalender</a></div>
      </div>
      <div class="ad-grid ad-grid-3" style="margin-bottom:1rem">
        <div class="ad-card"><p style="color:var(--muted);margin:0">Termine heute</p><h2 style="font-size:2rem;margin:.2rem 0 0">${String(todayList.filter((item) => item.status === 'requested' || item.status === 'confirmed').length)}</h2></div>
        <div class="ad-card"><p style="color:var(--muted);margin:0">Offene Anfragen</p><h2 style="font-size:2rem;margin:.2rem 0 0">${String(pending.length)}</h2></div>
        <div class="ad-card"><p style="color:var(--muted);margin:0">Bestätigt in 7 Tagen</p><h2 style="font-size:2rem;margin:.2rem 0 0">${String(upcoming.length)}</h2></div>
      </div>
      <div class="ad-notice ad-notice-${mailNotice.kind}">${esc(mailNotice.text)}</div>
      <div class="ad-grid">
        <section class="ad-card">
          <div class="ad-actions" style="justify-content:space-between;margin-bottom:.5rem"><h2 style="margin:0">Offene Anfragen</h2><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/termine?view=list&status=requested">Alle anzeigen</a></div>
          ${pending.length === 0 ? '<p class="ad-empty">Keine offenen Anfragen.</p>' : `<div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Termin</th><th>Patient:in</th><th>Leistung</th><th>Status</th><th></th></tr></thead><tbody>${pending.slice(0, 8).map((item) => bookingRow(item, true)).join('')}</tbody></table></div>`}
        </section>
        <section class="ad-card">
          <div class="ad-actions" style="justify-content:space-between;margin-bottom:.5rem"><h2 style="margin:0">Heute</h2><a class="ad-btn ad-btn-outline ad-btn-sm" href="/admin/termine?view=day&date=${today}">Tagesansicht</a></div>
          ${todayList.length === 0 ? '<p class="ad-empty">Heute sind keine Termine eingetragen.</p>' : `<div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Zeit</th><th>Patient:in</th><th>Leistung</th><th>Status</th><th></th></tr></thead><tbody>${todayList.map((item) => bookingRow(item, false)).join('')}</tbody></table></div>`}
        </section>
      </div>
      <section class="ad-card">
        <h2>Hero-Video der Startseite</h2>
        <p style="color:var(--muted)">Ein YouTube-Link wird nach der Einwilligung zu externen Medien als stummer, wiederholter Hintergrund im Seitenkopf abgespielt. Leer speichern entfernt das Video und zeigt nur die gestaltete Fläche.</p>
        <form method="post" action="/admin/hero" class="ad-form-row">
          <div class="ad-field" style="flex:3 1 320px"><label for="hero-url">YouTube-Link</label><input id="hero-url" type="url" name="youtubeUrl" value="${esc(hero.kind === 'youtube' ? hero.youtubeUrl : '')}" placeholder="https://youtu.be/..."></div>
          <div><button class="ad-btn ad-btn-primary" type="submit">Video speichern</button></div>
        </form>
        <p style="color:var(--muted);margin:.6rem 0 0;font-size:.82rem">Aktuell: ${hero.kind === 'youtube' ? `YouTube · ${esc(hero.youtubeUrl)}` : hero.kind === 'file' ? `Datei · ${esc(hero.file)}` : 'kein Video'}</p>
      </section>
      <section class="ad-card">
        <h2>Nächste Schritte</h2>
        <div class="ad-actions">
          <a class="ad-btn ad-btn-outline" href="/admin/termine">Termine verwalten</a>
          <a class="ad-btn ad-btn-outline" href="/admin/zeiten">Ordinationszeiten &amp; Sperren</a>
          <a class="ad-btn ad-btn-outline" href="/">Website ansehen</a>
        </div>
        <p style="color:var(--muted);margin:.7rem 0 0;font-size:.84rem">Online-Anfragen werden bis zur Bestätigung ${String(settings.holdHours)} Stunden reserviert. ${settings.autoAccept ? 'Neue Anfragen werden automatisch bestätigt.' : 'Neue Anfragen bestätigt das Team von Hand.'}</p>
      </section>`
    return c.html(shell.layout({ request: c.req.raw, title: 'Übersicht', active: 'dashboard', user, body, notice: null }))
  })

  app.post('/hero', shell.guard(), async (c) => {
    const form = await c.req.parseBody()
    const url = formText(form, 'youtubeUrl').trim()
    const youtube = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/[A-Za-z0-9_-]{11}|youtube(?:-nocookie)?\.com\/(?:watch\?[^\s]*v=|embed\/|shorts\/|live\/)[A-Za-z0-9_-]{11})/.test(url)
    if (url !== '' && !youtube)
      return shell.redirect(c, shell.urlWithNotice('/admin', 'error', 'Bitte einen YouTube-Link eingeben (z. B. https://youtu.be/...).'), 303)
    try {
      await ctx.practice.saveHero(url === '' ? { kind: 'none', youtubeUrl: '' } : { kind: 'youtube', youtubeUrl: url })
      return shell.redirect(c, shell.urlWithNotice('/admin', 'ok', url === '' ? 'Hero-Video entfernt.' : 'YouTube-Link gespeichert. Der Hero zeigt das neue Video nach Zustimmung zu externen Medien.'), 303)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Der Link konnte nicht gespeichert werden.'
      return shell.redirect(c, shell.urlWithNotice('/admin', 'error', message), 303)
    }
  })

  app.notFound((c) => {
    const body = `<div class="ad-card ad-locked"><h1>Seite nicht gefunden</h1><p style="color:var(--muted)">Diese Verwaltungsseite gibt es nicht.</p><a class="ad-btn ad-btn-primary" href="/admin">Zur Übersicht</a></div>`
    const stub: User = { id: 0, email: '', name: '', role: 'staff', createdAt: '' }
    return c.html(shell.layout({ request: c.req.raw, title: 'Nicht gefunden', active: '', user: stub, body, notice: null }), 404)
  })

  ctx.router.route('/admin', app)
}

export type { Env }
