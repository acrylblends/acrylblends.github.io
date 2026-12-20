import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { formatTime } from '../plugins/booking/index.ts'
import { booted, formPost, setupAdmin } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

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
  assert.match(editorHtml, /Physiotherapie in Wien mit Ruhe und Zeit/)

  const saved = await post(app, '/admin/inhalte', {
    gruppe: 'startseite',
    'de:home.hero.title': 'Physiotherapie mit neuer Überschrift',
    'en:home.hero.title': 'Physiotherapy with a new heading',
  }, cookie)
  assert.equal(saved.status, 303)
  assert.match(saved.headers.get('location') ?? '', /ok=/)
  assert.equal(await app.root.content.text('home.hero.title', 'de'), 'Physiotherapie mit neuer Überschrift')
  assert.equal(await app.root.content.text('home.hero.title', 'en'), 'Physiotherapy with a new heading')
  assert.equal(await app.root.content.text('home.hero.subtitle', 'de').then((text) => text.length > 20), true, 'other texts of the group are untouched')
  assert.match(await (await get(app, '/')).text(), /Physiotherapie mit neuer Überschrift/)
  assert.match(await (await get(app, '/en')).text(), /Physiotherapy with a new heading/)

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
  assert.equal(contentRow?.decided_by, 'team@physio-muster.example')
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

test('the treatments editor changes session lengths and descriptions and adds a home visit treatment that can be booked', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const list = await get(app, '/admin/leistungen', cookie)
  assert.equal(list.status, 200)
  const listHtml = await list.text()
  assert.match(listHtml, /Einzeltherapie 45 Min\./)
  assert.match(listHtml, /Hausbesuch/)

  const edit = await get(app, '/admin/leistungen/physio45', cookie)
  assert.equal(edit.status, 200)
  const editHtml = await edit.text()
  assert.match(editHtml, /name="durationMin"/)
  assert.match(editHtml, /<option value="30">30 Minuten<\/option>/)
  assert.match(editHtml, /name="homeVisit"/)

  const saved = await post(app, '/admin/leistungen', {
    id: 'physio45',
    slug: 'physio45',
    nameDe: 'Einzeltherapie 45 Min. plus',
    nameEn: 'Individual therapy 45 min plus',
    descriptionDe: 'Beschreibung neu.',
    descriptionEn: 'New description.',
    durationMin: '60',
    priceTextDe: '€ 95',
    priceTextEn: '€ 95',
    bookableOnline: '1',
    emergency: '',
    active: '1',
    sort: '3',
  }, cookie)
  assert.equal(saved.status, 303)
  const treatment = await app.root.practice.treatment('physio45')
  assert.equal(treatment?.durationMin, 60)
  assert.equal(treatment?.nameDe, 'Einzeltherapie 45 Min. plus')
  assert.match(await (await get(app, '/leistungen/physio45')).text(), /60 Min\./)

  const created = await post(app, '/admin/leistungen', {
    id: '',
    slug: 'testleistung',
    nameDe: 'Testleistung',
    nameEn: 'Test treatment',
    descriptionDe: 'Kurz.',
    descriptionEn: 'Short.',
    durationMin: '30',
    priceTextDe: '',
    priceTextEn: '',
    bookableOnline: '1',
    emergency: '',
    homeVisit: '1',
    active: '1',
    sort: '50',
  }, cookie)
  assert.equal(created.status, 303)
  const fresh = await app.root.practice.treatmentBySlug('testleistung')
  assert.equal(fresh?.durationMin, 30)
  assert.equal(fresh?.homeVisit, true)
  assert.match(await (await get(app, '/leistungen')).text(), /Testleistung/)

  // Only 30, 45 or 60 minute sessions are accepted.
  const invalid = await post(app, '/admin/leistungen', {
    id: 'physio45',
    slug: 'physio45',
    nameDe: 'Einzeltherapie 45 Min. plus',
    nameEn: 'Individual therapy 45 min plus',
    descriptionDe: 'x',
    descriptionEn: 'x',
    durationMin: '2',
    priceTextDe: '',
    priceTextEn: '',
    bookableOnline: '1',
    emergency: '',
    active: '1',
    sort: '3',
  }, cookie)
  assert.equal(invalid.status, 400)
  assert.match(await invalid.text(), /30, 45, 60 Minuten/)
  assert.equal((await app.root.practice.treatment('physio45'))?.durationMin, 60)
})

test('practice facts, booking rules and team accounts are edited in the settings', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const page = await get(app, '/admin/einstellungen', cookie)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /Praxis &amp; Impressum/)

  const info = await post(app, '/admin/einstellungen/praxis', {
    name: 'Physiotherapie Muster',
    phone: '+43 1 555 0177',
    email: 'neu@physio-muster.example',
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
  const availability = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  assert.equal(availability.result.kind, 'ok')
  const slot = availability.result.kind === 'ok' ? availability.result.slots[0] : undefined
  assert.ok(slot !== undefined)
  const created = await app.root.router.request('/termin/buchen', formPost({
    treatmentId: 'physio45', practitionerId: 'muster', date, start: formatTime(slot!.startMin), locale: 'de',
    patientName: 'Auto Bestätigt', patientPhone: '+43 660 555 0199', patientEmail: 'auto@example.com', patientType: 'new', note: '', consent: 'on',
  }))
  assert.equal(created.status, 303)
  const booked = (await app.root.booking.list({ q: 'Auto Bestätigt' }))[0]
  assert.equal(booked?.status, 'confirmed')

  const team = await post(app, '/admin/einstellungen/team', {
    name: 'Assistenz Team',
    email: 'assistenz@physio-muster.example',
    password: 'ein sicheres Passwort',
    role: 'staff',
  }, cookie)
  assert.equal(team.status, 303)
  assert.match(team.headers.get('location') ?? '', /ok=/)
  assert.equal(await app.root.auth.userCount(), 2)
  const login = await app.root.router.request('/admin/anmeldung', formPost({ email: 'assistenz@physio-muster.example', password: 'ein sicheres Passwort' }))
  assert.equal(login.status, 303)
  const dup = await post(app, '/admin/einstellungen/team', { name: 'X', email: 'assistenz@physio-muster.example', password: 'ein sicheres Passwort', role: 'staff' }, cookie)
  assert.match(dup.headers.get('location') ?? '', /error=/)
  await app.root.db.run('DELETE FROM bookings')
  void existsSync
  void join
})

test('practitioner profiles and allowed treatments are edited in the settings', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  assert.match(await (await get(app, '/admin/einstellungen', cookie)).text(), /Therapeut:innen/)
  const form = await get(app, '/admin/einstellungen/behandler/albrecht', cookie)
  assert.equal(form.status, 200)
  const saved = await post(app, '/admin/einstellungen/behandler/albrecht', {
    name: 'Mag. Clara Wagner', title: 'Physiotherapeutin', roleDe: 'Physiotherapie', roleEn: 'Physiotherapy',
    specialtyDe: 'Manuelle Lymphdrainage', specialtyEn: 'Manual lymphatic drainage',
    bioDe: 'Neue Vita.', bioEn: 'New bio.', treatmentIds: 'lymph', sort: '3', active: '1',
  }, cookie)
  assert.equal(saved.status, 303)
  const albrecht = await app.root.practice.practitioner('albrecht')
  assert.equal(albrecht?.name, 'Mag. Clara Wagner')
  assert.deepEqual(albrecht?.treatmentIds, ['lymph'])
  assert.match(await (await get(app, '/team')).text(), /Mag\. Clara Wagner/)
  assert.match(await (await app.root.router.request('/en/team')).text(), /Manual lymphatic drainage/)
  const off = await post(app, '/admin/einstellungen/behandler/leitner', {
    name: 'Tobias Leitner, BSc', title: 'Sportphysiotherapeut', roleDe: 'Sportphysiotherapie', roleEn: 'Sports physiotherapy',
    specialtyDe: '', specialtyEn: '', bioDe: '', bioEn: '', sort: '2',
  }, cookie)
  assert.equal(off.status, 303)
  assert.doesNotMatch(await (await get(app, '/team')).text(), /Tobias Leitner/)
  assert.match(await (await get(app, '/admin/einstellungen', cookie)).text(), /Inaktiv/)
  await app.root.db.run('DELETE FROM bookings')
  const date = await openDay(app, 2)
  const forLymph = await app.root.booking.availability({ treatmentId: 'lymph', date })
  const forTherapy = await app.root.booking.availability({ treatmentId: 'physio45', date })
  assert.ok(forLymph.practitioners.some((item) => item.id === 'albrecht'))
  assert.ok(!forTherapy.practitioners.some((item) => item.id === 'albrecht'))
  assert.equal((await get(app, '/admin/einstellungen/behandler/unbekannt', cookie)).status, 404)
})

test('demo bookings and the demo series can be removed in the settings without touching real data or sending mail', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const before = await app.root.booking.list({ status: 'all' })
  const demoIds = new Set(before.map((item) => item.id))
  assert.ok(before.some((item) => item.reference.startsWith('PT-D')), 'the seed created demo bookings')
  const demoSeries = (await app.root.series.list()).find((item) => item.demo)
  assert.ok(demoSeries !== undefined, 'the seed created a demo series')
  const demoFile = demoSeries!.prescription === undefined ? undefined : await app.root.series.prescriptionFile(demoSeries!.prescription.id)
  assert.ok(demoFile !== undefined && existsSync(demoFile.path))
  // A real staff booking made before the cleanup must stay.
  const date = await openDay(app, 2)
  const avail = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  assert.equal(avail.result.kind, 'ok')
  const startMin = avail.result.kind === 'ok' ? avail.result.slots[0]!.startMin : 0
  await app.root.booking.create({
    treatmentId: 'physio45', practitionerId: 'muster', date, start: formatTime(startMin),
    patientName: 'Echte Patientin', patientPhone: '+43 660 555 0188', patientEmail: 'echt@example.com',
    isNewPatient: false, note: '', consent: true, locale: 'de',
  }, { source: 'staff' })
  const outboxBefore = await app.root.db.all<{ count: number }>('SELECT COUNT(*) AS count FROM mail_outbox')
  const page = await get(app, '/admin/einstellungen', cookie)
  assert.match(await page.text(), /Demo-Daten entfernen/)
  const removed = await post(app, '/admin/einstellungen/demo-termine/entfernen', {}, cookie)
  assert.equal(removed.status, 303)
  assert.match(removed.headers.get('location') ?? '', /ok=/)
  const after = await app.root.booking.list({ status: 'all' })
  assert.equal(after.some((item) => demoIds.has(item.id)), false)
  assert.equal(after.some((item) => item.patientName === 'Echte Patientin'), true)
  assert.equal((await app.root.series.list()).some((item) => item.demo), false)
  assert.equal(existsSync(demoFile!.path), false, 'the demo prescription file is removed')
  const outboxAfter = await app.root.db.all<{ count: number }>('SELECT COUNT(*) AS count FROM mail_outbox')
  assert.equal(outboxAfter[0]?.count, outboxBefore[0]?.count)
  const again = await post(app, '/admin/einstellungen/demo-termine/entfernen', {}, cookie)
  assert.equal(again.status, 303)
  assert.equal((await app.root.booking.list({ status: 'all' })).some((item) => demoIds.has(item.id)), false)
})

test('a fourth practitioner profile can be created, appears on the team page and gets working hours', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  assert.match(await (await get(app, '/admin/einstellungen', cookie)).text(), /Neue:r Therapeut:in/)
  const form = await get(app, '/admin/einstellungen/behandler/neu', cookie)
  assert.equal(form.status, 200)
  const formHtml = await form.text()
  assert.match(formHtml, /Neue:r Therapeut:in/)
  assert.match(formHtml, /Profil anlegen/)

  const invalid = await post(app, '/admin/einstellungen/behandler/neu', {
    name: 'A', title: '', roleDe: '', roleEn: '', specialtyDe: '', specialtyEn: '', bioDe: '', bioEn: '', sort: '4',
  }, cookie)
  assert.equal(invalid.status, 400)
  assert.match(await invalid.text(), /Name ist erforderlich/)

  const profile = {
    name: 'Dr. Anna Müller',
    title: 'Physiotherapeutin',
    roleDe: 'Neurologische Physiotherapie',
    roleEn: 'Neurological physiotherapy',
    specialtyDe: 'Neurologie',
    specialtyEn: 'Neurology',
    bioDe: 'Kurze Biografie.',
    bioEn: 'Short biography.',
    treatmentIds: 'neuro',
    sort: '4',
    active: '1',
  }
  const created = await post(app, '/admin/einstellungen/behandler/neu', profile, cookie)
  assert.equal(created.status, 303)
  assert.match(created.headers.get('location') ?? '', /^\/admin\/einstellungen\/behandler\/dr-anna-mueller\?ok=/)
  const anna = await app.root.practice.practitioner('dr-anna-mueller')
  assert.equal(anna?.name, 'Dr. Anna Müller')
  assert.equal(anna?.roleEn, 'Neurological physiotherapy')
  assert.deepEqual(anna?.treatmentIds, ['neuro'])
  assert.equal(anna?.active, true)
  assert.match(await (await get(app, '/team')).text(), /Dr\. Anna Müller/)
  assert.match(await (await app.root.router.request('/en/team')).text(), /Neurology/)
  assert.match(await (await get(app, '/admin/einstellungen/behandler/dr-anna-mueller', cookie)).text(), /Arbeitszeiten/)

  // A second person with the same name gets a unique id.
  const duplicate = await post(app, '/admin/einstellungen/behandler/neu', profile, cookie)
  assert.equal(duplicate.status, 303)
  assert.match(duplicate.headers.get('location') ?? '', /\/admin\/einstellungen\/behandler\/dr-anna-mueller-2\?ok=/)
  assert.equal((await app.root.practice.practitioners()).length, 5)

  // Without working hours the new person is never offered; she is eligible only for her allowed treatment.
  await app.root.db.run('DELETE FROM bookings')
  const date = await openDay(app, 2)
  const neuroBefore = await app.root.booking.availability({ treatmentId: 'neuro', date })
  assert.ok(neuroBefore.practitioners.some((item) => item.id === 'dr-anna-mueller'))
  assert.equal(neuroBefore.result.kind, 'ok')
  if (neuroBefore.result.kind === 'ok') assert.equal(neuroBefore.result.slots.some((slot) => slot.practitionerIds.includes('dr-anna-mueller')), false)
  const therapy = await app.root.booking.availability({ treatmentId: 'physio45', date })
  assert.equal(therapy.practitioners.some((item) => item.id === 'dr-anna-mueller'), false)

  const schedule = await post(app, '/admin/zeiten/mitarbeiter/dr-anna-mueller', {
    'sched-1-start': '', 'sched-1-end': '',
    'sched-2-start': '08:00', 'sched-2-end': '12:00',
    'sched-3-start': '', 'sched-3-end': '',
    'sched-4-start': '', 'sched-4-end': '',
    'sched-5-start': '', 'sched-5-end': '',
    'sched-6-start': '', 'sched-6-end': '',
    'sched-7-start': '', 'sched-7-end': '',
  }, cookie)
  assert.equal(schedule.status, 303)
  assert.match(schedule.headers.get('location') ?? '', /ok=/)
  const slots = await app.root.booking.availability({ treatmentId: 'neuro', practitionerId: 'dr-anna-mueller', date })
  assert.equal(slots.result.kind, 'ok')
  if (slots.result.kind === 'ok') {
    assert.ok(slots.result.slots.some((slot) => slot.startMin === 8 * 60))
    assert.equal(slots.result.slots.every((slot) => slot.practitionerIds.includes('dr-anna-mueller')), true)
  }
})
