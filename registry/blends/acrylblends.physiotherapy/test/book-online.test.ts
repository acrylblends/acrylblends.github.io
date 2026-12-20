import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatTime } from '../plugins/booking/index.ts'
import { MAX_PRESCRIPTION_BYTES } from '../plugins/series/index.ts'
import { booted, formDataPost, formPost, setupAdmin } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function clean(app: App): Promise<void> {
  await app.root.db.run('DELETE FROM bookings')
  await app.root.db.run('DELETE FROM reminders')
  await app.root.db.run('DELETE FROM mail_outbox')
  await app.root.db.run('DELETE FROM booking_events')
}

async function openSlot(app: App, treatmentId = 'physio45', practitionerId = 'muster', startOffset = 7): Promise<{ date: string; startMin: number }> {
  const today = app.root.practice.today()
  for (let offset = startOffset; offset < startOffset + 30; offset += 1) {
    const date = app.root.practice.addDays(today, offset)
    const availability = await app.root.booking.availability({ treatmentId, practitionerId, date })
    if (availability.result.kind === 'ok' && availability.result.slots.length > 0) {
      const slot = availability.result.slots.find((item) => item.startMin >= 9 * 60) ?? availability.result.slots[0]!
      return { date, startMin: slot.startMin }
    }
  }
  throw new Error('no open slot')
}

async function get(app: App, path: string, cookie = ''): Promise<Response> {
  return app.root.router.request(path, cookie === '' ? {} : { headers: { cookie } })
}

const details = (date: string, startMin: number, overrides: Record<string, string> = {}) => ({
  treatmentId: 'physio45',
  practitionerId: 'muster',
  date,
  start: formatTime(startMin),
  locale: 'de',
  patientName: 'Online Patient',
  patientPhone: '+43 660 555 0199',
  patientEmail: 'online.patient@example.com',
  patientType: 'new',
  note: 'Bitte am Nachmittag, falls möglich.',
  consent: 'on',
  ...overrides,
})

const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n')

test('the German booking flow: choose treatment, pick a slot, fill details, confirm, manage and cancel', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)

  const step1 = await get(app, '/termin')
  assert.equal(step1.status, 200)
  const step1Html = await step1.text()
  assert.match(step1Html, /Welche Leistung brauchen Sie\?/)
  assert.match(step1Html, /Einzeltherapie 45 Min\./)
  assert.match(step1Html, /Akutschmerz-Termin/)

  const step2 = await get(app, `/termin?treatment=physio45&practitioner=muster&date=${date}`)
  assert.equal(step2.status, 200)
  const step2Html = await step2.text()
  assert.match(step2Html, /Wann passt es Ihnen\?/)
  assert.match(step2Html, new RegExp(`name="start" value="${formatTime(startMin)}"`))
  assert.match(step2Html, /name="start" value="[0-9]{2}:[0-9]{2}"/)

  const detailsUrl = `/termin/daten?treatment=physio45&practitioner=muster&date=${date}&start=${formatTime(startMin)}`
  const step3 = await get(app, detailsUrl)
  assert.equal(step3.status, 200)
  const step3Html = await step3.text()
  assert.match(step3Html, /Ihre Angaben/)
  assert.match(step3Html, /enctype="multipart\/form-data"/)
  assert.match(step3Html, /name="patientName"/)
  assert.match(step3Html, /name="patientPhone"/)
  assert.match(step3Html, /name="patientEmail"/)
  assert.match(step3Html, /name="patientType" value="new"/)
  assert.match(step3Html, /name="consent"/)
  assert.match(step3Html, /name="prescription"/)
  assert.match(step3Html, /name="seriesCode"/)
  assert.match(step3Html, /Absage &amp; Nichterscheinen/)
  assert.match(step3Html, /keine Gesundheits- oder Befunddaten/)
  assert.doesNotMatch(step3Html, /name="visitStreet"/, 'a treatment in the practice does not ask for a home address')
  assert.doesNotMatch(step3Html, /name="(diagnosis|history|symptoms|medication)"/)

  const submitted = await app.root.router.request('/termin/buchen', formPost(details(date, startMin)))
  assert.equal(submitted.status, 303)
  const location = submitted.headers.get('location') ?? ''
  assert.match(location, /^\/termin\/bestaetigt\/PT-[A-Z2-9]{6}\?t=[a-zA-Z0-9]+$/)
  const record = (await app.root.booking.list({}))[0]!
  assert.equal(record.status, 'requested')
  assert.equal(record.patientName, 'Online Patient')
  assert.equal(record.isNewPatient, true)
  assert.equal(record.note, 'Bitte am Nachmittag, falls möglich.')
  assert.equal(location, `/termin/bestaetigt/${record.reference}?t=${record.manageToken}`)

  const confirmation = await get(app, location)
  assert.equal(confirmation.status, 200)
  const confirmationHtml = await confirmation.text()
  assert.match(confirmationHtml, /Ihre Terminanfrage ist eingegangen/)
  assert.match(confirmationHtml, new RegExp(record.reference))
  assert.match(confirmationHtml, new RegExp(`/termin/verwalten/${record.manageToken}`))
  assert.match(confirmationHtml, new RegExp(`/termin/kalender/${record.manageToken}\\.ics`))
  assert.match(confirmationHtml, /online\.patient@example\.com/)

  const withoutToken = await get(app, `/termin/bestaetigt/${record.reference}`)
  const withoutTokenHtml = await withoutToken.text()
  assert.doesNotMatch(withoutTokenHtml, new RegExp(record.manageToken), 'without the token the page does not reveal the manage link')

  const calendar = await get(app, `/termin/kalender/${record.manageToken}.ics`)
  assert.equal(calendar.status, 200)
  assert.match(calendar.headers.get('content-type') ?? '', /text\/calendar/)
  assert.match(calendar.headers.get('content-disposition') ?? '', new RegExp(`termin-${record.reference}\\.ics`))
  const ics = await calendar.text()
  assert.match(ics, /BEGIN:VCALENDAR/)
  assert.match(ics, /DTSTART;TZID=Europe\/Vienna:/)

  const mails = await app.root.db.all<{ kind: string; recipient: string; subject: string; text: string; ics: string | null }>('SELECT kind, recipient, subject, text, ics FROM mail_outbox ORDER BY id')
  assert.equal(mails.length, 1)
  assert.equal(mails[0]!.kind, 'requested')
  assert.equal(mails[0]!.recipient, 'online.patient@example.com')
  assert.match(mails[0]!.subject, /Terminanfrage bei Physiotherapie Muster/)
  assert.match(mails[0]!.text, new RegExp(`/termin/verwalten/${record.manageToken}`))
  assert.match(mails[0]!.ics ?? '', /BEGIN:VEVENT/)

  const manage = await get(app, `/termin/verwalten/${record.manageToken}`)
  assert.equal(manage.status, 200)
  const manageHtml = await manage.text()
  assert.match(manageHtml, /Termin verwalten/)
  assert.match(manageHtml, /Termin absagen/)
  assert.match(manageHtml, /Termin verschieben/)
  assert.match(manageHtml, /Absage &amp; Nichterscheinen/)

  // Reschedule to another free slot on a later open day.
  const later = await openSlot(app, 'physio45', 'muster', 9)
  const manageQuery = await get(app, `/termin/verwalten/${record.manageToken}?date=${later.date}&practitioner=muster`)
  assert.equal(manageQuery.status, 200)
  const manageQueryHtml = await manageQuery.text()
  assert.match(manageQueryHtml, new RegExp(`name="start" value="${formatTime(later.startMin)}"`))
  const moved = await app.root.router.request(
    `/termin/verwalten/${record.manageToken}/verschieben`,
    formPost({ date: later.date, start: formatTime(later.startMin), practitionerId: 'muster' }),
  )
  assert.equal(moved.status, 303)
  assert.equal(moved.headers.get('location'), `/termin/verwalten/${record.manageToken}?state=moved`)
  const movedRecord = await app.root.booking.get(record.id)
  assert.equal(movedRecord?.date, later.date)
  assert.equal(movedRecord?.status, 'requested')

  const cancelled = await app.root.router.request(`/termin/verwalten/${record.manageToken}/stornieren`, formPost({}))
  assert.equal(cancelled.status, 303)
  assert.equal(cancelled.headers.get('location'), `/termin/verwalten/${record.manageToken}?state=cancelled`)
  assert.equal((await app.root.booking.get(record.id))?.status, 'cancelled')
  const afterCancel = await app.root.db.all<{ kind: string }>('SELECT kind FROM mail_outbox ORDER BY id')
  assert.deepEqual(afterCancel.map((row) => row.kind), ['requested', 'moved', 'cancelled'])
})

test('the English booking flow uses /en/booking, English emails and the English manage path', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)
  const step1 = await get(app, '/en/booking')
  assert.equal(step1.status, 200)
  assert.match(await step1.text(), /Which treatment do you need\?/)
  const submitted = await app.root.router.request(
    '/en/booking/book',
    formPost(details(date, startMin, { locale: 'en', patientEmail: 'english.patient@example.com' })),
  )
  assert.equal(submitted.status, 303)
  const location = submitted.headers.get('location') ?? ''
  assert.match(location, /^\/en\/booking\/confirmed\/PT-[A-Z2-9]{6}\?t=/)
  const record = (await app.root.booking.list({}))[0]!
  assert.equal(record.locale, 'en')
  const mails = await app.root.db.all<{ subject: string; text: string }>('SELECT subject, text FROM mail_outbox')
  assert.match(mails[0]!.subject, /Appointment request at/)
  assert.match(mails[0]!.text, /\/en\/booking\/manage\//)
  const calendar = await get(app, `/en/booking/calendar/${record.manageToken}.ics`)
  assert.equal(calendar.status, 200)
  const manage = await get(app, `/en/booking/manage/${record.manageToken}`)
  assert.equal(manage.status, 200)
  assert.match(await manage.text(), /Manage appointment/)
  assert.match(location, new RegExp(record.reference))
})

test('two simultaneous HTTP bookings for one slot: one is created, the other gets a conflict page (409)', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)
  const first = app.root.router.request('/termin/buchen', formPost(details(date, startMin, { patientEmail: 'a@example.com' })))
  const second = app.root.router.request('/termin/buchen', formPost(details(date, startMin, { patientEmail: 'b@example.com' })))
  const [a, b] = await Promise.all([first, second])
  const statuses = [a.status, b.status].sort((x, y) => x - y)
  assert.deepEqual(statuses, [303, 409])
  const conflict = a.status === 409 ? a : b
  assert.match(await conflict.text(), /Dieser Termin ist inzwischen vergeben/)
  const count = await app.root.db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM bookings WHERE date = ? AND start_min = ? AND status IN ('requested', 'confirmed')`, date, startMin)
  assert.equal(count!.count, 1)
})

test('invalid details come back as 400 with the form and messages; foreign origins are refused', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)
  const bad = await app.root.router.request('/termin/buchen', formPost(details(date, startMin, { patientEmail: 'nope', consent: '', patientName: '' })))
  assert.equal(bad.status, 400)
  const html = await bad.text()
  assert.match(html, /Bitte geben Sie Ihren Namen an/)
  assert.match(html, /Bitte geben Sie eine gültige E-Mail-Adresse an/)
  assert.match(html, /Bitte bestätigen Sie die Datenschutzerklärung/)
  assert.equal((await app.root.booking.list({})).length, 0)

  const noType = await app.root.router.request('/termin/buchen', formPost(details(date, startMin, { patientType: '' })))
  assert.equal(noType.status, 400)
  assert.match(await noType.text(), /Bitte wählen Sie, ob Sie neu bei uns sind/)

  const foreign = await app.root.router.request('/termin/buchen', {
    method: 'POST',
    body: new URLSearchParams(details(date, startMin)),
    headers: { origin: 'https://evil.example' },
  })
  assert.equal(foreign.status, 403)
})

test('the emergency treatment shows the phone number instead of the booking form', async () => {
  const app = await booted()
  const res = await get(app, '/termin?treatment=akut')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /Akutschmerz-Termin\? Bitte rufen Sie an\./)
  assert.match(html, /tel:\+4315550200/)
  assert.doesNotMatch(html, /name="patientName"/)
})

test('a closed day shows the closed message and a taken slot in the details URL returns 409', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)
  const closedDate = '2027-01-01'
  const closed = await get(app, `/termin?treatment=physio45&date=${closedDate}`)
  assert.equal(closed.status, 200)
  assert.match(await closed.text(), /Praxis ist an diesem Tag geschlossen|keine Termine frei/)

  const created = await app.root.booking.create(
    {
      treatmentId: 'physio45',
      practitionerId: 'muster',
      date,
      start: formatTime(startMin),
      patientName: 'Taken Slot',
      patientPhone: '+43 660 555 0123',
      patientEmail: 'taken@example.com',
      isNewPatient: false,
      note: '',
      consent: 'on',
      locale: 'de',
    },
    { source: 'online' },
  )
  assert.ok(created.id)
  const taken = await get(app, `/termin/daten?treatment=physio45&practitioner=muster&date=${date}&start=${formatTime(startMin)}`)
  assert.equal(taken.status, 409)
  assert.match(await taken.text(), /inzwischen vergeben/)
})

test('a home visit asks for the service address, refuses it missing and stores it on the booking', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app, 'hausbesuch', 'muster')
  const detailsUrl = `/termin/daten?treatment=hausbesuch&practitioner=muster&date=${date}&start=${formatTime(startMin)}`
  const form = await (await get(app, detailsUrl)).text()
  assert.match(form, /name="visitStreet"/)
  assert.match(form, /name="visitZip"/)
  assert.match(form, /name="visitCity"/)

  const missing = await app.root.router.request(
    '/termin/buchen',
    formPost(details(date, startMin, { treatmentId: 'hausbesuch', visitStreet: '', visitZip: '', visitCity: '' })),
  )
  assert.equal(missing.status, 400)
  assert.match(await missing.text(), /Bitte geben Sie für den Hausbesuch Straße, PLZ und Ort an/)
  assert.equal((await app.root.booking.list({})).length, 0)

  const ok = await app.root.router.request(
    '/termin/buchen',
    formPost(
      details(date, startMin, {
        treatmentId: 'hausbesuch',
        visitStreet: 'Beispielgasse 7',
        visitZip: '1020',
        visitCity: 'Wien',
      }),
    ),
  )
  assert.equal(ok.status, 303)
  const record = (await app.root.booking.list({}))[0]!
  assert.equal(record.visitStreet, 'Beispielgasse 7')
  assert.equal(record.visitZip, '1020')
  assert.equal(record.visitCity, 'Wien')
  const outbox = await app.root.db.get<{ text: string }>('SELECT text FROM mail_outbox ORDER BY id DESC LIMIT 1')
  assert.match(outbox!.text, /Hausbesuch-Adresse: Beispielgasse 7, 1020 Wien/)

  // The admin detail shows the address.
  const cookie = await setupAdmin(app)
  const detail = await get(app, `/admin/termine/${record.id}`, cookie)
  assert.equal(detail.status, 200)
  assert.match(await detail.text(), /Hausbesuch<\/dt><dd>Beispielgasse 7, 1020 Wien/)
})

test('a new prescription is stored privately and creates a series; wrong types and oversized files are refused', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)
  const post = (extra: Record<string, string | { filename: string; bytes: Uint8Array; type?: string }>) =>
    app.root.router.request(
      '/termin/buchen',
      formDataPost({
        ...details(date, startMin, { patientEmail: 'script.patient@example.com' }),
        ...extra,
      }),
    )

  // Wrong type refused.
  const wrong = await post({ prescription: { filename: 'x.pdf', bytes: new TextEncoder().encode('not a prescription'), type: 'application/pdf' } })
  assert.equal(wrong.status, 400)
  assert.match(await wrong.text(), /Verordnung als PDF, JPEG oder PNG/)
  assert.equal((await app.root.booking.list({})).length, 0)
  assert.equal((await app.root.series.list()).filter((item) => !item.demo).length, 0)

  // Oversized file refused (just over the 5 MB cap, still inside the multipart body limit).
  const big = new Uint8Array(MAX_PRESCRIPTION_BYTES + 1)
  big.set([0x25, 0x50, 0x44, 0x46, 0x2d])
  const tooBig = await post({ prescription: { filename: 'big.pdf', bytes: big, type: 'application/pdf' } })
  assert.equal(tooBig.status, 400)
  assert.match(await tooBig.text(), /zu groß/)
  assert.equal((await app.root.booking.list({})).length, 0)

  // File and series code together refused.
  const both = await post({
    prescription: { filename: 'scan.pdf', bytes: PDF, type: 'application/pdf' },
    seriesCode: 'SER-ABC234',
  })
  assert.equal(both.status, 400)
  assert.match(await both.text(), /nicht beides/)

  // Valid PDF creates the series with 6 sessions, counts this booking and shows the code and remaining count.
  const ok = await post({ prescription: { filename: 'verordnung.pdf', bytes: PDF, type: 'application/pdf' }, seriesSessions: '6' })
  assert.equal(ok.status, 303)
  const record = (await app.root.booking.list({})).find((item) => item.patientEmail === 'script.patient@example.com')!
  assert.notEqual(record.seriesId, null)
  const series = (await app.root.series.get(record.seriesId!))!
  assert.equal(series.totalSessions, 6)
  assert.equal(series.countedSessions, 1)
  assert.equal(series.remainingSessions, 5)
  assert.equal(series.prescription?.mime, 'application/pdf')
  assert.equal(series.prescription?.filename, 'verordnung.pdf')
  // Stored privately in the app home, never under the public media route.
  const stored = await app.root.series.prescriptionFile(series.prescription!.id)
  assert.ok(stored?.path.startsWith(app.home))
  const viaMedia = await get(app, `/media/${encodeURIComponent(stored!.path.split('/').pop()!)}`)
  assert.equal(viaMedia.status, 404)

  const confirmation = await (await get(app, ok.headers.get('location') ?? '')).text()
  assert.match(confirmation, new RegExp(series.code))
  assert.match(confirmation, /5 von 6 Einheiten noch frei zum Buchen/)
  assert.doesNotMatch(confirmation, /Noch 5 von 6 Einheiten/, 'the wording counts bookings, not finished treatments')
  // The English page uses the same booking wording.
  const english = await (await get(app, `/en/booking/confirmed/${record.reference}?t=${record.manageToken}`)).text()
  assert.match(english, /5 of 6 sessions still free to book/)
  assert.doesNotMatch(english, /5 of 6 sessions left/)

  const outbox = await app.root.db.get<{ text: string }>('SELECT text FROM mail_outbox ORDER BY id DESC LIMIT 1')
  assert.match(outbox!.text, new RegExp(`Serie: ${series.code} · 5 von 6 Einheiten noch frei zum Buchen`))

  // The prescription is served only through the admin route: refused without a session, served with one.
  const noSession = await get(app, `/admin/serien/verordnung/${series.prescription!.id}`)
  assert.equal(noSession.status, 403)
  const cookie = await setupAdmin(app)
  const download = await get(app, `/admin/serien/verordnung/${series.prescription!.id}`, cookie)
  assert.equal(download.status, 200)
  assert.equal(download.headers.get('content-type'), 'application/pdf')
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff')
  assert.match(download.headers.get('cache-control') ?? '', /no-store/)
  assert.match(download.headers.get('content-disposition') ?? '', /verordnung\.pdf/)
  assert.deepEqual(new Uint8Array(await download.arrayBuffer()).slice(0, 5), PDF.slice(0, 5))

  // Further sessions: another booking with the same code counts once more; a wrong email is refused.
  const { date: date2, startMin: start2 } = await openSlot(app, 'physio45', 'muster', 9)
  const wrongEmail = await app.root.router.request(
    '/termin/buchen',
    formPost({ ...details(date2, start2, { patientEmail: 'someone.else@example.com', seriesCode: series.code }) }),
  )
  assert.equal(wrongEmail.status, 400)
  assert.match(await wrongEmail.text(), /E-Mail-Adresse passt nicht zu dieser Serie/)
  const next = await app.root.router.request(
    '/termin/buchen',
    formPost({ ...details(date2, start2, { patientEmail: 'script.patient@example.com', seriesCode: series.code }) }),
  )
  assert.equal(next.status, 303)
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 4)

  // The admin series page lists the series with its remaining count.
  const list = await get(app, '/admin/serien', cookie)
  assert.equal(list.status, 200)
  const listHtml = await list.text()
  assert.match(listHtml, new RegExp(series.code))
  assert.match(listHtml, /PDF öffnen/)
})
