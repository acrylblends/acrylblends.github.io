/** The public pages, rendered server-side from the content catalog, the practice data and the booking availability. */
import type { Treatment } from '../practice/index.ts'
import { escapeHtml, fill, icon, type PageKey, type SiteService } from './site.ts'

export interface Ctx {
  readonly site: SiteService
  readonly texts: Record<string, string>
  readonly locale: 'de' | 'en'
  readonly info: import('../practice/index.ts').PracticeInfo
  readonly opening: readonly import('../practice/index.ts').OpeningRule[]
  readonly treatments: readonly Treatment[]
  readonly practitioners: readonly import('../practice/index.ts').Practitioner[]
  readonly hero: import('../practice/index.ts').HeroSetting
  readonly consent: import('../legal/index.ts').Consent
  readonly path: string
  readonly origin: string
}

export interface PageRender {
  readonly title: string
  readonly description?: string
  readonly body: string
  readonly jsonLd?: readonly Record<string, unknown>[]
}

const t = (ctx: Ctx, key: string): string => ctx.texts[key] ?? ''
const e = escapeHtml

function fragments(ctx: Ctx, key: string): string[] {
  const value = t(ctx, key).trim()
  if (value === '') return []
  return value.split(/\n{2,}/).map((part) => part.trim()).filter((part) => part !== '')
}

function prose(ctx: Ctx, key: string): string {
  return fragments(ctx, key)
    .map((part) => `<p>${escapeHtml(part).replaceAll('\n', '<br>')}</p>`)
    .join('')
}

function phoneHref(phone: string): string {
  return `tel:${escapeHtml(phone.replace(/[^+0-9]/g, ''))}`
}

function sectionHead(ctx: Ctx, kickerKey: string, titleKey: string, introKey?: string): string {
  return `<div class="dc-section-head">${kickerKey === '' ? '' : `<p class="dc-kicker">${e(t(ctx, kickerKey))}</p>`}<h2>${e(t(ctx, titleKey))}</h2>${introKey === undefined ? '' : `<p class="dc-lead">${e(t(ctx, introKey))}</p>`}</div>`
}

function pageHead(ctx: Ctx, titleKey: string, introKey: string, crumb?: { labelKey: string; pageKey: PageKey }): string {
  return `<section class="dc-page-head"><div class="dc-wrap">${crumb === undefined ? '' : `<nav class="dc-breadcrumb" aria-label="Breadcrumb"><a href="${ctx.site.href(ctx.locale, 'home')}">${e(t(ctx, 'nav.home'))}</a><span aria-hidden="true">/</span><a href="${ctx.site.href(ctx.locale, crumb.pageKey)}">${e(t(ctx, crumb.labelKey))}</a></nav>`}<h1>${e(t(ctx, titleKey))}</h1>${introKey === '' ? '' : `<p class="dc-lead">${e(t(ctx, introKey))}</p>`}</div></section>`
}

function ctaBand(ctx: Ctx, titleKey: string, textKey: string, buttonKey = 'home.cta.button', buttonHref?: string): string {
  const href = buttonHref ?? ctx.site.href(ctx.locale, 'booking')
  return `<section class="dc-section"><div class="dc-wrap"><div class="dc-cta-band"><div><h2>${e(t(ctx, titleKey))}</h2><p>${e(t(ctx, textKey))}</p></div><div class="dc-actions"><a class="dc-btn dc-btn-primary" href="${href}">${e(t(ctx, buttonKey))}</a><a class="dc-btn dc-btn-ghost" href="${phoneHref(ctx.info.phone)}">${e(t(ctx, 'home.hero.ctaCall'))} · ${e(ctx.info.phone)}</a></div></div></div></section>`
}

function treatmentName(treatment: Treatment, locale: 'de' | 'en'): string {
  return locale === 'de' ? treatment.nameDe : treatment.nameEn
}

function treatmentDescription(treatment: Treatment, locale: 'de' | 'en'): string {
  return locale === 'de' ? treatment.descriptionDe : treatment.descriptionEn
}

function treatmentPrice(treatment: Treatment, locale: 'de' | 'en'): string {
  return locale === 'de' ? treatment.priceTextDe : treatment.priceTextEn
}

function durationText(ctx: Ctx, minutes: number): string {
  return ctx.locale === 'de' ? `${String(minutes)} Min.` : `${String(minutes)} min`
}

function treatmentCard(ctx: Ctx, treatment: Treatment): string {
  const name = treatmentName(treatment, ctx.locale)
  if (treatment.emergency) {
    return `<article class="dc-treatment" style="border-color: color-mix(in srgb, var(--danger) 40%, var(--border));background: var(--danger-soft)"><span class="dc-chip dc-chip-danger">${e(t(ctx, 'treatments.notBookable'))}</span><h3>${e(name)}</h3><p class="dc-card-muted">${e(treatmentDescription(treatment, ctx.locale))}</p><div class="dc-meta"><a class="dc-btn dc-btn-danger dc-btn-sm" href="${phoneHref(ctx.info.phone)}">${e(t(ctx, 'home.hero.ctaCall'))}: ${e(ctx.info.phone)}</a></div></article>`
  }
  return `<a class="dc-treatment" href="${ctx.site.href(ctx.locale, 'treatments', treatment.slug)}"><h3>${e(name)}</h3><p class="dc-card-muted">${e(treatmentDescription(treatment, ctx.locale))}</p><div class="dc-meta"><span class="dc-chip dc-chip-primary">${e(t(ctx, 'treatments.durationLabel'))}: ${e(durationText(ctx, treatment.durationMin))}</span>${treatment.homeVisit ? `<span class="dc-chip">${e(t(ctx, 'treatments.homeVisitLabel'))}</span>` : ''}<span class="dc-chip">${e(treatmentPrice(treatment, ctx.locale))}</span></div></a>`
}

function personCard(ctx: Ctx, practitioner: import('../practice/index.ts').Practitioner): string {
  const initials = practitioner.name
    .replace(/,.*$/, '')
    .split(/\s+/)
    .filter((part) => part.length > 0 && !part.endsWith('.'))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  const role = ctx.locale === 'de' ? practitioner.roleDe : practitioner.roleEn
  const specialty = ctx.locale === 'de' ? practitioner.specialtyDe : practitioner.specialtyEn
  const bio = ctx.locale === 'de' ? practitioner.bioDe : practitioner.bioEn
  return `<article class="dc-card dc-person"><div class="dc-avatar" aria-hidden="true">${e(initials)}</div><h3>${e(practitioner.name)}</h3><p class="dc-role">${e(role)}</p>${specialty === '' ? '' : `<p class="dc-spec">${e(t(ctx, 'team.specialtyLabel'))}: ${e(specialty)}</p>`}<p>${e(bio)}</p></article>`
}

function emergencyCard(ctx: Ctx): string {
  return `<div class="dc-emergency"><h3>${e(t(ctx, 'home.emergency.title'))}</h3><p>${e(t(ctx, 'home.emergency.text'))}</p><a class="dc-phone" href="${phoneHref(ctx.info.emergencyPhone)}">${icon('phone')}<span>${e(ctx.info.emergencyPhone)}</span></a><div style="font-size:.9rem">${e(ctx.info.emergencyService)} · <a href="${phoneHref(ctx.info.phone)}">${e(t(ctx, 'home.hero.ctaCall'))}: ${e(ctx.info.phone)}</a></div></div>`
}

function hoursCard(ctx: Ctx, withNote = true): string {
  return `<div class="dc-card"><h3>${e(t(ctx, 'home.hours.title'))}</h3>${withNote ? `<p class="dc-card-muted">${e(t(ctx, 'home.hours.note'))}</p>` : ''}${ctx.site.hoursList(ctx.opening, ctx.locale)}</div>`
}

function faqItems(ctx: Ctx, limit: number): string {
  const items: string[] = []
  for (let index = 1; index <= 7 && index <= limit; index += 1) {
    const question = ctx.texts[`faq.item${String(index)}.question`]
    const answer = ctx.texts[`faq.item${String(index)}.answer`]
    if (question === undefined || answer === undefined) continue
    items.push(`<details><summary>${e(question)}</summary><div>${escapeHtml(answer).replaceAll('\n', '<br>')}</div></details>`)
  }
  return `<div class="dc-faq">${items.join('')}</div>`
}

function contactCards(ctx: Ctx): string {
  return `<div class="dc-grid dc-grid-2">
    <div class="dc-card"><h3>${e(t(ctx, 'contact.addressTitle'))}</h3><p>${e(ctx.info.name)}<br>${e(ctx.info.street)}<br>${e(ctx.info.zip)} ${e(ctx.info.city)}</p><p style="margin:0"><a href="${ctx.site.href(ctx.locale, 'contact')}">${e(t(ctx, 'home.location.cta'))}</a></p></div>
    <div class="dc-card"><h3>${e(t(ctx, 'contact.phoneTitle'))}</h3><p><a class="dc-btn dc-btn-primary dc-btn-sm" href="${phoneHref(ctx.info.phone)}">${icon('phone')} ${e(ctx.info.phone)}</a></p><p class="dc-card-muted" style="margin:0"><a href="mailto:${e(ctx.info.email)}">${e(ctx.info.email)}</a></p></div>
  </div>`
}

// ---------------------------------------------------------------- pages

export function homeRender(ctx: Ctx): PageRender {
  const active = ctx.treatments.filter((treatment) => treatment.active)
  const bookable = active.filter((treatment) => !treatment.emergency)
  const values = [1, 2, 3, 4]
    .map((index) => {
      const icons = ['chat', 'plan', 'euro', 'phone']
      return `<article class="dc-card dc-value"><div class="dc-icon">${icon(icons[index - 1] ?? 'chat')}</div><h3>${e(t(ctx, `home.value${String(index)}.title`))}</h3><p class="dc-card-muted">${e(t(ctx, `home.value${String(index)}.text`))}</p></article>`
    })
    .join('')
  const body = `
${ctx.site.heroHtml(ctx.hero, ctx.consent, ctx.texts, ctx.locale, ctx.path, ctx.info)}
<section class="dc-section" style="padding-top: clamp(1.2rem, 3vw, 2rem)"><div class="dc-wrap"><div class="dc-trust">
  <div>${icon('shield')}<div><strong>${e(t(ctx, 'home.value3.title'))}</strong><span>${e(t(ctx, 'home.trust.insurers'))}</span></div></div>
  <div>${icon('pin')}<div><strong>${e(t(ctx, 'home.location.title'))}</strong><span>${e(ctx.info.street)}, ${e(ctx.info.zip)} ${e(ctx.info.city)}</span></div></div>
  <div>${icon('phone')}<div><strong>${e(t(ctx, 'home.emergency.title'))}</strong><span><a href="${phoneHref(ctx.info.emergencyPhone)}">${e(ctx.info.emergencyPhone)}</a></span></div></div>
</div></div></section>

<section class="dc-section dc-section-soft"><div class="dc-wrap">
  ${sectionHead(ctx, 'home.promise.kicker', 'home.promise.title')}
  <p class="dc-lead" style="max-width:72ch">${e(t(ctx, 'home.promise.text'))}</p>
  <div class="dc-grid dc-grid-4" style="margin-top:2rem">${values}</div>
</div></section>

<section class="dc-section"><div class="dc-wrap">
  <div class="dc-head-row">${sectionHead(ctx, 'nav.treatments', 'home.treatments.title', 'home.treatments.intro')}<a class="dc-link-more" href="${ctx.site.href(ctx.locale, 'treatments')}">${e(t(ctx, 'home.treatments.all'))} →</a></div>
  <div class="dc-treatment-list">${bookable.filter((treatment) => treatment.bookableOnline).map((treatment) => treatmentCard(ctx, treatment)).join('')}</div>
  <div style="margin-top:1.2rem">${active.filter((treatment) => treatment.emergency).map((treatment) => treatmentCard(ctx, treatment)).join('')}</div>
</div></section>

<section class="dc-section dc-section-soft"><div class="dc-wrap">
  <div class="dc-head-row">${sectionHead(ctx, 'nav.team', 'home.team.title', 'home.team.intro')}<a class="dc-link-more" href="${ctx.site.href(ctx.locale, 'team')}">${e(t(ctx, 'home.team.all'))} →</a></div>
  <div class="dc-grid dc-grid-3">${ctx.practitioners.map((practitioner) => personCard(ctx, practitioner)).join('')}</div>
</div></section>

<section class="dc-section"><div class="dc-wrap">
  <div class="dc-two-col">${hoursCard(ctx)}${emergencyCard(ctx)}</div>
</div></section>

<section class="dc-section dc-section-soft"><div class="dc-wrap">
  <div class="dc-head-row">${sectionHead(ctx, '', 'home.faq.title', 'home.faq.intro')}<a class="dc-link-more" href="${ctx.site.href(ctx.locale, 'faq')}">${e(t(ctx, 'home.faq.all'))} →</a></div>
  ${faqItems(ctx, 4)}
</div></section>

<section class="dc-section"><div class="dc-wrap">
  ${sectionHead(ctx, 'nav.contact', 'home.location.title')}
  <p class="dc-lead" style="max-width:66ch">${e(t(ctx, 'home.location.text'))}</p>
  <div style="margin-top:1.5rem">${contactCards(ctx)}</div>
</div></section>
${ctaBand(ctx, 'home.cta.title', 'home.cta.text')}
`
  return {
    title: '',
    description: t(ctx, 'site.description'),
    body,
    jsonLd: [ctx.site.practiceJsonLd(ctx.info, ctx.opening, ctx.texts, ctx.origin), ctx.site.faqJsonLd(ctx.texts)],
  }
}

export function treatmentsRender(ctx: Ctx): PageRender {
  const active = ctx.treatments.filter((treatment) => treatment.active)
  const body = `
${pageHead(ctx, 'treatments.title', 'treatments.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap">
  <div class="dc-treatment-list">${active.map((treatment) => treatmentCard(ctx, treatment)).join('')}</div>
</div></section>
${ctaBand(ctx, 'treatments.ctaTitle', 'treatments.ctaText')}
`
  return { title: t(ctx, 'treatments.title'), body }
}

export function treatmentDetailRender(ctx: Ctx, treatment: Treatment): PageRender {
  const name = treatmentName(treatment, ctx.locale)
  const others = ctx.treatments.filter((item) => item.active && item.id !== treatment.id && !item.emergency).slice(0, 4)
  const bookHref = `${ctx.site.href(ctx.locale, 'booking')}?treatment=${encodeURIComponent(treatment.slug)}`
  const actions = treatment.emergency
    ? `<div class="dc-emergency"><h3>${e(t(ctx, 'booking.emergencyTitle'))}</h3><p>${e(t(ctx, 'booking.emergencyText'))}</p><a class="dc-phone" href="${phoneHref(ctx.info.phone)}">${icon('phone')}<span>${e(ctx.info.phone)}</span></a><p style="margin:0">${e(t(ctx, 'treatments.emergencyText'))}</p></div>`
    : treatment.bookableOnline
      ? `<a class="dc-btn dc-btn-primary dc-btn-block" href="${bookHref}">${e(t(ctx, 'treatments.book'))}</a><p class="dc-card-muted" style="margin:.8rem 0 0;font-size:.9rem">${e(t(ctx, 'booking.step3.hint'))}</p>`
      : `<p class="dc-card-muted">${e(t(ctx, 'treatments.notBookable'))}: <a href="${phoneHref(ctx.info.phone)}">${e(ctx.info.phone)}</a></p>`
  const body = `
<section class="dc-page-head"><div class="dc-wrap">
  <nav class="dc-breadcrumb" aria-label="Breadcrumb"><a href="${ctx.site.href(ctx.locale, 'home')}">${e(t(ctx, 'nav.home'))}</a><span aria-hidden="true">/</span><a href="${ctx.site.href(ctx.locale, 'treatments')}">${e(t(ctx, 'treatments.title'))}</a></nav>
  <h1>${e(name)}</h1>
  <div class="dc-meta" style="display:flex;gap:.5rem;flex-wrap:wrap"><span class="dc-chip dc-chip-primary">${e(t(ctx, 'treatments.durationLabel'))}: ${e(durationText(ctx, treatment.durationMin))}</span>${treatment.homeVisit ? `<span class="dc-chip">${e(t(ctx, 'treatments.homeVisitLabel'))}</span>` : ''}<span class="dc-chip">${e(t(ctx, 'treatments.priceLabel'))}: ${e(treatmentPrice(treatment, ctx.locale))}</span></div>
</div></section>
<section class="dc-section" style="padding-top:1.2rem"><div class="dc-wrap">
  <div class="dc-booking dc-booking-with-aside">
    <div class="dc-prose">${escapeHtml(treatmentDescription(treatment, ctx.locale)).replaceAll('\n', '<br>')}</div>
    <aside class="dc-summary"><h2>${e(t(ctx, 'booking.step3.summary'))}</h2><dl><dt>${e(t(ctx, 'treatments.durationLabel'))}</dt><dd>${e(durationText(ctx, treatment.durationMin))}</dd><dt>${e(t(ctx, 'treatments.priceLabel'))}</dt><dd>${e(treatmentPrice(treatment, ctx.locale))}</dd></dl><div style="margin-top:1.1rem">${actions}</div></aside>
  </div>
</div></section>
<section class="dc-section dc-section-soft"><div class="dc-wrap">
  <div class="dc-head-row"><div class="dc-section-head"><h2>${e(t(ctx, 'treatments.title'))}</h2></div><a class="dc-link-more" href="${ctx.site.href(ctx.locale, 'treatments')}">${e(t(ctx, 'treatments.backAll'))} →</a></div>
  <div class="dc-treatment-list">${others.map((item) => treatmentCard(ctx, item)).join('')}</div>
</div></section>
${ctaBand(ctx, 'treatments.ctaTitle', 'treatments.ctaText')}
`
  return { title: name, description: treatmentDescription(treatment, ctx.locale), body }
}

export function teamRender(ctx: Ctx): PageRender {
  const body = `
${pageHead(ctx, 'team.title', 'team.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap"><div class="dc-grid dc-grid-3">${ctx.practitioners.map((practitioner) => personCard(ctx, practitioner)).join('')}</div></div></section>
${ctaBand(ctx, 'home.cta.title', 'home.cta.text')}
`
  return { title: t(ctx, 'team.title'), description: t(ctx, 'team.intro'), body }
}

export function practiceRender(ctx: Ctx): PageRender {
  const equipment = [1, 2, 3, 4, 5]
    .map((index) => `<article><h3>${e(t(ctx, `practice.equipment${String(index)}.name`))}</h3><p>${e(t(ctx, `practice.equipment${String(index)}.desc`))}</p></article>`)
    .join('')
  const body = `
${pageHead(ctx, 'practice.title', 'practice.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap">
  <div class="dc-prose" style="margin-bottom:2.5rem">${prose(ctx, 'practice.p1')}${prose(ctx, 'practice.p2')}</div>
  <div class="dc-section-head"><h2>${e(t(ctx, 'practice.equipment.title'))}</h2><p class="dc-lead">${e(t(ctx, 'practice.equipment.intro'))}</p></div>
  <div class="dc-equip">${equipment}</div>
  <div class="dc-two-col" style="margin-top:2.5rem">
    <div class="dc-card"><h3>${e(t(ctx, 'practice.rooms.title'))}</h3><p class="dc-card-muted">${e(t(ctx, 'practice.rooms.text'))}</p></div>
    <div class="dc-card"><h3>${e(t(ctx, 'practice.accessibility.title'))}</h3><p class="dc-card-muted">${e(t(ctx, 'practice.accessibility.text'))}</p></div>
  </div>
</div></section>
${ctaBand(ctx, 'practice.ctaTitle', 'practice.ctaText')}
`
  return { title: t(ctx, 'practice.title'), description: t(ctx, 'practice.intro'), body }
}

export function newPatientsRender(ctx: Ctx): PageRender {
  const steps = [1, 2, 3]
    .map((index) => `<li><h3>${e(t(ctx, `newpatients.step${String(index)}.title`))}</h3><p class="dc-card-muted">${e(t(ctx, `newpatients.step${String(index)}.text`))}</p></li>`)
    .join('')
  const bring = [1, 2, 3, 4].map((index) => `<li>${e(t(ctx, `newpatients.bring${String(index)}`))}</li>`).join('')
  const body = `
${pageHead(ctx, 'newpatients.title', 'newpatients.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap">
  <h2>${e(t(ctx, 'newpatients.steps.title'))}</h2>
  <ol class="dc-steps" style="margin-bottom:2.5rem">${steps}</ol>
  <div class="dc-card" style="max-width:680px"><h3>${e(t(ctx, 'newpatients.bring.title'))}</h3><ul class="dc-check-list">${bring}</ul></div>
</div></section>
${ctaBand(ctx, 'newpatients.ctaTitle', 'newpatients.ctaText')}
`
  return { title: t(ctx, 'newpatients.title'), description: t(ctx, 'newpatients.intro'), body }
}

export function insuranceRender(ctx: Ctx): PageRender {
  const cards = [
    ['insurance.kassen.title', 'insurance.kassen.text', 'shield'],
    ['insurance.wahlarzt.title', 'insurance.wahlarzt.text', 'plan'],
    ['insurance.privat.title', 'insurance.privat.text', 'euro'],
  ]
    .map(([titleKey, textKey, iconName]) => `<article class="dc-card dc-value"><div class="dc-icon">${icon(iconName ?? 'shield')}</div><h3>${e(t(ctx, titleKey ?? ''))}</h3><p class="dc-card-muted">${e(t(ctx, textKey ?? ''))}</p></article>`)
    .join('')
  const body = `
${pageHead(ctx, 'insurance.title', 'insurance.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap">
  <div class="dc-grid dc-grid-3">${cards}</div>
  <p class="dc-lead" style="margin-top:1.6rem;max-width:72ch">${e(t(ctx, 'insurance.note'))}</p>
</div></section>
${ctaBand(ctx, 'insurance.ctaTitle', 'insurance.ctaText')}
`
  return { title: t(ctx, 'insurance.title'), description: t(ctx, 'insurance.intro'), body }
}

export function faqRender(ctx: Ctx): PageRender {
  const body = `
${pageHead(ctx, 'faq.title', 'faq.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap" style="max-width:860px">${faqItems(ctx, 7)}</div></section>
${ctaBand(ctx, 'faq.contactTitle', 'faq.contactText')}
`
  return { title: t(ctx, 'faq.title'), description: t(ctx, 'faq.intro'), body, jsonLd: [ctx.site.faqJsonLd(ctx.texts)] }
}

function mapHtml(ctx: Ctx): string {
  const lat = Number(ctx.info.mapLat)
  const lng = Number(ctx.info.mapLng)
  const valid = Number.isFinite(lat) && Number.isFinite(lng) && ctx.info.mapLat !== '' && ctx.info.mapLng !== ''
  const link = valid
    ? `https://www.openstreetmap.org/?mlat=${String(lat)}&mlon=${String(lng)}#map=17/${String(lat)}/${String(lng)}`
    : 'https://www.openstreetmap.org/'
  if (!valid) return `<div class="dc-map"><div class="dc-map-facade"><p>${e(t(ctx, 'contact.addressTitle'))}: ${e(ctx.info.street)}, ${e(ctx.info.zip)} ${e(ctx.info.city)}</p><a class="dc-btn dc-btn-outline dc-btn-sm" href="${link}" rel="noopener" target="_blank">${e(t(ctx, 'contact.mapLink'))}</a></div></div>`
  if (!ctx.consent.externalMedia) {
    return `<div class="dc-map"><div class="dc-map-facade">${icon('pin')}<p>${e(t(ctx, 'contact.mapNote'))}</p><form method="post" action="/api/consent"><input type="hidden" name="choice" value="external"><input type="hidden" name="redirect" value="${e(ctx.path)}"><button class="dc-btn dc-btn-primary dc-btn-sm" type="submit">${e(t(ctx, 'contact.mapLoad'))}</button></form><a href="${link}" rel="noopener" target="_blank">${e(t(ctx, 'contact.mapLink'))}</a></div></div>`
  }
  const bbox = `${String(lng - 0.004)},${String(lat - 0.0025)},${String(lng + 0.004)},${String(lat + 0.0025)}`
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${String(lat)}%2C${String(lng)}`
  return `<div class="dc-map"><iframe src="${src}" title="${e(t(ctx, 'contact.mapTitle'))}" loading="lazy"></iframe></div><p style="margin:.6rem 0 0"><a href="${link}" rel="noopener" target="_blank">${e(t(ctx, 'contact.mapLink'))}</a></p>`
}

export function contactRender(ctx: Ctx): PageRender {
  const body = `
${pageHead(ctx, 'contact.title', 'contact.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap">
  <div class="dc-booking dc-booking-with-aside">
    <div class="dc-grid">
      <div class="dc-two-col">
        <div class="dc-card"><h3>${e(t(ctx, 'contact.addressTitle'))}</h3><p>${e(ctx.info.name)}<br>${e(ctx.info.street)}<br>${e(ctx.info.zip)} ${e(ctx.info.city)}<br>${e(ctx.info.country)}</p><a class="dc-btn dc-btn-outline dc-btn-sm" href="https://www.openstreetmap.org/?mlat=${e(ctx.info.mapLat)}&mlon=${e(ctx.info.mapLng)}#map=17/${e(ctx.info.mapLat)}/${e(ctx.info.mapLng)}" rel="noopener" target="_blank">${e(t(ctx, 'contact.mapLink'))}</a></div>
        <div class="dc-card"><h3>${e(t(ctx, 'contact.phoneTitle'))} &amp; ${e(t(ctx, 'contact.emailTitle'))}</h3><p><a class="dc-btn dc-btn-primary dc-btn-sm" href="${phoneHref(ctx.info.phone)}">${icon('phone')} ${e(ctx.info.phone)}</a></p><p style="margin:0"><a href="mailto:${e(ctx.info.email)}">${e(ctx.info.email)}</a></p></div>
      </div>
      ${hoursCard(ctx)}
      <div class="dc-two-col">
        <div class="dc-card"><h3>${e(t(ctx, 'contact.transitTitle'))}</h3><p class="dc-card-muted">${e(t(ctx, 'contact.transitText'))}</p></div>
        <div class="dc-card"><h3>${e(t(ctx, 'contact.carTitle'))}</h3><p class="dc-card-muted">${e(t(ctx, 'contact.carText'))}</p></div>
      </div>
      <div class="dc-two-col">
        <div class="dc-card"><h3>${e(t(ctx, 'contact.bookingTitle'))}</h3><p class="dc-card-muted">${e(t(ctx, 'contact.bookingText'))}</p><a class="dc-btn dc-btn-primary" href="${ctx.site.href(ctx.locale, 'booking')}">${e(t(ctx, 'contact.bookingButton'))}</a></div>
        ${emergencyCard(ctx)}
      </div>
    </div>
    <aside>
      <div class="dc-section-head" style="margin-bottom:.8rem"><h2 style="font-size:1.35rem">${e(t(ctx, 'contact.mapTitle'))}</h2></div>
      ${mapHtml(ctx)}
    </aside>
  </div>
</div></section>
`
  return { title: t(ctx, 'contact.title'), description: t(ctx, 'contact.intro'), body, jsonLd: [ctx.site.practiceJsonLd(ctx.info, ctx.opening, ctx.texts, ctx.origin)] }
}

export function imprintRender(ctx: Ctx): PageRender {
  const rows: Array<[string, string]> = [
    [t(ctx, 'legal.imprint.ownerLabel'), `${ctx.info.legalName}${ctx.info.owner === '' ? '' : ` · ${ctx.info.owner}`}`],
    [t(ctx, 'legal.imprint.addressLabel'), `${ctx.info.street}, ${ctx.info.zip} ${ctx.info.city}, ${ctx.info.country}`],
    [t(ctx, 'legal.imprint.contactLabel'), `${ctx.info.phone} · ${ctx.info.email}`],
    [t(ctx, 'legal.imprint.professionLabel'), ctx.info.professionalTitle],
    [t(ctx, 'legal.imprint.chamberLabel'), ctx.info.chamber],
    [t(ctx, 'legal.imprint.lawLabel'), ctx.info.professionalLaw],
    [t(ctx, 'legal.imprint.authorityLabel'), ctx.info.supervisoryAuthority],
    ...(ctx.info.uid.trim() === '' ? [] : [[t(ctx, 'legal.imprint.uidLabel'), ctx.info.uid] as [string, string]]),
    [t(ctx, 'legal.imprint.purposeLabel'), t(ctx, 'legal.imprint.purpose')],
  ]
  const body = `
${pageHead(ctx, 'legal.imprint.title', 'legal.imprint.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap"><div class="dc-prose">
  <dl>${rows.map(([label, value]) => `<dt>${e(label)}</dt><dd>${e(value)}</dd>`).join('')}</dl>
  <h2>${e(t(ctx, 'legal.imprint.disclaimerTitle'))}</h2>
  <p>${e(t(ctx, 'legal.imprint.disclaimer'))}</p>
  <p style="color: var(--muted);font-size:.92rem">${e(t(ctx, 'legal.imprint.demoNote'))}</p>
</div></div></section>
`
  return { title: t(ctx, 'legal.imprint.title'), description: t(ctx, 'legal.imprint.intro'), body }
}

export function privacyRender(ctx: Ctx): PageRender {
  const sections: Array<[string, string]> = [
    ['controllerTitle', 'controllerText'],
    ['hostingTitle', 'hostingText'],
    ['bookingTitle', 'bookingText'],
    ['prescriptionTitle', 'prescriptionText'],
    ['mailTitle', 'mailText'],
    ['cookiesTitle', 'cookiesText'],
    ['rightsTitle', 'rightsText'],
    ['contactTitle', 'contactText'],
  ]
  const body = `
${pageHead(ctx, 'legal.privacy.title', 'legal.privacy.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap"><div class="dc-prose">
  ${sections.map(([titleKey, textKey]) => `<h2>${e(t(ctx, `legal.privacy.${titleKey}`))}</h2>${prose(ctx, `legal.privacy.${textKey}`)}`).join('')}
  <p><a href="${ctx.site.href(ctx.locale, 'cookies')}">${e(t(ctx, 'legal.cookies.link'))}</a></p>
  <p style="color: var(--muted);font-size:.92rem">${e(t(ctx, 'legal.imprint.demoNote'))}</p>
</div></div></section>
`
  return { title: t(ctx, 'legal.privacy.title'), description: t(ctx, 'legal.privacy.intro'), body }
}

export function cookiesRender(ctx: Ctx): PageRender {
  const body = `
${pageHead(ctx, 'legal.cookies.title', 'legal.cookies.intro')}
<section class="dc-section" style="padding-top:0"><div class="dc-wrap" style="max-width:820px">
  <form method="post" action="/api/consent" class="dc-grid">
    <input type="hidden" name="choice" value="custom">
    <input type="hidden" name="redirect" value="${e(ctx.path)}">
    <div class="dc-card"><label class="dc-check"><input type="checkbox" checked disabled><span><strong>${e(t(ctx, 'legal.cookies.necessaryTitle'))}</strong><br><span class="dc-card-muted">${e(t(ctx, 'legal.cookies.necessaryText'))}</span></span></label></div>
    <div class="dc-card"><label class="dc-check"><input type="checkbox" name="externalMedia" value="1"${ctx.consent.externalMedia ? ' checked' : ''}><span><strong>${e(t(ctx, 'legal.cookies.externalTitle'))}</strong><br><span class="dc-card-muted">${e(t(ctx, 'legal.cookies.externalText'))}</span></span></label></div>
    <div><button class="dc-btn dc-btn-primary" type="submit">${e(t(ctx, 'legal.cookies.save'))}</button></div>
  </form>
  <div class="dc-actions" style="display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem">
    <form method="post" action="/api/consent"><input type="hidden" name="choice" value="all"><input type="hidden" name="redirect" value="${e(ctx.path)}"><button class="dc-btn dc-btn-outline" type="submit">${e(t(ctx, 'legal.cookies.acceptAll'))}</button></form>
    <form method="post" action="/api/consent"><input type="hidden" name="choice" value="essential"><input type="hidden" name="redirect" value="${e(ctx.path)}"><button class="dc-btn dc-btn-outline" type="submit">${e(t(ctx, 'legal.cookies.rejectAll'))}</button></form>
  </div>
  <p style="margin-top:1.6rem"><a href="${ctx.site.href(ctx.locale, 'privacy')}">${e(t(ctx, 'legal.privacy.title'))}</a></p>
</div></section>
`
  return { title: t(ctx, 'legal.cookies.title'), description: t(ctx, 'legal.cookies.intro'), body, jsonLd: [] }
}

export function notFoundRender(ctx: Ctx): PageRender {
  const body = `
<section class="dc-section"><div class="dc-wrap" style="max-width:620px;text-align:center;padding-block:3rem">
  <p class="dc-kicker">404</p>
  <h1>${e(ctx.locale === 'de' ? 'Diese Seite gibt es nicht.' : 'This page does not exist.')}</h1>
  <p class="dc-lead">${e(ctx.locale === 'de' ? 'Vielleicht hat sich die Adresse geändert. Von der Startseite aus finden Sie alles.' : 'The address may have changed. You can find everything from the home page.')}</p>
  <div style="display:flex;gap:.6rem;justify-content:center;flex-wrap:wrap"><a class="dc-btn dc-btn-primary" href="${ctx.site.href(ctx.locale, 'home')}">${e(t(ctx, 'nav.home'))}</a><a class="dc-btn dc-btn-outline" href="${ctx.site.href(ctx.locale, 'booking')}">${e(t(ctx, 'nav.book'))}</a></div>
</div></section>
`
  return { title: ctx.locale === 'de' ? 'Seite nicht gefunden' : 'Page not found', body }
}

/** Fills {hours} and {email} placeholders used in the confirmation texts. */
export function fillText(text: string, values: Record<string, string | number>): string {
  return fill(text, values)
}
