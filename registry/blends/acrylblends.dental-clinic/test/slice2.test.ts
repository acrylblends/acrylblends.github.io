import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { formatTime } from '../plugins/booking/index.ts'
import { booted, formPost } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function setupAdmin(app: App, email = 'team@praxis-muster.example', password = 'richtig langes Passwort'): Promise<string> {
  const res = await app.root.router.request('/admin/einrichten', formPost({ name: 'Team Muster', email, password, password2: password }))
  assert.equal(res.status, 303)
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

async function get(app: App, path: string, cookie?: string): Promise<Response> {
  return app.root.router.request(path, cookie === undefined ? {} : { headers: { cookie } })
}

async function post(app: App, path: string, data: Record<string, string>, cookie: string): Promise<Response> {
  return app.root.router.request(path, formPost(data, cookie))
}

async function openDay(app: App, weekday = 2, startOffset = 15): Promise<string> {
  const today = app.root.practice.today()
  const closures = await app.root.practice.closures()
  for (let offset = startOffset; offset < startOffset + 40; offset += 1) {
    const date = app.root.practice.addDays(today, offset)
    if (app.root.practice.isoWeekday(date) !== weekday) continue
    if (closures.some((closure) => closure.dateFrom <= date && date <= closure.dateTo)) continue
    return date
  }
  throw new Error('no open day')
}

test('the content editor changes German and English texts and a published change is public at once', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const overview = await get(app, '/admin/inhalte', cookie)
  assert.equal(overview.status, 200)
  const overviewHtml = await overview.text()
  assert.match(overviewHtml, /Inhalte &amp; Hero-Video/)
  assert.match(overviewHtml, /Startseite/)
  assert.match(overviewHtml, /Hero-Video der Startseite/)

  const editor = await get(app, '/admin/inhalte?gruppe=startseite', cookie)
  assert.equal(editor.status, 200)
  const editorHtml = await editor.text()
  assert.match(editorHtml, /name="de:home\.hero\.title"/)
  assert.match(editorHtml, /name="en:home\.hero\.title"/)
  assert.match(editorHtml, /Zahnmedizin in Wien mit Ruhe und Zeit/)

  const saved = await post(app, '/admin/inhalte', {
    gruppe: 'startseite',
    'de:home.hero.title': 'Zahnmedizin mit neuer Überschrift',
    'en:home.hero.title': 'Dentistry with a new heading',
  }, cookie)
  assert.equal(saved.status, 303)
  assert.match(saved.headers.get('location') ?? '', /ok=/)
  assert.equal(await app.root.content.text('home.hero.title', 'de'), 'Zahnmedizin mit neuer Überschrift')
  assert.equal(await app.root.content.text('home.hero.title', 'en'), 'Dentistry with a new heading')
  assert.equal(await app.root.content.text('home.hero.subtitle', 'de').then((text) => text.length > 20), true, 'other texts of the group are untouched')
  assert.match(await (await get(app, '/')).text(), /Zahnmedizin mit neuer Überschrift/)
  assert.match(await (await get(app, '/en')).text(), /Dentistry with a new heading/)

  const missing = await post(app, '/admin/inhalte', { gruppe: 'gibt-es-nicht' }, cookie)
  assert.match(missing.headers.get('location') ?? '', /error=/)
})

test('the hero section accepts a YouTube link, an uploaded video file and none, and serves the upload with byte ranges', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)

  const youtube = await post(app, '/admin/inhalte/hero', {
    kind: 'youtube',
    youtubeUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
    file: '',
    startSeconds: '7',
    loop: '1',
  }, cookie)
  assert.equal(youtube.status, 303)
  assert.match(youtube.headers.get('location') ?? '', /ok=/)
  const heroSetting = await app.root.practice.hero()
  assert.equal(heroSetting.kind, 'youtube')
  assert.equal(heroSetting.youtubeUrl, 'https://www.youtube.com/watch?v=abcdefghijk')
  assert.equal(heroSetting.startSeconds, 7)
  assert.equal(heroSetting.loop, true)
  const homeConsent = await (await app.root.router.request('/', { headers: { cookie: 'consent=v1-1' } })).text()
  assert.match(homeConsent, /youtube-nocookie\.com\/embed\/abcdefghijk/)
  assert.match(homeConsent, /start=7/)

  const bad = await post(app, '/admin/inhalte/hero', { kind: 'youtube', youtubeUrl: 'https://example.com/nope', file: '', startSeconds: '0' }, cookie)
  assert.match(bad.headers.get('location') ?? '', /error=/)
  assert.equal((await app.root.practice.hero()).youtubeUrl, 'https://www.youtube.com/watch?v=abcdefghijk')

  // Upload an mp4 through the multipart form.
  const bytes = new Uint8Array(64)
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = index
  const form = new FormData()
  form.set('video', new File([bytes], 'promo.mp4', { type: 'video/mp4' }))
  const uploaded = await app.root.router.request('/admin/inhalte/hero/datei', {
    method: 'POST',
    body: form,
    headers: { origin: 'http://localhost', cookie },
  })
  assert.equal(uploaded.status, 303)
  assert.match(uploaded.headers.get('location') ?? '', /ok=/)
  const afterUpload = await app.root.practice.hero()
  assert.equal(afterUpload.kind, 'file')
  assert.match(afterUpload.file, /^hero-[a-z0-9]+\.mp4$/)
  const home = await app.root.router.request('http://localhost/', { headers: { cookie: 'consent=v1-0' } })
  assert.match(await home.text(), new RegExp(`<video[^>]*><source src="/media/${afterUpload.file.replace('.', '\\.')}"`))

  const media = await get(app, `/media/${afterUpload.file}`)
  assert.equal(media.status, 200)
  assert.equal(media.headers.get('content-type'), 'video/mp4')
  assert.equal(media.headers.get('accept-ranges'), 'bytes')
  assert.deepEqual(new Uint8Array(await media.arrayBuffer()), bytes)
  const range = await app.root.router.request(`/media/${afterUpload.file}`, { headers: { range: 'bytes=4-9' } })
  assert.equal(range.status, 206)
  assert.equal(range.headers.get('content-range'), 'bytes 4-9/64')
  assert.deepEqual(new Uint8Array(await range.arrayBuffer()), bytes.slice(4, 10))
  assert.equal((await get(app, '/media/hero-not-there.mp4')).status, 404)
  assert.equal((await get(app, '/media/..%2Fdata.sqlite')).status, 404)

  // A wrong file type is refused.
  const wrong = new FormData()
  wrong.set('video', new File([new Uint8Array([1, 2, 3])], 'notes.txt', { type: 'text/plain' }))
  const refused = await app.root.router.request('/admin/inhalte/hero/datei', { method: 'POST', body: wrong, headers: { origin: 'http://localhost', cookie } })
  assert.match(refused.headers.get('location') ?? '', /error=/)

  const none = await post(app, '/admin/inhalte/hero', { kind: 'none', youtubeUrl: 'https://youtu.be/abcdefghijk', file: '', startSeconds: '0' }, cookie)
  assert.equal(none.status, 303)
  assert.equal((await app.root.practice.hero()).kind, 'none')
  const plain = await (await app.root.router.request('/', { headers: { cookie: 'consent=v1-1' } })).text()
  assert.doesNotMatch(plain, /youtube-nocookie\.com\/embed/)
  assert.doesNotMatch(plain, /<video/)
})

test('agent proposals wait in the admin until a person approves or rejects them', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const now = new Date().toISOString()
  const contentId = randomUUID()
  await app.root.db.run(
    `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'content', 'home.hero.subtitle', 'de', ?, 'Ein neuer Untertitel der Praxis.', 'Kürzer für Mobilgeräte', 'pending', ?)`,
    contentId,
    await app.root.content.text('home.hero.subtitle', 'de'),
    now,
  )
  const rejectId = randomUUID()
  await app.root.db.run(
    `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'content', 'home.hero.subtitle', 'en', ?, 'Rejected subtitle', 'Test', 'pending', ?)`,
    rejectId,
    await app.root.content.text('home.hero.subtitle', 'en'),
    now,
  )
  const phoneId = randomUUID()
  await app.root.db.run(
    `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'setting', 'practice.phone', '', ?, '+43 1 555 0177', 'Neue Nummer', 'pending', ?)`,
    phoneId,
    (await app.root.practice.info()).phone,
    now,
  )
  const holdId = randomUUID()
  await app.root.db.run(
    `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'setting', 'booking.holdHours', '', '48', '24', 'Kürzere Reservierung', 'pending', ?)`,
    holdId,
    now,
  )

  const queue = await get(app, '/admin/vorschlaege', cookie)
  assert.equal(queue.status, 200)
  const queueHtml = await queue.text()
  assert.match(queueHtml, /Ein neuer Untertitel der Praxis\./)
  assert.match(queueHtml, /Genehmigen und veröffentlichen/)
  assert.match(queueHtml, /\+43 1 555 0177/)

  // Before approval nothing is public.
  assert.doesNotMatch(await (await get(app, '/')).text(), /Ein neuer Untertitel der Praxis\./)

  const approved = await post(app, `/admin/vorschlaege/${contentId}/genehmigen`, {}, cookie)
  assert.equal(approved.status, 303)
  assert.match(approved.headers.get('location') ?? '', /ok=/)
  assert.equal(await app.root.content.text('home.hero.subtitle', 'de'), 'Ein neuer Untertitel der Praxis.')
  assert.match(await (await get(app, '/')).text(), /Ein neuer Untertitel der Praxis\./)
  const contentRow = await app.root.db.get<{ status: string; decided_by: string | null }>('SELECT status, decided_by FROM proposals WHERE id = ?', contentId)
  assert.equal(contentRow?.status, 'approved')
  assert.equal(contentRow?.decided_by, 'team@praxis-muster.example')
  const again = await post(app, `/admin/vorschlaege/${contentId}/genehmigen`, {}, cookie)
  assert.match(again.headers.get('location') ?? '', /error=/, 'an already decided proposal cannot be approved again')

  const rejected = await post(app, `/admin/vorschlaege/${rejectId}/ablehnen`, {}, cookie)
  assert.equal(rejected.status, 303)
  assert.equal((await app.root.db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', rejectId))?.status, 'rejected')
  assert.notEqual(await app.root.content.text('home.hero.subtitle', 'en'), 'Rejected subtitle')

  await post(app, `/admin/vorschlaege/${phoneId}/genehmigen`, {}, cookie)
  assert.equal((await app.root.practice.info()).phone, '+43 1 555 0177')
  assert.match(await (await get(app, '/')).text(), /\+43 1 555 0177/)

  await post(app, `/admin/vorschlaege/${holdId}/genehmigen`, {}, cookie)
  assert.equal((await app.root.practice.bookingSettings()).holdHours, 24)

  // A setting the agent may not change stays pending and shows an error.
  const badId = randomUUID()
  await app.root.db.run(
    `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'setting', 'practice.adminPassword', '', '', 'hacked', 'Test', 'pending', ?)`,
    badId,
    now,
  )
  const refused = await post(app, `/admin/vorschlaege/${badId}/genehmigen`, {}, cookie)
  assert.match(refused.headers.get('location') ?? '', /error=/)
  assert.equal((await app.root.db.get<{ status: string }>('SELECT status FROM proposals WHERE id = ?', badId))?.status, 'pending')
})

test('the treatments editor changes durations and descriptions and adds a treatment that can be booked', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const list = await get(app, '/admin/leistungen', cookie)
  assert.equal(list.status, 200)
  assert.match(await list.text(), /Professionelle Zahnreinigung/)

  const edit = await get(app, '/admin/leistungen/prophylaxe', cookie)
  assert.equal(edit.status, 200)
  assert.match(await edit.text(), /name="durationMin"/)

  const saved = await post(app, '/admin/leistungen', {
    id: 'prophylaxe',
    slug: 'prophylaxe',
    nameDe: 'Professionelle Zahnreinigung plus',
    nameEn: 'Professional dental cleaning plus',
    descriptionDe: 'Beschreibung neu.',
    descriptionEn: 'New description.',
    durationMin: '50',
    priceTextDe: '€ 95',
    priceTextEn: '€ 95',
    bookableOnline: '1',
    emergency: '',
    active: '1',
    sort: '2',
  }, cookie)
  assert.equal(saved.status, 303)
  const treatment = await app.root.practice.treatment('prophylaxe')
  assert.equal(treatment?.durationMin, 50)
  assert.equal(treatment?.nameDe, 'Professionelle Zahnreinigung plus')
  assert.match(await (await get(app, '/leistungen/prophylaxe')).text(), /50 Min\./)

  const created = await post(app, '/admin/leistungen', {
    id: '',
    slug: 'testleistung',
    nameDe: 'Testleistung',
    nameEn: 'Test treatment',
    descriptionDe: 'Kurz.',
    descriptionEn: 'Short.',
    durationMin: '25',
    priceTextDe: '',
    priceTextEn: '',
    bookableOnline: '1',
    emergency: '',
    active: '1',
    sort: '50',
  }, cookie)
  assert.equal(created.status, 303)
  const fresh = await app.root.practice.treatmentBySlug('testleistung')
  assert.equal(fresh?.durationMin, 25)
  assert.match(await (await get(app, '/leistungen')).text(), /Testleistung/)

  const invalid = await post(app, '/admin/leistungen', {
    id: 'prophylaxe',
    slug: 'prophylaxe',
    nameDe: 'Professionelle Zahnreinigung plus',
    nameEn: 'Professional dental cleaning plus',
    descriptionDe: 'x',
    descriptionEn: 'x',
    durationMin: '2',
    priceTextDe: '',
    priceTextEn: '',
    bookableOnline: '1',
    emergency: '',
    active: '1',
    sort: '2',
  }, cookie)
  assert.equal(invalid.status, 400)
  assert.match(await invalid.text(), /zwischen 5 und 480 Minuten/)
  assert.equal((await app.root.practice.treatment('prophylaxe'))?.durationMin, 50)
})

test('practice facts, booking rules and team accounts are edited in the settings', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const page = await get(app, '/admin/einstellungen', cookie)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /Praxis &amp; Impressum/)

  const info = await post(app, '/admin/einstellungen/praxis', {
    name: 'Zahnarztpraxis Dr. Muster',
    phone: '+43 1 555 0177',
    email: 'neu@praxis-muster.example',
    street: 'Neugasse 5',
  }, cookie)
  assert.equal(info.status, 303)
  const updated = await app.root.practice.info()
  assert.equal(updated.phone, '+43 1 555 0177')
  assert.equal(updated.street, 'Neugasse 5')
  assert.equal(updated.city, 'Wien', 'fields not posted keep their value')
  assert.match(await (await get(app, '/')).text(), /\+43 1 555 0177/)
  assert.match(await (await get(app, '/impressum')).text(), /Neugasse 5/)

  const booking = await post(app, '/admin/einstellungen/buchung', {
    leadTimeMinutes: '60',
    maxDaysAhead: '30',
    slotStepMinutes: '30',
    holdHours: '24',
    reminderDaysBefore: '2',
    autoAccept: '1',
  }, cookie)
  assert.equal(booking.status, 303)
  const settings = await app.root.practice.bookingSettings()
  assert.equal(settings.leadTimeMinutes, 60)
  assert.equal(settings.autoAccept, true)
  assert.equal(settings.holdHours, 24)

  const invalidSettings = await post(app, '/admin/einstellungen/buchung', { leadTimeMinutes: 'x', maxDaysAhead: '30', slotStepMinutes: '30', holdHours: '24', reminderDaysBefore: '2' }, cookie)
  assert.match(invalidSettings.headers.get('location') ?? '', /error=/)

  // With autoAccept on, an online booking is confirmed at once.
  await app.root.db.run('DELETE FROM bookings')
  const date = await openDay(app, 2)
  const availability = await app.root.booking.availability({ treatmentId: 'kontrolle', practitionerId: 'muster', date })
  assert.equal(availability.result.kind, 'ok')
  const slot = availability.result.kind === 'ok' ? availability.result.slots[0] : undefined
  assert.ok(slot !== undefined)
  const created = await app.root.router.request('/termin/buchen', formPost({
    treatmentId: 'kontrolle', practitionerId: 'muster', date, start: formatTime(slot!.startMin), locale: 'de',
    patientName: 'Auto Bestätigt', patientPhone: '+43 660 555 0199', patientEmail: 'auto@example.com', patientType: 'new', note: '', consent: 'on',
  }))
  assert.equal(created.status, 303)
  const booked = (await app.root.booking.list({ q: 'Auto Bestätigt' }))[0]
  assert.equal(booked?.status, 'confirmed')

  const team = await post(app, '/admin/einstellungen/team', {
    name: 'Assistenz Team',
    email: 'assistenz@praxis-muster.example',
    password: 'ein sicheres Passwort',
    role: 'staff',
  }, cookie)
  assert.equal(team.status, 303)
  assert.match(team.headers.get('location') ?? '', /ok=/)
  assert.equal(await app.root.auth.userCount(), 2)
  const login = await app.root.router.request('/admin/anmeldung', formPost({ email: 'assistenz@praxis-muster.example', password: 'ein sicheres Passwort' }))
  assert.equal(login.status, 303)
  const dup = await post(app, '/admin/einstellungen/team', { name: 'X', email: 'assistenz@praxis-muster.example', password: 'ein sicheres Passwort', role: 'staff' }, cookie)
  assert.match(dup.headers.get('location') ?? '', /error=/)
  await app.root.db.run('DELETE FROM bookings')
  void existsSync
  void join
})
