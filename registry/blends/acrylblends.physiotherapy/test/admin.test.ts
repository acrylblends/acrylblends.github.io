import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { AuthError } from '../plugins/auth/index.ts'
import { formatTime } from '../plugins/booking/index.ts'
import { booted, formPost, readSetupCode, setupAdmin } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function get(app: App, path: string, cookie?: string): Promise<Response> {
  return app.root.router.request(path, cookie === undefined ? {} : { headers: { cookie } })
}

async function post(app: App, path: string, data: Record<string, string>, cookie: string): Promise<Response> {
  return app.root.router.request(path, formPost(data, cookie))
}

/** A future date on the given ISO weekday where the practice is open and not closed. */
async function openDay(app: App, weekday = 2, startOffset = 7): Promise<string> {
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

test('first-run setup refuses a missing or wrong code and locks after repeated wrong tries', async () => {
  const app = await booted()
  assert.equal(await app.root.auth.userCount(), 0)
  const code = readSetupCode(app)
  const page = await get(app, '/admin/einrichten')
  assert.equal(page.status, 200)
  const pageHtml = await page.text()
  assert.match(pageHtml, /Praxisverwaltung einrichten/)
  assert.match(pageHtml, /Einrichtungs-Code/)
  assert.match(pageHtml, /SETUP-CODE\.txt/)
  assert.match(pageHtml, /PHYSIO_SETUP_CODE/)
  assert.equal((await get(app, '/admin')).headers.get('location'), '/admin/einrichten')
  assert.equal((await get(app, '/admin/anmeldung')).headers.get('location'), '/admin/einrichten')

  const form = (overrides: Record<string, string>) => formPost({ name: 'Team', email: 'team@physio-muster.example', password: 'richtig langes Passwort', password2: 'richtig langes Passwort', ...overrides })
  const missing = await app.root.router.request('/admin/einrichten', form({}))
  assert.equal(missing.status, 403)
  assert.match(await missing.text(), /fehlt oder ist falsch/)
  assert.equal(await app.root.auth.userCount(), 0)

  const wrong = await app.root.router.request('/admin/einrichten', form({ code: 'falscher-code' }))
  assert.equal(wrong.status, 403)
  assert.match(await wrong.text(), /fehlt oder ist falsch/)

  // Three more wrong tries reach the limit of five and lock the form.
  assert.equal((await app.root.router.request('/admin/einrichten', form({ code: 'falsch-3' }))).status, 403)
  assert.equal((await app.root.router.request('/admin/einrichten', form({ code: 'falsch-4' }))).status, 403)
  const locked = await app.root.router.request('/admin/einrichten', form({ code: 'falsch-5' }))
  assert.equal(locked.status, 429)
  assert.match(await locked.text(), /Zu viele falsche Einrichtungs-Codes/)
  // Even the right code is refused while locked.
  const rightDuringLock = await app.root.router.request('/admin/einrichten', form({ code }))
  assert.equal(rightDuringLock.status, 429)
  assert.equal(await app.root.auth.userCount(), 0)
})

test('first-run setup accepts the right code once; the code is hashed at rest, removed, and setup is gone after the first account', async () => {
  const app = await booted()
  const code = readSetupCode(app)
  const plainFile = join(app.home, 'SETUP-CODE.txt')
  const hashFile = join(app.home, 'setup-code.json')
  assert.equal(existsSync(plainFile), true)
  const state = JSON.parse(readFileSync(hashFile, 'utf8')) as { hash: string }
  assert.match(state.hash, /^[0-9a-f]{64}$/)
  assert.equal(JSON.stringify(state).includes(code), false, 'the hash file does not hold the code itself')

  const mismatch = await app.root.router.request('/admin/einrichten', formPost({ code, name: 'Team', email: 'team@physio-muster.example', password: 'eins zwei drei', password2: 'anders vier' }))
  assert.equal(mismatch.status, 400)
  assert.match(await mismatch.text(), /stimmen nicht überein/)
  assert.equal(await app.root.auth.userCount(), 0)
  assert.equal(existsSync(plainFile), true, 'a failed form does not consume the code')

  const cookie = await setupAdmin(app)
  assert.match(cookie, /^sid=[0-9a-f]{64}$/)
  assert.equal(await app.root.auth.userCount(), 1)
  assert.equal(existsSync(plainFile), false)
  assert.equal(existsSync(hashFile), false)

  const secondSetup = await app.root.router.request('/admin/einrichten', formPost({ code, name: 'X', email: 'second@example.com', password: 'whatever long', password2: 'whatever long' }))
  assert.ok([302, 303].includes(secondSetup.status))
  assert.equal(secondSetup.headers.get('location'), '/admin/anmeldung')
  assert.equal(await app.root.auth.userCount(), 1)
  assert.equal((await get(app, '/admin/einrichten')).headers.get('location'), '/admin/anmeldung', 'no setup page after the first account')

  const notLoggedIn = await get(app, '/admin')
  assert.ok([302, 303].includes(notLoggedIn.status))
  assert.equal(notLoggedIn.headers.get('location'), '/admin/anmeldung')

  const dashboard = await get(app, '/admin', cookie)
  assert.equal(dashboard.status, 200)
  assert.match(dashboard.headers.get('cache-control') ?? '', /no-store/)
  const html = await dashboard.text()
  assert.match(html, /Übersicht/)
  assert.match(html, /Offene Anfragen/)
  assert.match(html, /Termine heute/)

  const logout = await post(app, '/admin/abmelden', {}, cookie)
  assert.equal(logout.status, 303)
  assert.match(logout.headers.get('set-cookie') ?? '', /sid=;/)
  assert.equal((await get(app, '/admin', cookie)).headers.get('location'), '/admin/anmeldung', 'the old session no longer works')

  const wrong = await app.root.router.request('/admin/anmeldung', formPost({ email: 'team@physio-muster.example', password: 'falsches Passwort' }))
  assert.equal(wrong.status, 401)
  const right = await app.root.router.request('/admin/anmeldung', formPost({ email: 'team@physio-muster.example', password: 'richtig langes Passwort' }))
  assert.equal(right.status, 303)
  assert.equal(right.headers.get('location'), '/admin')
  const freshCookie = (right.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  assert.equal((await get(app, '/admin', freshCookie)).status, 200)
})

test('PHYSIO_SETUP_CODE sets the setup code instead of a generated one', async () => {
  const previous = process.env.PHYSIO_SETUP_CODE
  process.env.PHYSIO_SETUP_CODE = 'env-code-12345'
  try {
    const app = await booted()
    assert.equal(existsSync(join(app.home, 'SETUP-CODE.txt')), false)
    assert.equal(existsSync(join(app.home, 'setup-code.json')), true)
    const refused = await app.root.router.request('/admin/einrichten', formPost({ code: 'falsch', name: 'Team', email: 'team@physio-muster.example', password: 'richtig langes Passwort', password2: 'richtig langes Passwort' }))
    assert.equal(refused.status, 403)
    const res = await app.root.router.request('/admin/einrichten', formPost({ code: 'env-code-12345', name: 'Team', email: 'team@physio-muster.example', password: 'richtig langes Passwort', password2: 'richtig langes Passwort' }))
    assert.equal(res.status, 303)
    assert.equal(await app.root.auth.userCount(), 1)
  } finally {
    if (previous === undefined) delete process.env.PHYSIO_SETUP_CODE
    else process.env.PHYSIO_SETUP_CODE = previous
  }
})

test('the bookings admin shows day, week and list views and handles accept, move, cancel, complete and no-show', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const record = (await app.root.booking.list({ status: 'requested' }))[0]
  assert.ok(record !== undefined, 'a seeded demo request exists')

  const day = await get(app, `/admin/termine?view=day&date=${record.date}`, cookie)
  assert.equal(day.status, 200)
  const dayHtml = await day.text()
  assert.match(dayHtml, /ad-sched-col/)
  assert.match(dayHtml, new RegExp(record.patientName.split(' ')[0]!))
  assert.match(dayHtml, new RegExp(`/admin/termine/${record.id}`))
  assert.match(dayHtml, /Tag/)
  assert.match(dayHtml, /Woche/)

  const week = await get(app, `/admin/termine?view=week&date=${record.date}`, cookie)
  assert.equal(week.status, 200)
  assert.equal((await week.text()).match(/class="ad-week-day"/g)?.length, 7)

  const list = await get(app, '/admin/termine?view=list&status=requested', cookie)
  assert.equal(list.status, 200)
  assert.match(await list.text(), new RegExp(record.reference))

  const detail = await get(app, `/admin/termine/${record.id}`, cookie)
  assert.equal(detail.status, 200)
  const detailHtml = await detail.text()
  assert.match(detailHtml, /Anfrage annehmen/)
  assert.match(detailHtml, /Termin verschieben/)
  assert.match(detailHtml, /Termin absagen/)
  assert.match(detailHtml, /Verlauf/)

  const accepted = await post(app, `/admin/termine/${record.id}/annehmen`, {}, cookie)
  assert.equal(accepted.status, 303)
  assert.equal((await app.root.booking.get(record.id))?.status, 'confirmed')
  const acceptedHtml = await (await get(app, accepted.headers.get('location') ?? '', cookie)).text()
  assert.match(acceptedHtml, /Anfrage bestätigt/)

  // Move to another open day and time.
  const targetDate = await openDay(app, 3, 9)
  const availability = await app.root.booking.availability({ treatmentId: record.treatmentId, practitionerId: record.practitionerId, date: targetDate })
  assert.equal(availability.result.kind, 'ok')
  const targetSlot = availability.result.kind === 'ok' ? availability.result.slots[0] : undefined
  assert.ok(targetSlot !== undefined)
  const moved = await post(app, `/admin/termine/${record.id}/verschieben`, { treatmentId: record.treatmentId, practitionerId: record.practitionerId, date: targetDate, start: formatTime(targetSlot!.startMin) }, cookie)
  assert.equal(moved.status, 303)
  const movedRecord = await app.root.booking.get(record.id)
  assert.equal(movedRecord?.date, targetDate)
  assert.equal(movedRecord?.startMin, targetSlot!.startMin)
  assert.equal(movedRecord?.status, 'confirmed')

  const completed = await post(app, `/admin/termine/${record.id}/abschliessen`, {}, cookie)
  assert.equal(completed.status, 303)
  assert.equal((await app.root.booking.get(record.id))?.status, 'completed')

  const second = (await app.root.booking.list({ status: 'requested' }))[0]
  if (second !== undefined) {
    await post(app, `/admin/termine/${second.id}/annehmen`, {}, cookie)
    const noShow = await post(app, `/admin/termine/${second.id}/nicht-erschienen`, {}, cookie)
    assert.equal(noShow.status, 303)
    assert.equal((await app.root.booking.get(second.id))?.status, 'no_show')
  }

  const third = (await app.root.booking.list({ status: 'confirmed' }))[0]
  assert.ok(third !== undefined)
  const cancelled = await post(app, `/admin/termine/${third.id}/stornieren`, { reason: 'Krankheit' }, cookie)
  assert.equal(cancelled.status, 303)
  assert.equal((await app.root.booking.get(third.id))?.status, 'cancelled')
  const mails = await app.root.db.all<{ kind: string; text: string }>('SELECT kind, text FROM mail_outbox ORDER BY id')
  assert.ok(mails.some((mail) => mail.kind === 'cancelled' && mail.text.includes('Krankheit')))
  assert.ok(mails.some((mail) => mail.kind === 'confirmed'))
  assert.ok(mails.some((mail) => mail.kind === 'moved'))
})

test('staff can create a booking; the slot is taken and a conflict comes back on the form', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const form = await get(app, '/admin/termine/neu', cookie)
  assert.equal(form.status, 200)
  assert.match(await form.text(), /Neuer Termin/)

  const date = await openDay(app, 2, 8)
  const availability = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  assert.equal(availability.result.kind, 'ok')
  const slot = availability.result.kind === 'ok' ? availability.result.slots.find((item) => item.startMin >= 9 * 60) ?? availability.result.slots[0] : undefined
  assert.ok(slot !== undefined)
  const data = {
    treatmentId: 'physio45',
    practitionerId: 'muster',
    date,
    start: formatTime(slot!.startMin),
    patientName: 'Praxis Telefon',
    patientPhone: '+43 1 555 0123',
    patientEmail: 'telefon@example.com',
    patientType: 'returning',
    note: '',
  }
  const created = await post(app, '/admin/termine', data, cookie)
  assert.equal(created.status, 303)
  const createdRecord = (await app.root.booking.list({ from: date, to: date, q: 'Praxis Telefon' }))[0]
  assert.ok(createdRecord !== undefined)
  assert.equal(createdRecord!.status, 'confirmed')
  assert.equal(createdRecord!.source, 'staff')

  const conflict = await post(app, '/admin/termine', { ...data, patientEmail: 'second@example.com' }, cookie)
  assert.equal(conflict.status, 400)
  assert.match(await conflict.text(), /inzwischen vergeben/)

  const after = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  if (after.result.kind === 'ok') assert.ok(!after.result.slots.some((item) => item.startMin === slot!.startMin))
})

test('opening hours, closures, blocks and staff schedules changed in the admin change what can be booked', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const overview = await get(app, '/admin/zeiten', cookie)
  assert.equal(overview.status, 200)
  const overviewHtml = await overview.text()
  assert.match(overviewHtml, /Ordinationszeiten/)
  assert.match(overviewHtml, /Weihnachten/)
  assert.match(overviewHtml, /Arbeitszeiten &amp; Pausen/)

  // Opening hours: narrow Friday morning to 09:00-12:00.
  const friday = await openDay(app, 5, 8)
  const form = new URLSearchParams()
  for (const day of [1, 2, 3, 4]) {
    form.set(`open-${String(day)}-0-start`, '08:00')
    form.set(`open-${String(day)}-0-end`, '12:00')
    form.set(`open-${String(day)}-1-start`, '13:00')
    form.set(`open-${String(day)}-1-end`, '17:00')
  }
  form.set('open-5-0-start', '09:00')
  form.set('open-5-0-end', '12:00')
  const savedHours = await app.root.router.request('/admin/zeiten/oeffnungszeiten', { method: 'POST', body: form, headers: { origin: 'http://localhost', cookie } })
  assert.equal(savedHours.status, 303)
  const fridaySlots = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date: friday })
  assert.equal(fridaySlots.result.kind, 'ok')
  if (fridaySlots.result.kind === 'ok') {
    assert.ok(!fridaySlots.result.slots.some((slot) => slot.startMin === 8 * 60), '08:00 is no longer offered on Friday')
    assert.ok(fridaySlots.result.slots.some((slot) => slot.startMin === 9 * 60), '09:00 is offered on Friday')
  }

  // Back to 08:00-12:00 on Friday.
  form.set('open-5-0-start', '08:00')
  await app.root.router.request('/admin/zeiten/oeffnungszeiten', { method: 'POST', body: form, headers: { origin: 'http://localhost', cookie } })

  // Overlapping windows are refused with a notice.
  const badForm = new URLSearchParams({ 'open-1-0-start': '08:00', 'open-1-0-end': '13:00', 'open-1-1-start': '12:00', 'open-1-1-end': '17:00' })
  const bad = await app.root.router.request('/admin/zeiten/oeffnungszeiten', { method: 'POST', body: badForm, headers: { origin: 'http://localhost', cookie } })
  assert.equal(bad.status, 303)
  assert.match(bad.headers.get('location') ?? '', /error=.*berschneiden/)

  // Closure closes a day.
  const tuesday = await openDay(app, 2, 10)
  const added = await post(app, '/admin/zeiten/sperren', { dateFrom: tuesday, dateTo: tuesday, label: 'Fortbildung' }, cookie)
  assert.equal(added.status, 303)
  const closedSlots = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date: tuesday })
  assert.deepEqual(closedSlots.result, { kind: 'closed', reason: 'closure' })
  const closures = await app.root.practice.closures()
  const closure = closures.find((item) => item.label === 'Fortbildung')
  assert.ok(closure !== undefined)
  const removed = await post(app, `/admin/zeiten/sperren/${String(closure!.id)}/loeschen`, {}, cookie)
  assert.equal(removed.status, 303)
  assert.equal((await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date: tuesday })).result.kind, 'ok')

  // Block for one practitioner leaves the other free.
  const wednesday = await openDay(app, 3, 11)
  const blocked = await post(app, '/admin/zeiten/blocks', { practitionerId: 'muster', date: wednesday, start: '09:00', end: '11:00', reason: 'Fortbildung' }, cookie)
  assert.equal(blocked.status, 303)
  const musterSlots = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date: wednesday })
  assert.equal(musterSlots.result.kind, 'ok')
  if (musterSlots.result.kind === 'ok') {
    assert.ok(!musterSlots.result.slots.some((slot) => slot.startMin >= 9 * 60 && slot.startMin < 11 * 60))
    assert.ok(musterSlots.result.slots.some((slot) => slot.startMin === 8 * 60))
    assert.ok(musterSlots.result.slots.some((slot) => slot.startMin === 11 * 60))
  }
  const leitnerSlots = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'leitner', date: wednesday })
  if (leitnerSlots.result.kind === 'ok') assert.ok(leitnerSlots.result.slots.some((slot) => slot.startMin === 9 * 60))
  const blocks = await app.root.practice.blocks()
  const block = blocks.find((item) => item.reason === 'Fortbildung')
  assert.ok(block !== undefined)
  await post(app, `/admin/zeiten/blocks/${String(block!.id)}/loeschen`, {}, cookie)
  assert.equal((await app.root.practice.blocks()).some((item) => item.id === block!.id), false)

  // Staff schedule: remove Thursday from Nina Albrecht, then restore.
  const editor = await get(app, '/admin/zeiten/mitarbeiter/albrecht', cookie)
  assert.equal(editor.status, 200)
  assert.match(await editor.text(), /Nina Albrecht, BSc/)
  const thursday = await openDay(app, 4, 12)
  await app.root.db.run('DELETE FROM bookings WHERE date IN (?, ?)', thursday, wednesday)
  const scheduleForm = new URLSearchParams()
  for (const day of [1, 2, 3]) {
    scheduleForm.set(`sched-${String(day)}-start`, '08:00')
    scheduleForm.set(`sched-${String(day)}-end`, '12:00')
  }
  scheduleForm.set('break-3-0-start', '09:00')
  scheduleForm.set('break-3-0-end', '09:30')
  scheduleForm.set('break-3-0-label', 'Besprechung')
  const savedSchedule = await app.root.router.request('/admin/zeiten/mitarbeiter/albrecht', { method: 'POST', body: scheduleForm, headers: { origin: 'http://localhost', cookie } })
  assert.equal(savedSchedule.status, 303)
  const noThursday = await app.root.booking.availability({ treatmentId: 'neuro', practitionerId: 'albrecht', date: thursday })
  assert.deepEqual(noThursday.result, { kind: 'ok', slots: [] })
  const wednesdayNeuro = await app.root.booking.availability({ treatmentId: 'neuro', practitionerId: 'albrecht', date: wednesday })
  assert.equal(wednesdayNeuro.result.kind, 'ok')
  if (wednesdayNeuro.result.kind === 'ok') {
    assert.ok(!wednesdayNeuro.result.slots.some((slot) => slot.startMin === 9 * 60), 'the break removes 09:00')
    assert.ok(wednesdayNeuro.result.slots.some((slot) => slot.startMin === 9 * 60 + 30), '09:30 starts after the break')
  }

  // A break outside working hours is refused.
  const badBreak = new URLSearchParams({ 'sched-1-start': '08:00', 'sched-1-end': '12:00', 'break-1-0-start': '11:30', 'break-1-0-end': '12:30' })
  const refused = await app.root.router.request('/admin/zeiten/mitarbeiter/albrecht', { method: 'POST', body: badBreak, headers: { origin: 'http://localhost', cookie } })
  assert.equal(refused.status, 200)
  assert.match(await refused.text(), /innerhalb der Arbeitszeit/)
})

test('admin forms refuse a foreign origin (csrf)', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const foreign = await app.root.router.request('/admin/zeiten/sperren', {
    method: 'POST',
    body: new URLSearchParams({ dateFrom: '2027-02-01', dateTo: '2027-02-01', label: 'X' }),
    headers: { origin: 'https://evil.example', cookie },
  })
  assert.equal(foreign.status, 403)
})

test('the admin replaces the hero YouTube link and the home page uses it at once', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  const before = await app.root.router.request('/', { headers: { cookie: 'consent=v1-1' } })
  assert.doesNotMatch(await before.text(), /youtube-nocookie\.com\/embed/, 'the demo starts without a hero video')

  const saved = await post(app, '/admin/hero', { youtubeUrl: 'https://www.youtube.com/watch?v=abcdefghijk' }, cookie)
  assert.equal(saved.status, 303)
  assert.match(saved.headers.get('location') ?? '', /ok=/)
  assert.equal((await app.root.practice.hero()).youtubeUrl, 'https://www.youtube.com/watch?v=abcdefghijk')
  const after = await app.root.router.request('/', { headers: { cookie: 'consent=v1-1' } })
  assert.match(await after.text(), /youtube-nocookie\.com\/embed\/abcdefghijk/)

  const invalid = await post(app, '/admin/hero', { youtubeUrl: 'https://example.com/not-a-video' }, cookie)
  assert.match(invalid.headers.get('location') ?? '', /error=/)
  assert.equal((await app.root.practice.hero()).youtubeUrl, 'https://www.youtube.com/watch?v=abcdefghijk')

  const cleared = await post(app, '/admin/hero', { youtubeUrl: '' }, cookie)
  assert.equal(cleared.status, 303)
  assert.equal((await app.root.practice.hero()).kind, 'none')
  const plain = await app.root.router.request('/', { headers: { cookie: 'consent=v1-1' } })
  assert.doesNotMatch(await plain.text(), /youtube-nocookie\.com\/embed/)

  const dashboard = await get(app, '/admin', cookie)
  assert.match(await dashboard.text(), /Hero-Video der Startseite/)
})

test('a 30-minute appointment gets the one-line block with the full text on hover and focus', async () => {
  const app = await booted()
  const cookie = await setupAdmin(app)
  await app.root.practice.saveTreatment({
    id: 'kurztest',
    slug: 'kurztest',
    nameDe: 'Kurzbehandlung',
    nameEn: 'Short treatment',
    durationMin: 30,
    homeVisit: false,
    bookableOnline: true,
    emergency: false,
    active: true,
    sort: 99,
  })
  const date = await openDay(app, 2, 14)
  await app.root.db.run('DELETE FROM bookings WHERE date = ?', date)
  const availability = await app.root.booking.availability({ treatmentId: 'kurztest', practitionerId: 'muster', date })
  assert.equal(availability.result.kind, 'ok')
  const slot = availability.result.kind === 'ok' ? availability.result.slots.find((item) => item.startMin >= 9 * 60) : undefined
  assert.ok(slot !== undefined)
  const start = formatTime(slot!.startMin)
  const created = await post(app, '/admin/termine', {
    treatmentId: 'kurztest',
    practitionerId: 'muster',
    date,
    start,
    patientName: 'Kurz Gast',
    patientPhone: '+43 660 555 0123',
    patientEmail: 'kurz@example.com',
    patientType: 'returning',
    note: '',
  }, cookie)
  assert.equal(created.status, 303)
  const html = await (await get(app, `/admin/termine?view=day&date=${date}`, cookie)).text()
  const match = /<a class="ad-appt ad-appt-confirmed ad-appt-short"[^>]*>.*?<\/a>/s.exec(html)
  assert.ok(match !== null, 'the 30-minute appointment uses the one-line short block')
  const block = match![0]
  assert.match(block, /ad-appt-line/)
  assert.match(block, new RegExp(`<strong>${start}</strong> Kurz Gast · Kurzbehandlung`))
  assert.match(block, new RegExp(`aria-label="${start} Kurz Gast · Kurzbehandlung · Bestätigt"`))
  assert.match(block, /ad-appt-tip/)
  assert.match(block, new RegExp(`ad-appt-tip" aria-hidden="true">${start} Kurz Gast · Kurzbehandlung · Bestätigt`))
  assert.match(html, /\.ad-appt-short:hover \.ad-appt-tip, \.ad-appt-short:focus-visible \.ad-appt-tip\{ display:block; \}/)
})

test('admin pages under the /app mount prefix keep links and forms under /app', async () => {
  const app = await booted()
  const shell = app.root.adminShell
  const html = shell.layout({
    request: new Request('https://box.example/app/admin'),
    title: 'Übersicht',
    active: 'dashboard',
    user: { id: 1, email: 'team@physio-muster.example', name: 'Team', role: 'admin', createdAt: '' },
    body: '<a href="/admin/termine">Termine</a><form method="post" action="/admin/hero"></form>',
    notice: null,
  })
  assert.match(html, /href="\/app\/admin\/termine"/)
  assert.match(html, /action="\/app\/admin\/hero"/)
  assert.match(html, /href="\/app\/admin"/)
  assert.match(html, /href="\/app\/admin\/zeiten"/)
  assert.equal(shell.prefixOf(new Request('https://box.example/app/admin/termine')), '/app')
  assert.equal(shell.prefixOf(new Request('https://box.example/admin/termine')), '')
  assert.equal(shell.prefixOf(new Request('https://box.example/app')), '/app')
  const login = shell.publicLayout(new Request('https://box.example/app/admin/anmeldung'), 'Anmeldung', '<form method="post" action="/admin/anmeldung"></form>')
  assert.match(login, /action="\/app\/admin\/anmeldung"/)
})

test('on a box the plain setup code is also written to the workspace root for box_file_read, and removed on use', async () => {
  const app = await booted()
  const saved = { broker: process.env.WEBBOXES_BROKER_URL, token: process.env.WEBBOXES_BOX_TOKEN }
  process.env.WEBBOXES_BOX_TOKEN = 'wbx_box_00000000-0000-0000-0000-000000000000_test'
  try {
    const { AuthService } = await import('../plugins/auth/index.ts')
    const boxHome = join(app.home, 'box-home')
    const boxRoot = join(app.home, 'box-root')
    const auth = new AuthService(app.root.db, boxHome, boxRoot)
    const logged: string[] = []
    await auth.initSetupCode((line) => logged.push(line))
    const homeCode = readFileSync(join(boxHome, 'SETUP-CODE.txt'), 'utf8').trim()
    const rootCode = readFileSync(join(boxRoot, 'SETUP-CODE.txt'), 'utf8').trim()
    assert.equal(homeCode, rootCode)
    assert.match(logged[0] ?? '', new RegExp(homeCode.replaceAll('-', '\\-')))
    assert.match(logged[0] ?? '', /box-root\/SETUP-CODE\.txt/)
    assert.equal(existsSync(join(boxHome, 'setup-code.json')), true)
    // A restart keeps the same code (the hash file and a plain copy agree).
    const again: string[] = []
    await auth.initSetupCode((line) => again.push(line))
    assert.equal(readFileSync(join(boxHome, 'SETUP-CODE.txt'), 'utf8').trim(), homeCode)
    await auth.completeSetup({ code: rootCode, email: 'box@physio-muster.example', password: 'richtig langes Passwort', name: 'Box' })
    assert.equal(await app.root.auth.userCount(), 1)
    assert.equal(existsSync(join(boxRoot, 'SETUP-CODE.txt')), false)
    assert.equal(existsSync(join(boxHome, 'SETUP-CODE.txt')), false)
    assert.equal(existsSync(join(boxHome, 'setup-code.json')), false)
  } finally {
    if (saved.broker === undefined) delete process.env.WEBBOXES_BROKER_URL
    else process.env.WEBBOXES_BROKER_URL = saved.broker
    if (saved.token === undefined) delete process.env.WEBBOXES_BOX_TOKEN
    else process.env.WEBBOXES_BOX_TOKEN = saved.token
  }
})


test('team accounts reset their password with an emailed single-use link that expires after 30 minutes', async () => {
  const app = await booted()
  await setupAdmin(app)
  const user = (await app.root.auth.listUsers())[0]!
  const sessionBefore = await app.root.auth.startSession(user.id)
  const oldPassword = 'richtig langes Passwort'
  const newPassword = 'noch langes Passwort'

  const forgotPage = await get(app, '/admin/passwort-vergessen')
  assert.equal(forgotPage.status, 200)
  assert.match(await forgotPage.text(), /Passwort zurücksetzen/)
  assert.match(await (await get(app, '/admin/anmeldung')).text(), /Passwort vergessen\?/)

  // An unknown address gets the same neutral answer and no mail.
  const unknown = await app.root.router.request('/admin/passwort-vergessen', formPost({ email: 'niemand@example.com' }))
  assert.equal(unknown.status, 200)
  assert.match(await unknown.text(), /Wenn ein Konto mit dieser E-Mail-Adresse existiert/)
  assert.equal((await app.root.db.all("SELECT id FROM mail_outbox WHERE kind = 'password_reset'")).length, 0)

  const requested = await app.root.router.request('/admin/passwort-vergessen', formPost({ email: user.email }))
  assert.equal(requested.status, 200)
  assert.match(await requested.text(), /Wenn ein Konto mit dieser E-Mail-Adresse existiert/)
  const mails = await app.root.db.all<{ recipient: string; subject: string; text: string }>("SELECT recipient, subject, text FROM mail_outbox WHERE kind = 'password_reset'")
  assert.equal(mails.length, 1)
  assert.equal(mails[0]!.recipient, user.email)
  assert.match(mails[0]!.subject, /Passwort zurücksetzen/)
  const link = /(http:\/\/localhost\/admin\/passwort-neu\?token=[A-Za-z0-9_-]+)/.exec(mails[0]!.text)?.[1] ?? ''
  const token = /token=([A-Za-z0-9_-]+)/.exec(link)?.[1] ?? ''
  assert.ok(token.length >= 40, 'the mail carries a long random token')
  assert.equal(link.includes(token), true)

  // Only a SHA-256 hash is stored, valid for 30 minutes from creation.
  const rows = await app.root.db.all<{ token_hash: string; user_id: number; expires_at: string; created_at: string }>('SELECT token_hash, user_id, expires_at, created_at FROM password_resets')
  assert.equal(rows.length, 1)
  assert.equal(rows[0]!.user_id, user.id)
  assert.equal(rows[0]!.token_hash, createHash('sha256').update(token, 'utf8').digest('hex'))
  assert.notEqual(rows[0]!.token_hash, token)
  assert.equal(new Date(rows[0]!.expires_at).getTime() - new Date(rows[0]!.created_at).getTime(), 30 * 60_000)

  // A second request inside the cooldown sends no new mail.
  const again = await app.root.router.request('/admin/passwort-vergessen', formPost({ email: user.email }))
  assert.equal(again.status, 200)
  assert.equal((await app.root.db.all("SELECT id FROM mail_outbox WHERE kind = 'password_reset'")).length, 1)

  const form = await get(app, `/admin/passwort-neu?token=${token}`)
  assert.equal(form.status, 200)
  assert.match(await form.text(), /Neues Passwort setzen/)
  const mismatch = await app.root.router.request('/admin/passwort-neu', formPost({ token, password: newPassword, password2: 'anders langes Passwort' }))
  assert.equal(mismatch.status, 400)
  assert.match(await mismatch.text(), /stimmen nicht überein/)
  assert.ok((await app.root.auth.verifyLogin(user.email, oldPassword)) !== undefined, 'the old password still works after a mismatch')

  const reset = await app.root.router.request('/admin/passwort-neu', formPost({ token, password: newPassword, password2: newPassword }))
  assert.equal(reset.status, 303)
  assert.match(reset.headers.get('location') ?? '', /^\/admin\/anmeldung\?ok=/)
  assert.equal(await app.root.auth.verifyLogin(user.email, oldPassword), undefined)
  assert.ok((await app.root.auth.verifyLogin(user.email, newPassword)) !== undefined)
  assert.equal(await app.root.auth.userFor(sessionBefore), undefined, 'existing sessions are signed out')
  assert.equal((await app.root.db.all('SELECT token_hash FROM password_resets')).length, 0)

  // Single use: the same link cannot set another password and shows as invalid.
  assert.equal((await get(app, `/admin/passwort-neu?token=${token}`)).status, 400)
  const reused = await app.root.router.request('/admin/passwort-neu', formPost({ token, password: 'drittes langes Passwort', password2: 'drittes langes Passwort' }))
  assert.equal(reused.status, 400)
  assert.match(await reused.text(), /ungültig oder abgelaufen/)
  assert.ok((await app.root.auth.verifyLogin(user.email, newPassword)) !== undefined)

  // Expiry and invalidation by a newer link (service-level with explicit times).
  const start = Date.now()
  const first = await app.root.auth.requestPasswordReset(user.email, new Date(start))
  assert.ok(first !== undefined)
  const insideCooldown = await app.root.auth.requestPasswordReset(user.email, new Date(start + 30_000))
  assert.equal(insideCooldown, undefined)
  const second = await app.root.auth.requestPasswordReset(user.email, new Date(start + 61_000))
  assert.ok(second !== undefined)
  assert.equal(await app.root.auth.passwordResetIsValid(first.token, new Date(start + 61_000)), false, 'a newer link invalidates the older one')
  assert.equal(await app.root.auth.passwordResetIsValid(second.token, new Date(start + 61_000 + 29 * 60_000)), true)
  assert.equal(await app.root.auth.passwordResetIsValid(second.token, new Date(start + 61_000 + 30 * 60_000 + 1)), false)
  await assert.rejects(
    () => app.root.auth.resetPassword(second.token, 'viertes langes Passwort', new Date(start + 61_000 + 30 * 60_000 + 1)),
    (error: unknown) => error instanceof AuthError && error.code === 'reset',
  )
})
