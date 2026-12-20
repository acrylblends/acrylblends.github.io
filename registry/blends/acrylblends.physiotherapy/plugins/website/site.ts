/** The public site's layout: head/SEO, header, footer, hero, cookie banner and shared HTML helpers. */
import type { BookingService } from '../booking/index.ts'
import type { ContentService } from '../content/index.ts'
import type { Consent, LegalService } from '../legal/index.ts'
import type { HeroSetting, Locale, OpeningRule, PracticeInfo, PracticeService } from '../practice/index.ts'
import { SITE_CSS } from './styles.ts'

export type PageKey = 'home' | 'treatments' | 'team' | 'practice' | 'newPatients' | 'insurance' | 'faq' | 'contact' | 'booking' | 'imprint' | 'privacy' | 'cookies' | 'login'

export const PATHS: Record<PageKey, { readonly de: string; readonly en: string }> = {
  home: { de: '/', en: '/en' },
  treatments: { de: '/leistungen', en: '/en/treatments' },
  team: { de: '/team', en: '/en/team' },
  practice: { de: '/praxis', en: '/en/practice' },
  newPatients: { de: '/neu-patienten', en: '/en/new-patients' },
  insurance: { de: '/versicherung', en: '/en/insurance' },
  faq: { de: '/faq', en: '/en/faq' },
  contact: { de: '/kontakt', en: '/en/contact' },
  booking: { de: '/termin', en: '/en/booking' },
  imprint: { de: '/impressum', en: '/en/imprint' },
  privacy: { de: '/datenschutz', en: '/en/privacy' },
  cookies: { de: '/cookie-einstellungen', en: '/en/cookie-settings' },
  login: { de: '/admin/anmeldung', en: '/admin/anmeldung' },
}

export interface PageInput {
  readonly request: Request
  readonly locale: Locale
  readonly texts: Record<string, string>
  readonly info: PracticeInfo
  readonly opening: readonly OpeningRule[]
  readonly active?: PageKey
  readonly altPath: string
  readonly title: string
  readonly description?: string
  readonly body: string
  readonly jsonLd?: readonly Record<string, unknown>[]
  readonly noindex?: boolean
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char)
}

/** The prefix the app is mounted under when the frame or a WebBoxes box serves it (`/app`); empty on its own server. */
export function requestPrefix(request: Request): string {
  const pathname = new URL(request.url).pathname
  return pathname === '/app' || pathname.startsWith('/app/') ? '/app' : ''
}

/** Rewrites root-relative href, action, src, poster and CSS url('/...') to live under the mount prefix. */
export function withPrefix(html: string, prefix: string): string {
  if (prefix === '') return html
  return html
    .replace(/(\s(?:href|action|src|poster))="\/(?!\/)/g, `$1="${prefix}/`)
    .replace(/url\((['"])\/(?!\/)/g, `url($1${prefix}/`)
}

/** The public origin, https for a public host even behind a TLS proxy that does not forward the protocol header. */
export function publicOriginOf(request: Request): string {
  const configured = (process.env.PUBLIC_ORIGIN ?? '').trim()
  if (configured !== '') return configured.replace(/\/+$/, '')
  const url = new URL(request.url)
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const local = host.startsWith('localhost') || host.startsWith('127.') || host.startsWith('[::1]') || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
  const proto = forwarded !== undefined && forwarded !== '' ? forwarded : url.protocol === 'https:' ? 'https' : local ? 'http' : 'https'
  return `${proto}://${host}`
}

/** Replaces {placeholder} tokens in a content text. */
export function fill(text: string, values: Record<string, string | number>): string {
  let result = text
  for (const [key, value] of Object.entries(values)) result = result.replaceAll(`{${key}}`, String(value))
  return result
}

/** Extracts the 11-character video id from a YouTube link (youtu.be, watch, shorts, embed, live) or undefined. */
export function youtubeVideoId(url: string): string | undefined {
  const value = url.trim()
  if (value === '') return undefined
  const patterns = [
    /^[A-Za-z0-9_-]{11}$/,
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(value)
    if (match !== null && match[1] !== undefined) return match[1]
  }
  return undefined
}

export const PHYSIO_MARK = `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#0e5a51"/><circle cx="29" cy="13.5" r="3.6" fill="#f7f3ea"/><path d="M17 39c2-8 6-12 12-13l7 2M29 26c-1 6-2 10-7 14M30 27l7 10" stroke="#f7f3ea" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`

export const HERO_ART = `<svg viewBox="0 0 1440 780" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="width:100%;height:100%;display:block"><defs><radialGradient id="g1" cx="78%" cy="18%" r="55%"><stop offset="0%" stop-color="#7fd3c0" stop-opacity=".55"/><stop offset="100%" stop-color="#7fd3c0" stop-opacity="0"/></radialGradient><radialGradient id="g2" cx="8%" cy="88%" r="50%"><stop offset="0%" stop-color="#e3a375" stop-opacity=".35"/><stop offset="100%" stop-color="#e3a375" stop-opacity="0"/></radialGradient></defs><rect width="1440" height="780" fill="url(#g1)"/><rect width="1440" height="780" fill="url(#g2)"/><g fill="none" stroke="#ffffff" stroke-opacity=".10" stroke-width="1.5"><circle cx="1180" cy="170" r="210"/><circle cx="1180" cy="170" r="310"/><circle cx="1180" cy="170" r="420"/><path d="M0 640 C 260 560 440 700 720 630 S 1220 560 1440 650"/><path d="M0 700 C 300 620 520 760 800 690 S 1260 620 1440 700"/></g><g transform="translate(1040 90) scale(2.6)" opacity=".14"><path d="<circle cx="29" cy="13.5" r="3.6" fill="#ffffff"/><path d="M17 39c2-8 6-12 12-13l7 2M29 26c-1 6-2 10-7 14M30 27l7 10" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>" fill="#ffffff"/></g></svg>`

const ICONS: Record<string, string> = {
  clock: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/></svg>',
  plan: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10l3 3v13H7z"/><path d="M9 11h8M9 15h6"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 22 2 14 2 5c0-1 1-1 2-1z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>',
  euro: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7a6 6 0 1 0 0 10"/><path d="M5 11h9M5 14h9"/></svg>',
}

export function icon(name: keyof typeof ICONS): string {
  return ICONS[name] ?? ''
}

export class SiteService {
  private readonly content: ContentService
  private readonly practice: PracticeService
  private readonly booking: BookingService
  private readonly legal: LegalService

  constructor(content: ContentService, practice: PracticeService, booking: BookingService, legal: LegalService) {
    this.content = content
    this.practice = practice
    this.booking = booking
    this.legal = legal
  }

  texts(locale: Locale): Promise<Record<string, string>> {
    return this.content.all(locale)
  }

  href(locale: Locale, key: PageKey, slug?: string): string {
    const base = PATHS[key][locale]
    if (key === 'treatments' && slug !== undefined) return `${base}/${slug}`
    return base
  }

  altHref(key: PageKey, locale: Locale): string {
    return PATHS[key][locale === 'de' ? 'en' : 'de']
  }

  /** The site's public origin, for canonical links, sitemaps and emails. */
  originOf(request: Request): string {
    return publicOriginOf(request)
  }

  consentOf(request: Request): Consent {
    return this.legal.consentFrom(request.headers.get('cookie'))
  }

  hoursRows(opening: readonly OpeningRule[], locale: Locale): { weekday: number; day: string; text: string; closed: boolean }[] {
    return [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
      const windows = opening.filter((window) => window.weekday === weekday)
      const text =
        windows.length === 0
          ? locale === 'de'
            ? 'geschlossen'
            : 'closed'
          : windows.map((window) => `${this.practice.formatTime(window.startMin)}-${this.practice.formatTime(window.endMin)}`).join(', ')
      return { weekday, day: this.practice.weekdayLabel(weekday, locale), text, closed: windows.length === 0 }
    })
  }

  hoursList(opening: readonly OpeningRule[], locale: Locale): string {
    return `<ul class="dc-hours">${this.hoursRows(opening, locale)
      .map((row) => `<li><span class="dc-day">${escapeHtml(row.day)}</span><span${row.closed ? ' class="dc-closed"' : ''}>${escapeHtml(row.text)}</span></li>`)
      .join('')}</ul>`
  }

  practiceJsonLd(info: PracticeInfo, opening: readonly OpeningRule[], texts: Record<string, string>, origin: string): Record<string, unknown> {
    const dayNames = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    const hours = [1, 2, 3, 4, 5, 6, 7].flatMap((weekday) =>
      opening
        .filter((window) => window.weekday === weekday)
        .map((window) => ({
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: `https://schema.org/${dayNames[weekday] ?? ''}`,
          opens: this.practice.formatTime(window.startMin),
          closes: this.practice.formatTime(window.endMin),
        })),
    )
    const lat = Number(info.mapLat)
    const lng = Number(info.mapLng)
    return {
      '@context': 'https://schema.org',
      '@type': 'MedicalBusiness',
      medicalSpecialty: 'Physiotherapy',
      name: info.name,
      description: texts['site.description'] ?? '',
      url: `${origin}/`,
      telephone: info.phone,
      email: info.email,
      address: {
        '@type': 'PostalAddress',
        streetAddress: info.street,
        postalCode: info.zip,
        addressLocality: info.city,
        addressCountry: 'AT',
      },
      ...(Number.isFinite(lat) && Number.isFinite(lng) && info.mapLat !== '' && info.mapLng !== ''
        ? { geo: { '@type': 'GeoCoordinates', latitude: lat, longitude: lng } }
        : {}),
      openingHoursSpecification: hours,
      availableLanguage: ['de', 'en'],
      areaServed: info.city,
    }
  }

  faqJsonLd(texts: Record<string, string>): Record<string, unknown> {
    const items: Array<Record<string, unknown>> = []
    for (let index = 1; index <= 7; index += 1) {
      const question = texts[`faq.item${String(index)}.question`]
      const answer = texts[`faq.item${String(index)}.answer`]
      if (question !== undefined && answer !== undefined)
        items.push({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })
    }
    return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items }
  }

  /** The hero markup: an editable YouTube background (gated behind external-media consent), an uploaded file, or the gradient artwork. */
  heroHtml(hero: HeroSetting, consent: Consent, texts: Record<string, string>, locale: Locale, currentPath: string, info: PracticeInfo): string {
    const videoId = hero.kind === 'youtube' ? youtubeVideoId(hero.youtubeUrl) : undefined
    const poster = `/media/hero-poster.svg`
    let media = ''
    let videoAction = ''
    if (videoId !== undefined) {
      if (consent.externalMedia) {
        const params = new URLSearchParams({
          autoplay: '1',
          mute: '1',
          controls: '0',
          loops: '1',
          playlist: videoId,
          playsinline: '1',
          rel: '0',
          modestbranding: '1',
          start: String(hero.startSeconds),
        })
        if (!hero.loop) params.delete('loops')
        media = `<div class="dc-hero-media"><iframe src="https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}" title="${escapeHtml(locale === 'de' ? 'Hintergrundvideo der Praxis' : 'Practice background video')}" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" tabindex="-1" aria-hidden="true"></iframe></div>`
      } else {
        videoAction = `<div class="dc-hero-video-btn"><form method="post" action="/api/consent"><input type="hidden" name="choice" value="external"><input type="hidden" name="redirect" value="${escapeHtml(currentPath)}"><button class="dc-btn dc-btn-ghost dc-btn-sm" type="submit">▶ ${escapeHtml(texts['home.hero.videoLoad'] ?? 'Video laden')}</button></form><span class="dc-video-note">${escapeHtml(texts['home.hero.videoNote'] ?? '')}</span></div>`
      }
    } else if (hero.kind === 'file' && hero.file.trim() !== '') {
      media = `<div class="dc-hero-media"><video autoplay muted loop playsinline poster="${poster}"><source src="/media/${encodeURIComponent(hero.file)}" type="video/mp4"></video></div>`
    }
    return `<section class="dc-hero" aria-labelledby="dc-hero-title">${media}<div class="dc-hero-art" style="background-image:url('${poster}');background-size:cover;background-position:center">${HERO_ART}</div><div class="dc-wrap dc-hero-in"><p class="dc-hero-kicker">${escapeHtml(texts['home.hero.kicker'] ?? '')}</p><h1 id="dc-hero-title">${escapeHtml(texts['home.hero.title'] ?? info.name)}</h1><p class="dc-hero-sub">${escapeHtml(texts['home.hero.subtitle'] ?? '')}</p><div class="dc-hero-ctas"><a class="dc-btn dc-btn-primary" href="${this.href(locale, 'booking')}">${escapeHtml(texts['home.hero.ctaBook'] ?? '')}</a><a class="dc-hero-call" href="tel:${escapeHtml(info.phone.replace(/[^+0-9]/g, ''))}">${icon('phone')}<span>${escapeHtml(texts['home.hero.ctaCall'] ?? '')}: ${escapeHtml(info.phone)}</span></a></div>${videoAction}</div></section>`
  }

  page(input: PageInput): string {
    const { request, locale, texts, info, opening, active, altPath, title, body, jsonLd, noindex } = input
    const origin = this.originOf(request)
    const consent = this.consentOf(request)
    const prefix = requestPrefix(request)
    const pathname = new URL(request.url).pathname
    const url = `${origin}${pathname}`
    const other = locale === 'de' ? 'en' : 'de'
    const alternate = `${origin}${prefix}${altPath}`
    const description = input.description ?? texts['site.description'] ?? ''
    const fullTitle = title === '' ? info.name : `${title} · ${info.name}`
    const navItems: Array<[PageKey, string]> = [
      ['treatments', 'nav.treatments'],
      ['team', 'nav.team'],
      ['practice', 'nav.practice'],
      ['newPatients', 'nav.newPatients'],
      ['insurance', 'nav.insurance'],
      ['faq', 'nav.faq'],
      ['contact', 'nav.contact'],
    ]
    const navHtml = navItems
      .map(([key, labelKey]) => `<a href="${this.href(locale, key)}"${active === key ? ' aria-current="page"' : ''}>${escapeHtml(texts[labelKey] ?? key)}</a>`)
      .join('')
    const menuNav = navItems
      .map(([key, labelKey]) => `<a href="${this.href(locale, key)}"${active === key ? ' aria-current="page"' : ''}>${escapeHtml(texts[labelKey] ?? key)}</a>`)
      .join('')
    const phoneHref = `tel:${escapeHtml(info.phone.replace(/[^+0-9]/g, ''))}`
    const jsonLdScripts = (jsonLd ?? [])
      .map((item) => `<script type="application/ld+json">${JSON.stringify(item).replaceAll('<', '\\u003c')}</script>`)
      .join('')
    const langLabel = texts['lang.switchLabel'] ?? (other === 'en' ? 'English' : 'Deutsch')
    const cookieHtml = consent.decided
      ? ''
      : `<aside class="dc-cookie" role="region" aria-label="${escapeHtml(texts['legal.cookies.title'] ?? 'Cookies')}"><p>${escapeHtml(texts['legal.cookies.bannerText'] ?? '')} <a href="${this.href(locale, 'cookies')}">${escapeHtml(texts['legal.cookies.more'] ?? '')}</a></p><div class="dc-cookie-actions"><form method="post" action="/api/consent"><input type="hidden" name="choice" value="essential"><input type="hidden" name="redirect" value="${escapeHtml(pathname)}"><button class="dc-btn dc-btn-outline dc-btn-sm" type="submit">${escapeHtml(texts['legal.cookies.rejectAll'] ?? '')}</button></form><form method="post" action="/api/consent"><input type="hidden" name="choice" value="all"><input type="hidden" name="redirect" value="${escapeHtml(pathname)}"><button class="dc-btn dc-btn-primary dc-btn-sm" type="submit">${escapeHtml(texts['legal.cookies.acceptAll'] ?? '')}</button></form></div></aside>`
    const footerHours = this.hoursList(opening, locale)
    const year = new Date().getFullYear()
    const html = `<!doctype html>
<html lang="${locale === 'de' ? 'de-AT' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<link rel="canonical" href="${escapeHtml(url)}">
<link rel="alternate" hreflang="${locale === 'de' ? 'de-AT' : 'en'}" href="${escapeHtml(url)}">
<link rel="alternate" hreflang="${other === 'de' ? 'de-AT' : 'en'}" href="${escapeHtml(alternate)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${escapeHtml(info.name)}">
<meta property="og:title" content="${escapeHtml(fullTitle)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:locale" content="${locale === 'de' ? 'de_AT' : 'en_GB'}">
<meta name="theme-color" content="#0e5a51">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script>try{var t=localStorage.getItem('dc-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
${jsonLdScripts}
<style>${SITE_CSS}</style>
</head>
<body>
<a class="dc-skip" href="#main">${escapeHtml(texts['a11y.skip'] ?? '')}</a>
<header class="dc-header">
  <div class="dc-wrap dc-header-in">
    <a class="dc-brand" href="${this.href(locale, 'home')}" aria-label="${escapeHtml(info.name)}">${PHYSIO_MARK}<span>${escapeHtml(info.name)}<small>${escapeHtml(texts['site.brandSubtitle'] ?? (locale === 'de' ? 'Physiotherapie in Wien' : 'Physiotherapy in Vienna'))}</small></span></a>
    <nav class="dc-nav" aria-label="${locale === 'de' ? 'Hauptnavigation' : 'Main navigation'}">${navHtml}</nav>
    <div class="dc-actions">
      <a class="dc-icon-btn dc-lang" href="${escapeHtml(altPath)}" hreflang="${other === 'de' ? 'de-AT' : 'en'}" lang="${other === 'de' ? 'de-AT' : 'en'}" aria-label="${escapeHtml(langLabel)}">${other === 'de' ? 'DE' : 'EN'}</a>
      <button class="dc-icon-btn" id="dc-theme" type="button" aria-label="${escapeHtml(texts['theme.toggle'] ?? '')}" title="${escapeHtml(texts['theme.toggle'] ?? '')}">◐</button>
      <a class="dc-btn dc-btn-primary dc-btn-sm dc-cta" href="${this.href(locale, 'booking')}">${escapeHtml(texts['nav.book'] ?? '')}</a>
      <details class="dc-menu">
        <summary class="dc-icon-btn" aria-label="${locale === 'de' ? 'Menü öffnen' : 'Open menu'}">☰</summary>
        <nav class="dc-menu-panel" aria-label="${locale === 'de' ? 'Menü' : 'Menu'}">${menuNav}<a href="${this.href(locale, 'booking')}"><strong>${escapeHtml(texts['nav.book'] ?? '')}</strong></a><a href="${phoneHref}">${escapeHtml(info.phone)}</a><a href="${escapeHtml(altPath)}" hreflang="${other === 'de' ? 'de-AT' : 'en'}">${escapeHtml(langLabel)}</a></nav>
      </details>
    </div>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="dc-footer">
  <div class="dc-wrap">
    <div class="dc-footer-grid">
      <div>
        <a class="dc-brand" href="${this.href(locale, 'home')}" style="color:#fff">${PHYSIO_MARK}<span>${escapeHtml(info.name)}</span></a>
        <p style="margin-top:.9rem;color:#b8d0ca;font-size:.94rem">${escapeHtml(texts['site.tagline'] ?? '')}</p>
      </div>
      <div>
        <h3>${escapeHtml(texts['footer.contactTitle'] ?? 'Kontakt')}</h3>
        <ul>
          <li>${escapeHtml(info.street)}<br>${escapeHtml(info.zip)} ${escapeHtml(info.city)}</li>
          <li><a href="${phoneHref}">${escapeHtml(info.phone)}</a></li>
          <li><a href="mailto:${escapeHtml(info.email)}">${escapeHtml(info.email)}</a></li>
        </ul>
      </div>
      <div>
        <h3>${escapeHtml(texts['footer.hoursTitle'] ?? 'Ordinationszeiten')}</h3>
        ${footerHours}
      </div>
      <div>
        <h3>${escapeHtml(texts['footer.linksTitle'] ?? 'Praxis')}</h3>
        <ul>
          <li><a href="${this.href(locale, 'treatments')}">${escapeHtml(texts['nav.treatments'] ?? '')}</a></li>
          <li><a href="${this.href(locale, 'team')}">${escapeHtml(texts['nav.team'] ?? '')}</a></li>
          <li><a href="${this.href(locale, 'newPatients')}">${escapeHtml(texts['nav.newPatients'] ?? '')}</a></li>
          <li><a href="${this.href(locale, 'insurance')}">${escapeHtml(texts['nav.insurance'] ?? '')}</a></li>
          <li><a href="${this.href(locale, 'faq')}">${escapeHtml(texts['nav.faq'] ?? '')}</a></li>
          <li><a href="${this.href(locale, 'contact')}">${escapeHtml(texts['nav.contact'] ?? '')}</a></li>
        </ul>
      </div>
      <div>
        <h3>${escapeHtml(texts['footer.legalTitle'] ?? 'Rechtliches')}</h3>
        <ul>
          <li><a href="${this.href(locale, 'imprint')}">${escapeHtml(texts['footer.imprint'] ?? 'Impressum')}</a></li>
          <li><a href="${this.href(locale, 'privacy')}">${escapeHtml(texts['footer.privacy'] ?? 'Datenschutz')}</a></li>
          <li><a href="${this.href(locale, 'cookies')}">${escapeHtml(texts['footer.cookieSettings'] ?? 'Cookies')}</a></li>
          <li><a href="${this.href(locale, 'login')}">${escapeHtml(texts['nav.login'] ?? 'Team-Login')}</a></li>
        </ul>
      </div>
    </div>
    <div class="dc-footer-bottom">
      <span>© ${String(year)} ${escapeHtml(info.name)}</span>
      <span>${escapeHtml(texts['footer.demoNote'] ?? '')}</span>
    </div>
  </div>
</footer>
${cookieHtml}
<script>
(function(){var b=document.getElementById('dc-theme');if(!b)return;b.addEventListener('click',function(){var r=document.documentElement;var cur=r.getAttribute('data-theme');var sys=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var next=(cur||sys)==='dark'?'light':'dark';r.setAttribute('data-theme',next);try{localStorage.setItem('dc-theme',next)}catch(e){}});})();
</script>
</body>
</html>`
    return withPrefix(html, prefix)
  }
}
