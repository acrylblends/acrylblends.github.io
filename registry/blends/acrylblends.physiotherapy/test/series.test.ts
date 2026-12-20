import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BookingError, formatTime } from '../plugins/booking/index.ts'
import { MAX_PRESCRIPTION_BYTES, SeriesError, detectPrescriptionMime, remainingSessions } from '../plugins/series/index.ts'
import { booted } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function openSlot(app: App, treatmentId = 'physio45', practitionerId = 'muster', startOffset = 7): Promise<{ date: string; startMin: number }> {
  const today = app.root.practice.today()
  for (let offset = startOffset; offset < startOffset + 40; offset += 1) {
    const date = app.root.practice.addDays(today, offset)
    const availability = await app.root.booking.availability({ treatmentId, practitionerId, date })
    if (availability.result.kind === 'ok' && availability.result.slots.length > 0) {
      const slot = availability.result.slots.find((item) => item.startMin >= 9 * 60) ?? availability.result.slots[0]!
      return { date, startMin: slot.startMin }
    }
  }
  throw new Error('no open slot')
}

const bookingInput = (date: string, startMin: number, email: string, seriesCode?: string) => ({
  treatmentId: 'physio45',
  practitionerId: 'muster',
  date,
  start: formatTime(startMin),
  patientName: 'Serien Patient',
  patientPhone: '+43 660 555 0177',
  patientEmail: email,
  isNewPatient: false,
  note: '',
  consent: 'on',
  locale: 'de' as const,
  ...(seriesCode === undefined ? {} : { seriesCode }),
})

test('remaining sessions never go below zero and a cancelled, rebooked session counts once', async () => {
  const app = await booted()
  const email = 'series.patient@example.com'
  const series = await app.root.series.createSeries({ patientName: 'Serien Patient', patientEmail: email, patientPhone: '+43 660 555 0177', totalSessions: 2 })
  assert.equal(series.remainingSessions, 2)
  const slot = await openSlot(app)

  const first = await app.root.booking.create(bookingInput(slot.date, slot.startMin, email, series.code), { source: 'staff' })
  assert.equal(first.seriesId, series.id)
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 1)

  // Fill the series and try one session too many: refused, count stays at 0, no third booking.
  const slot2 = await openSlot(app, 'physio45', 'muster', 9)
  const second = await app.root.booking.create(bookingInput(slot2.date, slot2.startMin, email, series.code), { source: 'staff' })
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  const slot3 = await openSlot(app, 'physio45', 'muster', 10)
  await assert.rejects(
    () => app.root.booking.create(bookingInput(slot3.date, slot3.startMin, email, series.code), { source: 'staff' }),
    (error: unknown) => error instanceof BookingError && error.field === 'seriesEmpty',
  )
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  const linked = await app.root.db.all<{ id: string }>('SELECT id FROM bookings WHERE series_id = ?', series.id)
  assert.equal(linked.length, 2)
  assert.equal(remainingSessions(1, 2), 0, 'the pure formula never goes below zero')
  // Even if stored data counted more bookings than the total, the usage query clamps at zero.
  const oversized = await app.root.series.createSeries({ patientName: 'Extra', patientEmail: 'extra@example.com', patientPhone: '', totalSessions: 1 })
  const extraSlot = await openSlot(app, 'physio45', 'muster', 11)
  const extra1 = await app.root.booking.create(bookingInput(extraSlot.date, extraSlot.startMin, 'extra@example.com', oversized.code), { source: 'staff' })
  const nowIso = new Date().toISOString()
  await app.root.db.run(
    `INSERT INTO bookings (id, reference, treatment_id, practitioner_id, date, start_min, duration_min, patient_name, patient_phone, patient_email,
       is_new_patient, note, gdpr_consent_at, status, manage_token, locale, source, calendar_sequence, series_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', ?, 'confirmed', ?, 'de', 'staff', 0, ?, ?, ?)`,
    'raw-second',
    'PT-RAW001',
    'physio45',
    'muster',
    extraSlot.date,
    extraSlot.startMin + 120,
    45,
    'Extra',
    '',
    'extra@example.com',
    nowIso,
    'raw-token',
    oversized.id,
    nowIso,
    nowIso,
  )
  assert.equal((await app.root.series.usage(oversized.id)).counted, 2)
  assert.equal((await app.root.series.usage(oversized.id)).remaining, 0)
  assert.ok(extra1.id)

  // Cancel the first session: the unit is released. Rebooking it counts once, not twice.
  await app.root.booking.cancel(first.id, 'test')
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 1)
  assert.equal((await app.root.series.get(series.id))!.countedSessions, 1)
  const rebooked = await app.root.booking.create(bookingInput(slot.date, slot.startMin, email, series.code), { source: 'staff' })
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  assert.equal((await app.root.series.get(series.id))!.countedSessions, 2)

  // Moving keeps counting the booking exactly once.
  const movedSlot = await openSlot(app, 'physio45', 'muster', 14)
  await app.root.booking.move(rebooked.id, { date: movedSlot.date, startMin: movedSlot.startMin }, 'test')
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  assert.equal((await app.root.series.get(series.id))!.countedSessions, 2)

  // Cancelling again releases the unit and rebooking a third time still uses exactly one unit, not two.
  await app.root.booking.cancel(rebooked.id, 'test')
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 1)
  const third = await app.root.booking.create(bookingInput(movedSlot.date, movedSlot.startMin, email, series.code), { source: 'staff' })
  assert.equal(third.seriesId, series.id)
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  assert.equal((await app.root.series.get(series.id))!.countedSessions, 2)

  // Completed and no-show sessions stay counted once each.
  await app.root.booking.complete(third.id, 'test')
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  assert.equal((await app.root.series.get(series.id))!.countedSessions, 2)
  await app.root.booking.noShow(second.id, 'test')
  assert.equal((await app.root.series.get(series.id))!.remainingSessions, 0)
  assert.equal((await app.root.series.get(series.id))!.countedSessions, 2)
})

test('a series code checks existence, the patient email and remaining sessions', async () => {
  const app = await booted()
  const email = 'code.patient@example.com'
  const series = await app.root.series.createSeries({ patientName: 'Code Patient', patientEmail: email, patientPhone: '', totalSessions: 1 })
  const slot = await openSlot(app)

  await assert.rejects(
    () => app.root.booking.create(bookingInput(slot.date, slot.startMin, email, 'SER-ZZZZZZ'), { source: 'staff' }),
    (error: unknown) => error instanceof BookingError && error.field === 'series',
  )
  await assert.rejects(
    () => app.root.booking.create(bookingInput(slot.date, slot.startMin, 'other@example.com', series.code), { source: 'staff' }),
    (error: unknown) => error instanceof BookingError && error.field === 'seriesEmail',
  )
  assert.equal((await app.root.series.byCode('ser-' + series.code.slice(4).toLowerCase()))?.id, series.id, 'a lower-case code is accepted')
  assert.equal(await app.root.series.byCode('nope'), undefined)

  const ok = await app.root.booking.create(bookingInput(slot.date, slot.startMin, email, series.code.toLowerCase()), { source: 'staff' })
  assert.equal(ok.seriesId, series.id)
  const slot2 = await openSlot(app, 'physio45', 'muster', 9)
  await assert.rejects(
    () => app.root.booking.create(bookingInput(slot2.date, slot2.startMin, email, series.code), { source: 'staff' }),
    (error: unknown) => error instanceof BookingError && error.field === 'seriesEmpty',
  )
  await assert.rejects(() => app.root.series.createSeries({ patientName: 'X', patientEmail: email, patientPhone: '', totalSessions: 0 }), SeriesError)
})

test('prescription files accept only PDF, JPEG and PNG under the size cap', async () => {
  const app = await booted()
  const pdf = new TextEncoder().encode('%PDF-1.7\n')
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
  assert.equal(detectPrescriptionMime(pdf), 'application/pdf')
  assert.equal(detectPrescriptionMime(png), 'image/png')
  assert.equal(detectPrescriptionMime(jpeg), 'image/jpeg')
  assert.equal(detectPrescriptionMime(new TextEncoder().encode('GIF89a')), undefined)
  assert.equal(detectPrescriptionMime(new Uint8Array()), undefined)

  const pngUp = app.root.series.validateUpload({ filename: 'scan.png', bytes: png })
  assert.equal(pngUp.mime, 'image/png')
  assert.equal(pngUp.filename, 'scan.png')
  assert.equal(app.root.series.validateUpload({ filename: '../../etc/verordnung.JPG', bytes: jpeg }).filename, 'verordnung.JPG')
  assert.equal(app.root.series.validateUpload({ filename: '', bytes: pdf }).filename, 'verordnung.pdf')

  assert.throws(() => app.root.series.validateUpload({ filename: 'x.pdf', bytes: new TextEncoder().encode('plain text') }), /Nur PDF, JPEG oder PNG/)
  assert.throws(() => app.root.series.validateUpload({ filename: 'x.pdf', bytes: new Uint8Array() }), /leer/)
  const big = new Uint8Array(MAX_PRESCRIPTION_BYTES + 1)
  big.set([0x25, 0x50, 0x44, 0x46, 0x2d])
  assert.throws(() => app.root.series.validateUpload({ filename: 'big.pdf', bytes: big }), /zu groß/)
})

test('in a box the prescription route asks permissions.may box.admin; locally only the admin session opens it', async () => {
  const app = await booted()
  const demo = (await app.root.series.list()).find((item) => item.demo)
  assert.ok(demo?.prescription !== undefined, 'the demo series carries a demo prescription')
  const id = demo!.prescription!.id
  const path = `/admin/serien/verordnung/${id}`

  // Locally the box helper never grants anything, even with a proof header.
  const localMay = await app.root.box.may(new Request('http://localhost/', { headers: { 'webboxes-person-proof': 'anything' } }), 'box.admin')
  assert.equal(localMay, false)
  assert.equal((await app.root.router.request(path)).status, 403)
  assert.equal((await app.root.router.request(path, { headers: { 'webboxes-person-proof': 'anything' } })).status, 403)

  // In a box the platform is asked; a fake fetch stands in for the broker.
  const previous = { url: process.env.WEBBOXES_BROKER_URL, token: process.env.WEBBOXES_BOX_TOKEN, id: process.env.WEBBOX_ID, fetch: globalThis.fetch }
  const calls: Array<{ url: string; body: unknown; authorization: string | null }> = []
  process.env.WEBBOXES_BROKER_URL = 'http://broker.test'
  process.env.WEBBOXES_BOX_TOKEN = 'wbx_box_00000000-0000-0000-0000-000000000001_test'
  process.env.WEBBOX_ID = 'box-1'
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers = new Headers(init?.headers)
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ url, body, authorization: headers.get('authorization') })
    const proof = (body as { proof?: string } | undefined)?.proof
    return Response.json({ allowed: proof === 'allow-proof' })
  }) as typeof fetch
  try {
    assert.equal((await app.root.router.request(path)).status, 403, 'no proof: refused without asking the platform')
    assert.equal((await app.root.router.request(path, { headers: { 'webboxes-person-proof': 'deny-proof' } })).status, 403)
    const allowed = await app.root.router.request(path, { headers: { 'webboxes-person-proof': 'allow-proof' } })
    assert.equal(allowed.status, 200)
    assert.equal(allowed.headers.get('content-type'), 'application/pdf')
    assert.equal(allowed.headers.get('cache-control'), 'private, no-store')
    const bytes = new Uint8Array(await allowed.arrayBuffer())
    assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-')
    assert.ok(calls.some((call) => call.url === 'http://broker.test/box-1/permission' && call.authorization === 'Bearer wbx_box_00000000-0000-0000-0000-000000000001_test' && JSON.stringify(call.body) === JSON.stringify({ proof: 'allow-proof', permission: 'box.admin' })))
  } finally {
    globalThis.fetch = previous.fetch
    if (previous.url === undefined) delete process.env.WEBBOXES_BROKER_URL
    else process.env.WEBBOXES_BROKER_URL = previous.url
    if (previous.token === undefined) delete process.env.WEBBOXES_BOX_TOKEN
    else process.env.WEBBOXES_BOX_TOKEN = previous.token
    if (previous.id === undefined) delete process.env.WEBBOX_ID
    else process.env.WEBBOX_ID = previous.id
  }
})
