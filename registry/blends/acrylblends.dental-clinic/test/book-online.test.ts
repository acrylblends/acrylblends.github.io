import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatTime } from '../plugins/booking/index.ts'
import { booted, formPost } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function clean(app: App): Promise<void> {
  await app.root.db.run('DELETE FROM bookings')
  await app.root.db.run('DELETE FROM reminders')
  await app.root.db.run('DELETE FROM mail_outbox')
  await app.root.db.run('DELETE FROM booking_events')
}

async function openSlot(app: App, treatmentId = 'kontrolle', practitionerId = 'muster', startOffset = 7): Promise<{ date: string; startMin: number }> {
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
  treatmentId: 'kontrolle',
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

test('the German booking flow: choose treatment, pick a slot, fill details, confirm, manage and cancel', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)

  const step1 = await get(app, '/termin')
  assert.equal(step1.status, 200)
  const step1Html = await step1.text()
  assert.match(step1Html, /Welche Behandlung brauchen Sie\?/)
  assert.match(step1Html, /Professionelle Zahnreinigung/)
  assert.match(step1Html, /Zahnnotfall/)

  const step2 = await get(app, `/termin?treatment=kontrolle&practitioner=muster&date=${date}`)
  assert.equal(step2.status, 200)
  const step2Html = await step2.text()
  assert.match(step2Html, /Wann passt es Ihnen\?/)
  assert.match(step2Html, new RegExp(`name="start" value="${formatTime(startMin)}"`))
  assert.match(step2Html, /name="start" value="[0-9]{2}:[0-9]{2}"/)

  const detailsUrl = `/termin/daten?treatment=kontrolle&practitioner=muster&date=${date}&start=${formatTime(startMin)}`
  const step3 = await get(app, detailsUrl)
  assert.equal(step3.status, 200)
  const step3Html = await step3.text()
  assert.match(step3Html, /Ihre Angaben/)
  assert.match(step3Html, /name="patientName"/)
  assert.match(step3Html, /name="patientPhone"/)
  assert.match(step3Html, /name="patientEmail"/)
  assert.match(step3Html, /name="patientType" value="new"/)
  assert.match(step3Html, /name="consent"/)
  assert.match(step3Html, /keine Gesundheits- oder Befunddaten/)
  assert.doesNotMatch(step3Html, /name="(diagnosis|history|symptoms|medication)"/)

  const submitted = await app.root.router.request('/termin/buchen', formPost(details(date, startMin)))
  assert.equal(submitted.status, 303)
  const location = submitted.headers.get('location') ?? ''
  assert.match(location, /^\/termin\/bestaetigt\/DM-[A-Z2-9]{6}\?t=[a-zA-Z0-9]+$/)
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
  assert.match(mails[0]!.subject, /Terminanfrage bei Zahnarztpraxis Dr\. Muster/)
  assert.match(mails[0]!.text, new RegExp(`/termin/verwalten/${record.manageToken}`))
  assert.match(mails[0]!.ics ?? '', /BEGIN:VEVENT/)

  const manage = await get(app, `/termin/verwalten/${record.manageToken}`)
  assert.equal(manage.status, 200)
  const manageHtml = await manage.text()
  assert.match(manageHtml, /Termin verwalten/)
  assert.match(manageHtml, /Termin absagen/)
  assert.match(manageHtml, /Termin verschieben/)

  // Reschedule to another free slot on a later open day.
  const later = await openSlot(app, 'kontrolle', 'muster', 9)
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
  assert.match(location, /^\/en\/booking\/confirmed\/DM-[A-Z2-9]{6}\?t=/)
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
  const res = await get(app, '/termin?treatment=notfall')
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /Zahnnotfall\? Bitte rufen Sie an\./)
  assert.match(html, /tel:\+4315550100/)
  assert.doesNotMatch(html, /name="patientName"/)
})

test('a closed day shows the closed message and a taken slot in the details URL returns 409', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openSlot(app)
  const closedDate = '2027-01-01'
  const closed = await get(app, `/termin?treatment=kontrolle&date=${closedDate}`)
  assert.equal(closed.status, 200)
  assert.match(await closed.text(), /Praxis ist an diesem Tag geschlossen|keine Termine frei/)

  const created = await app.root.booking.create(
    {
      treatmentId: 'kontrolle',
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
  const taken = await get(app, `/termin/daten?treatment=kontrolle&practitioner=muster&date=${date}&start=${formatTime(startMin)}`)
  assert.equal(taken.status, 409)
  assert.match(await taken.text(), /inzwischen vergeben/)
})
