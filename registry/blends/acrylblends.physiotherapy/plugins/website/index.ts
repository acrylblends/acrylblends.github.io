/** Website: every public page in German (root) and English (/en), the layout, the hero video, SEO and the legal pages. */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/instance'
import { Acryl, type Context as RouteContext } from '@acryldev/blends'
import { setCookie } from '@acryldev/blends/cookie'
import { csrf } from '@acryldev/blends/csrf'
import { trimTrailingSlash } from '@acryldev/blends/trailing-slash'
import type {} from '../booking/index.ts'
import type {} from '../content/index.ts'
import type {} from '../legal/index.ts'
import type {} from '../practice/index.ts'
import {
  contactRender,
  cookiesRender,
  faqRender,
  homeRender,
  imprintRender,
  insuranceRender,
  newPatientsRender,
  notFoundRender,
  practiceRender,
  privacyRender,
  teamRender,
  treatmentDetailRender,
  treatmentsRender,
  type Ctx,
  type PageRender,
} from './pages.ts'
import { escapeHtml, requestPrefix, SiteService, type PageKey } from './site.ts'

export { SiteService } from './site.ts'
export * from './site.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    site: SiteService
  }
}

export const name = 'website'
export const inject = ['router', 'content', 'practice', 'booking', 'legal', 'appInstance']

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="14" fill="#0e5a51"/><path d="<circle cx="29" cy="13.5" r="3.6" fill="#ffffff"/><path d="M17 39c2-8 6-12 12-13l7 2M29 26c-1 6-2 10-7 14M30 27l7 10" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>" fill="#f7f3ea"/></svg>`

const HERO_POSTER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b2b28"/><stop offset=".5" stop-color="#0f3d3a"/><stop offset="1" stop-color="#14524a"/></linearGradient><radialGradient id="a" cx="76%" cy="16%" r="55%"><stop offset="0" stop-color="#7fd3c0" stop-opacity=".55"/><stop offset="1" stop-color="#7fd3c0" stop-opacity="0"/></radialGradient><radialGradient id="b" cx="8%" cy="90%" r="50%"><stop offset="0" stop-color="#e3a375" stop-opacity=".35"/><stop offset="1" stop-color="#e3a375" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#bg)"/><rect width="1600" height="900" fill="url(#a)"/><rect width="1600" height="900" fill="url(#b)"/><g fill="none" stroke="#fff" stroke-opacity=".10" stroke-width="1.6"><circle cx="1270" cy="200" r="220"/><circle cx="1270" cy="200" r="330"/><circle cx="1270" cy="200" r="450"/><path d="M0 730 C 300 630 500 800 820 720 S 1340 640 1600 745"/><path d="M0 800 C 340 700 580 860 900 780 S 1380 710 1600 800"/></g><g transform="translate(1110 100) scale(3.2)" opacity=".13"><path d="<circle cx="29" cy="13.5" r="3.6" fill="#ffffff"/><path d="M17 39c2-8 6-12 12-13l7 2M29 26c-1 6-2 10-7 14M30 27l7 10" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>" fill="#fff"/></g></svg>`

const PUBLIC_PAGES: readonly { readonly key: PageKey; readonly de: string; readonly en: string; readonly render: (ctx: Ctx) => PageRender }[] = [
  { key: 'home', de: '/', en: '/en', render: homeRender },
  { key: 'treatments', de: '/leistungen', en: '/en/treatments', render: treatmentsRender },
  { key: 'team', de: '/team', en: '/en/team', render: teamRender },
  { key: 'practice', de: '/praxis', en: '/en/practice', render: practiceRender },
  { key: 'newPatients', de: '/neu-patienten', en: '/en/new-patients', render: newPatientsRender },
  { key: 'insurance', de: '/versicherung', en: '/en/insurance', render: insuranceRender },
  { key: 'faq', de: '/faq', en: '/en/faq', render: faqRender },
  { key: 'contact', de: '/kontakt', en: '/en/contact', render: contactRender },
  { key: 'imprint', de: '/impressum', en: '/en/imprint', render: imprintRender },
  { key: 'privacy', de: '/datenschutz', en: '/en/privacy', render: privacyRender },
  { key: 'cookies', de: '/cookie-einstellungen', en: '/en/cookie-settings', render: cookiesRender },
]

export function apply(ctx: Context): void {
  const site = new SiteService(ctx.content, ctx.practice, ctx.booking, ctx.legal)
  ctx.provide('site', site)

  const publicOrigin = process.env.PUBLIC_ORIGIN
  const app = new Acryl()
  app.use(trimTrailingSlash())
  app.use(
    csrf(
      publicOrigin !== undefined && publicOrigin !== ''
        ? { origin: [publicOrigin.replace(/\/+$/, '')] }
        : { origin: (origin, c) => origin === site.originOf(c.req.raw) || origin === new URL(c.req.url).origin },
    ),
  )
  app.use(async (c, next) => {
    await next()
    if (c.res.headers.get('content-type')?.includes('text/html') === true) {
      c.res.headers.set('x-content-type-options', 'nosniff')
      c.res.headers.set('referrer-policy', 'strict-origin-when-cross-origin')
    }
  })

  const buildCtx = async (request: Request, locale: 'de' | 'en'): Promise<Ctx> => {
    const [texts, info, opening, treatments, practitioners, hero] = await Promise.all([
      site.texts(locale),
      ctx.practice.info(),
      ctx.practice.openingHours(),
      ctx.practice.treatments({ activeOnly: true }),
      ctx.practice.practitioners({ activeOnly: true }),
      ctx.practice.hero(),
    ])
    const prefix = requestPrefix(request)
    return {
      site,
      texts,
      locale,
      info,
      opening,
      treatments,
      practitioners,
      hero,
      consent: site.consentOf(request),
      path: new URL(request.url).pathname,
      origin: site.originOf(request) + prefix,
    }
  }

  const render = (c: RouteContext, made: Ctx, page: PageKey, rendered: PageRender, extra: { altPath?: string; noindex?: boolean } = {}) => {
    const html = site.page({
      request: c.req.raw,
      locale: made.locale,
      texts: made.texts,
      info: made.info,
      opening: made.opening,
      active: page,
      altPath: extra.altPath ?? site.altHref(page, made.locale),
      title: rendered.title,
      ...(rendered.description === undefined ? {} : { description: rendered.description }),
      body: rendered.body,
      ...(rendered.jsonLd === undefined ? {} : { jsonLd: rendered.jsonLd }),
      ...(extra.noindex === true ? { noindex: true } : {}),
    })
    return c.html(html)
  }

  for (const page of PUBLIC_PAGES) {
    for (const locale of ['de', 'en'] as const) {
      app.get(page[locale], async (c) => {
        const made = await buildCtx(c.req.raw, locale)
        const rendered = page.render(made)
        return render(c, made, page.key, rendered)
      })
    }
  }

  for (const locale of ['de', 'en'] as const) {
    const path = locale === 'de' ? '/leistungen/:slug' : '/en/treatments/:slug'
    app.get(path, async (c) => {
      const made = await buildCtx(c.req.raw, locale)
      const treatment = made.treatments.find((item) => item.slug === c.req.param('slug'))
      if (treatment === undefined) {
        const rendered = notFoundRender(made)
        const html = site.page({
          request: c.req.raw,
          locale,
          texts: made.texts,
          info: made.info,
          opening: made.opening,
          altPath: site.href(locale === 'de' ? 'en' : 'de', 'treatments'),
          title: rendered.title,
          body: rendered.body,
          noindex: true,
        })
        return c.html(html, 404)
      }
      const rendered = treatmentDetailRender(made, treatment)
      return render(c, made, 'treatments', rendered, {
        altPath: site.href(locale === 'de' ? 'en' : 'de', 'treatments', treatment.slug),
      })
    })
  }

  // Saving the cookie choice; every button and the cookie page post here.
  app.post('/api/consent', async (c) => {
    const form = await c.req.parseBody()
    const rawChoice = form.choice
    const choice = Array.isArray(rawChoice) ? String(rawChoice.at(-1) ?? '') : String(rawChoice ?? '')
    let externalMedia = false
    if (choice === 'all' || choice === 'external') externalMedia = true
    else if (choice === 'custom') {
      const raw = form.externalMedia
      const flag = Array.isArray(raw) ? raw.at(-1) : raw
      externalMedia = flag === '1' || flag === 'on' || flag === 'true'
    }
    const url = new URL(c.req.url)
    const secure =
      url.protocol === 'https:' || (process.env.TRUST_PROXY === '1' && c.req.header('x-forwarded-proto') === 'https')
    setCookie(c, ctx.legal.cookieName, ctx.legal.encode({ externalMedia }), {
      path: '/',
      maxAge: ctx.legal.maxAge,
      sameSite: 'Lax',
      httpOnly: true,
      secure,
    })
    const prefix = requestPrefix(c.req.raw)
    return c.redirect(ctx.legal.safeRedirect(form.redirect, prefix === '' ? '/' : prefix), 303)
  })

  app.get('/sitemap.xml', async (c) => {
    const prefix = requestPrefix(c.req.raw)
    const origin = site.originOf(c.req.raw) + prefix
    const treatments = await ctx.practice.treatments({ activeOnly: true })
    const entries: string[] = []
    const row = (de: string, en: string) => {
      entries.push(
        `<url><loc>${escapeHtml(origin + de)}</loc><xhtml:link rel="alternate" hreflang="de-AT" href="${escapeHtml(origin + de)}"/><xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(origin + en)}"/></url>`,
        `<url><loc>${escapeHtml(origin + en)}</loc><xhtml:link rel="alternate" hreflang="de-AT" href="${escapeHtml(origin + de)}"/><xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(origin + en)}"/></url>`,
      )
    }
    for (const page of PUBLIC_PAGES) row(page.de, page.en)
    for (const treatment of treatments) row(`/leistungen/${treatment.slug}`, `/en/treatments/${treatment.slug}`)
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join('')}</urlset>\n`
    return c.body(xml, 200, { 'content-type': 'application/xml; charset=utf-8' })
  })

  app.get('/robots.txt', (c) => {
    const prefix = requestPrefix(c.req.raw)
    const origin = site.originOf(c.req.raw)
    return c.body(`User-agent: *\nAllow: ${prefix === '' ? '/' : prefix}\nDisallow: ${prefix}/admin\nSitemap: ${origin}${prefix}/sitemap.xml\n`, 200, {
      'content-type': 'text/plain; charset=utf-8',
    })
  })

  app.get('/favicon.svg', (c) => c.body(FAVICON, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }))
  app.get('/media/hero-poster.svg', (c) =>
    c.body(HERO_POSTER, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }),
  )

  const MIME: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    svg: 'image/svg+xml',
  }
  // Uploaded media (the hero video from the content editor) lives in <app home>/media; served with byte ranges so the video can play.
  app.get('/media/:file', (c) => {
    const file = c.req.param('file') ?? ''
    const match = /^([a-z0-9][a-z0-9-]{0,80})\.(mp4|webm|jpg|jpeg|png|svg)$/.exec(file)
    if (match === null) return c.text('Not found', 404)
    const path = join(ctx.appInstance.home, 'media', file)
    if (!existsSync(path)) return c.text('Not found', 404)
    const mime = MIME[match[2] ?? ''] ?? 'application/octet-stream'
    const size = statSync(path).size
    const stream = (start: number, end: number): ReadableStream<Uint8Array> =>
      Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>
    const headers = { 'content-type': mime, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=3600' }
    if (size === 0) return c.body(new Uint8Array(0), 200, { ...headers, 'content-length': '0' })
    const range = c.req.header('range')
    if (range !== undefined) {
      const parts = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
      if (parts !== null) {
        const start = parts[1] === '' ? Math.max(0, size - Number(parts[2])) : Number(parts[1])
        const end = parts[2] === '' || parts[1] === '' ? size - 1 : Math.min(size - 1, Number(parts[2]))
        if (Number.isInteger(start) && Number.isInteger(end) && start <= end && start < size) {
          return c.body(stream(start, end), 206, {
            ...headers,
            'content-length': String(end - start + 1),
            'content-range': `bytes ${String(start)}-${String(end)}/${String(size)}`,
          })
        }
      }
    }
    return c.body(stream(0, size - 1), 200, { ...headers, 'content-length': String(size) })
  })

  app.notFound(async (c) => {
    const path = new URL(c.req.url).pathname
    const locale: 'de' | 'en' = path.startsWith('/en') ? 'en' : 'de'
    const made = await buildCtx(c.req.raw, locale)
    const rendered = notFoundRender(made)
    const html = site.page({
      request: c.req.raw,
      locale,
      texts: made.texts,
      info: made.info,
      opening: made.opening,
      altPath: site.href(locale === 'de' ? 'en' : 'de', 'home'),
      title: rendered.title,
      body: rendered.body,
      noindex: true,
    })
    return c.html(html, 404)
  })

  ctx.router.route('/', app)
}
