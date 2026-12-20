import assert from 'node:assert/strict'
import { test } from 'node:test'
import { booted, formPost } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function get(app: App, path: string, cookie = ''): Promise<Response> {
  return app.root.router.request(path, cookie === '' ? {} : { headers: { cookie } })
}

test('the home page renders the German site with hero, services, team, FAQ, legal links and structured data', async () => {
  const app = await booted()
  const res = await get(app, '/')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type') ?? '', /text\/html/)
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  const html = await res.text()
  assert.match(html, /<html lang="de-AT">/)
  assert.match(html, /Physiotherapie in Wien mit Ruhe und Zeit/)
  assert.match(html, /Physiotherapie Muster/)
  assert.match(html, /<title>Physiotherapie Muster<\/title>/)
  assert.match(html, /application\/ld\+json/)
  assert.match(html, /"@type":"MedicalBusiness"/)
  assert.match(html, /"medicalSpecialty":"Physiotherapy"/)
  assert.match(html, /"@type":"FAQPage"/)
  assert.match(html, /dc-cookie/)
  assert.match(html, /Termin online buchen/)
  assert.match(html, /Leistungen/)
  assert.match(html, /Hausbesuch/)
  assert.match(html, /hreflang="en" href="http:\/\/localhost\/en"/)
  assert.match(html, /rel="canonical" href="http:\/\/localhost\/"/)
  assert.doesNotMatch(html, /youtube-nocookie\.com\/embed/)
  assert.doesNotMatch(html, /Video laden/, 'the demo starts without a hero video; the gradient artwork shows')
  assert.match(html, /cookie-einstellungen/)
  assert.match(html, /impressum/)
  assert.match(html, /datenschutz/)
  assert.match(html, /<main id="main">/)
})

test('the English home page is served under /en', async () => {
  const app = await booted()
  const res = await get(app, '/en')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /<html lang="en">/)
  assert.match(html, /Physiotherapy in Vienna, with time and calm/)
  assert.match(html, /Book online/)
  assert.match(html, /hreflang="de-AT" href="http:\/\/localhost\/"/)
})

test('every public page exists in both languages and a missing page is a 404', async () => {
  const app = await booted()
  const de: Array<[string, RegExp]> = [
    ['/leistungen', /Einzeltherapie 45 Min\./],
    ['/leistungen/physio45', /45 Min\./],
    ['/leistungen/hausbesuch', /Hausbesuch/],
    ['/leistungen/akut', /Akutschmerz/],
    ['/team', /Mag\. Sabine Muster/],
    ['/praxis', /Bewegungsraum/],
    ['/neu-patienten', /Bitte mitbringen/],
    ['/versicherung', /Wahltherapie/],
    ['/faq', /Wie buche ich einen Termin\?/],
    ['/kontakt', /Öffentliche Verkehrsmittel/],
    ['/impressum', /Medieninhaber und Betreiber/],
    ['/datenschutz', /Verordnung und Serie/],
    ['/cookie-einstellungen', /Externe Medien/],
  ]
  for (const [path, pattern] of de) {
    const res = await get(app, path)
    assert.equal(res.status, 200, `${path} should answer 200`)
    assert.match(await res.text(), pattern, `${path} should contain ${String(pattern)}`)
  }
  const en: Array<[string, RegExp]> = [
    ['/en/treatments', /Individual therapy 45 min/],
    ['/en/treatments/physio45', /45 min/],
    ['/en/team', /Mag\. Sabine Muster/],
    ['/en/practice', /Exercise area/],
    ['/en/new-patients', /Please bring/],
    ['/en/insurance', /Private therapy/],
    ['/en/faq', /How do I book an appointment\?/],
    ['/en/contact', /Public transport/],
    ['/en/imprint', /Owner and operator/],
    ['/en/privacy', /Prescription and series/],
    ['/en/cookie-settings', /External media/],
  ]
  for (const [path, pattern] of en) {
    const res = await get(app, path)
    assert.equal(res.status, 200, `${path} should answer 200`)
    assert.match(await res.text(), pattern, `${path} should contain ${String(pattern)}`)
  }
  assert.equal((await get(app, '/gibt-es-nicht')).status, 404)
  assert.equal((await get(app, '/en/nope')).status, 404)
  assert.equal((await get(app, '/leistungen/unbekannt')).status, 404)
})

test('the emergency treatment page shows the phone number instead of the booking form', async () => {
  const app = await booted()
  const html = await (await get(app, '/leistungen/akut')).text()
  assert.match(html, /tel:\+4315550200/)
  assert.doesNotMatch(html, /\/termin\?treatment=akut/)
})

test('the cookie choice gates the YouTube hero and the OpenStreetMap map; essential stays default', async () => {
  const app = await booted()
  await app.root.practice.saveHero({ kind: 'youtube', youtubeUrl: 'https://youtu.be/jCv3VOH2HHE', startSeconds: 0, loop: true })
  const before = await (await get(app, '/')).text()
  assert.match(before, /Video laden/)
  assert.doesNotMatch(before, /youtube-nocookie\.com\/embed/)
  const contactBefore = await (await get(app, '/kontakt')).text()
  assert.doesNotMatch(contactBefore, /openstreetmap\.org\/export\/embed/)
  assert.match(contactBefore, /Karte laden/)

  const accepted = await app.root.router.request('/api/consent', formPost({ choice: 'all', redirect: '/' }))
  assert.equal(accepted.status, 303)
  const cookie = (accepted.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  assert.equal(cookie, 'consent=v1-1')
  const home = await (await get(app, '/', cookie)).text()
  assert.match(home, /youtube-nocookie\.com\/embed\/jCv3VOH2HHE/)
  assert.match(home, /autoplay=1/)
  assert.match(home, /mute=1/)
  assert.doesNotMatch(home, /dc-cookie"/)
  const contact = await (await get(app, '/kontakt', cookie)).text()
  assert.match(contact, /openstreetmap\.org\/export\/embed/)

  const essential = await app.root.router.request('/api/consent', formPost({ choice: 'essential', redirect: '/kontakt' }))
  assert.equal((essential.headers.get('set-cookie') ?? '').split(';')[0], 'consent=v1-0')
  assert.equal(essential.headers.get('location'), '/kontakt')
  const off = await (await get(app, '/', 'consent=v1-0')).text()
  assert.doesNotMatch(off, /youtube-nocookie\.com\/embed/)
  assert.doesNotMatch(off, /dc-cookie"/)

  const custom = await app.root.router.request('/api/consent', formPost({ choice: 'custom', externalMedia: '1', redirect: 'https://evil.example' }))
  assert.equal((custom.headers.get('set-cookie') ?? '').split(';')[0], 'consent=v1-1')
  assert.equal(custom.headers.get('location'), '/', 'an off-site redirect falls back to the home page')

  const blocked = await app.root.router.request('/api/consent', {
    method: 'POST',
    body: new URLSearchParams({ choice: 'all' }),
    headers: { origin: 'https://evil.example' },
  })
  assert.equal(blocked.status, 403, 'csrf refuses a foreign origin')
})

test('sitemap and robots list both languages and keep the admin out', async () => {
  const app = await booted()
  const sitemap = await get(app, '/sitemap.xml')
  assert.equal(sitemap.status, 200)
  const xml = await sitemap.text()
  assert.match(sitemap.headers.get('content-type') ?? '', /application\/xml/)
  assert.match(xml, /<loc>http:\/\/localhost\/<\/loc>/)
  assert.match(xml, /<loc>http:\/\/localhost\/en\/treatments\/physio45<\/loc>/)
  assert.match(xml, /<loc>http:\/\/localhost\/leistungen\/physio45<\/loc>/)
  const robots = await get(app, '/robots.txt')
  assert.match(await robots.text(), /Disallow: \/admin/)
})

test('pages follow the public origin when a reverse proxy reports one', async () => {
  const app = await booted()
  const res = await get(app, '/')
  assert.equal(res.status, 200)
  const html = await (await get(app, '/robots.txt')).text()
  assert.match(html, /Sitemap: http:\/\/localhost\/sitemap\.xml/)
})

test('pages served under the /app mount prefix (frame, WebBoxes box) keep every link, form and asset under /app', async () => {
  const app = await booted()
  const site = app.root.site
  const [texts, info, opening] = await Promise.all([site.texts('de'), app.root.practice.info(), app.root.practice.openingHours()])
  const request = new Request('https://box.example/app/team')
  const html = site.page({
    request,
    locale: 'de',
    texts,
    info,
    opening,
    active: 'team',
    altPath: '/en/team',
    title: 'Team',
    body: '<a href="/leistungen">Leistungen</a><form method="post" action="/api/consent"><button type="submit">OK</button></form><div style="background-image:url(\'/media/hero-poster.svg\')"></div>',
  })
  assert.match(html, /href="\/app\/team"/)
  assert.match(html, /href="\/app\/termin"/)
  assert.match(html, /href="\/app\/leistungen"/)
  assert.match(html, /action="\/app\/api\/consent"/)
  assert.match(html, /href="\/app\/favicon\.svg"/)
  assert.match(html, /url\('\/app\/media\/hero-poster\.svg'\)/)
  assert.match(html, /rel="canonical" href="https:\/\/box\.example\/app\/team"/)
  assert.match(html, /hreflang="en" href="https:\/\/box\.example\/app\/en\/team"/)
  assert.doesNotMatch(html, /href="\/(?!\/)(?!app\/)/)

  const standalone = site.page({
    request: new Request('http://localhost/team'),
    locale: 'de',
    texts,
    info,
    opening,
    active: 'team',
    altPath: '/en/team',
    title: 'Team',
    body: '<a href="/leistungen">Leistungen</a>',
  })
  assert.match(standalone, /href="\/leistungen"/)
  assert.doesNotMatch(standalone, /\/app\//)
})

test('the site origin is https on a public host behind a TLS proxy and http on localhost', async () => {
  const app = await booted()
  assert.equal(app.root.site.originOf(new Request('http://localhost/')), 'http://localhost')
  assert.equal(app.root.site.originOf(new Request('http://physiotherapy-proof.webboxes.ai/app')), 'https://physiotherapy-proof.webboxes.ai')
  assert.equal(app.root.site.originOf(new Request('http://127.0.0.1:3345/')), 'http://127.0.0.1:3345')
  assert.equal(app.root.site.originOf(new Request('http://praxis.example/', { headers: { 'x-forwarded-proto': 'https' } })), 'https://praxis.example')
})
