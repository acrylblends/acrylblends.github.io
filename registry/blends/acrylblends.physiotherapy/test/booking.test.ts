import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BookingError, formatTime } from '../plugins/booking/index.ts'
import { booted } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

async function clean(app: App): Promise<void> {
  await app.root.db.run('DELETE FROM bookings')
  await app.root.db.run('DELETE FROM reminders')
  await app.root.db.run('DELETE FROM mail_outbox')
  await app.root.db.run('DELETE FROM booking_events')
}

/** The first open date at least a week ahead where the given treatment has free slots with the given practitioner. */
async function openDate(app: App, treatmentId = 'physio45', practitionerId = 'muster', startOffset = 7): Promise<{ date: string; startMin: number }> {
  const today = app.root.practice.today()
  for (let offset = startOffset; offset < startOffset + 30; offset += 1) {
    const date = app.root.practice.addDays(today, offset)
    const availability = await app.root.booking.availability({ treatmentId, practitionerId, date })
    if (availability.result.kind === 'ok' && availability.result.slots.length > 0) {
      return { date, startMin: availability.result.slots[0]!.startMin }
    }
  }
  throw new Error('no open date found')
}

function patientInput(date: string, startMin: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    treatmentId: 'physio45',
    practitionerId: 'muster',
    date,
    start: formatTime(startMin),
    patientName: 'Test Patientin',
    patientPhone: '+43 660 555 0000',
    patientEmail: 'test.patientin@example.com',
    isNewPatient: 'on',
    note: '',
    consent: 'on',
    locale: 'de',
    ...overrides,
  }
}

async function outbox(app: App): Promise<Array<{ kind: string; recipient: string; subject: string; text: string; ics: string | null; provider: string; status: string }>> {
  return app.root.db.all('SELECT kind, recipient, subject, text, ics, provider, status FROM mail_outbox ORDER BY id')
}

test('an online request holds the slot, emails the patient, and accepting confirms it', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const booking = await app.root.booking.create(patientInput(date, startMin))
  assert.equal(booking.status, 'requested')
  assert.equal(booking.source, 'online')
  assert.match(booking.reference, /^PT-[A-Z2-9]{6}$/)
  assert.ok(booking.holdExpiresAt !== null)
  const holdMs = new Date(booking.holdExpiresAt).getTime() - new Date(booking.createdAt).getTime()
  assert.equal(holdMs, 48 * 3_600_000, 'the default hold is 48 hours')

  const after = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  assert.equal(after.result.kind, 'ok')
  if (after.result.kind === 'ok') {
    assert.ok(!after.result.slots.some((slot) => slot.startMin === startMin), 'the held slot is no longer offered')
  }

  const mails = await outbox(app)
  assert.equal(mails.length, 1)
  assert.equal(mails[0]!.recipient, 'test.patientin@example.com')
  assert.equal(mails[0]!.kind, 'requested')
  assert.equal(mails[0]!.provider, 'outbox')
  assert.equal(mails[0]!.status, 'outbox')
  assert.match(mails[0]!.subject, /Terminanfrage/)
  assert.match(mails[0]!.text, new RegExp(booking.reference))
  assert.match(mails[0]!.text, new RegExp(`/termin/verwalten/${booking.manageToken}`))
  assert.ok(mails[0]!.ics !== null)
  assert.match(mails[0]!.ics!, /DTSTART;TZID=Europe\/Vienna:\d{8}T080000/)
  assert.match(mails[0]!.ics!, /STATUS:TENTATIVE/)

  const confirmed = await app.root.booking.accept(booking.id, 'staff:1')
  assert.equal(confirmed.status, 'confirmed')
  assert.equal(confirmed.holdExpiresAt, null)
  assert.equal(confirmed.calendarSequence, 1)
  const afterAccept = await outbox(app)
  assert.equal(afterAccept.length, 2)
  assert.equal(afterAccept[1]!.kind, 'confirmed')
  assert.match(afterAccept[1]!.subject, /Terminbestätigung/)
  assert.match(afterAccept[1]!.ics!, /STATUS:CONFIRMED/)
  assert.match(afterAccept[1]!.ics!, /SEQUENCE:1/)

  await assert.rejects(app.root.booking.accept(booking.id, 'staff:1'), (error: unknown) => error instanceof BookingError && error.code === 'invalid-state')
  const completed = await app.root.booking.complete(booking.id, 'staff:1')
  assert.equal(completed.status, 'completed')
  await assert.rejects(app.root.booking.cancel(booking.id, 'staff:1'), (error: unknown) => error instanceof BookingError && error.code === 'invalid-state')
})

test('autoAccept confirms an online booking immediately', async () => {
  const app = await booted()
  await clean(app)
  const settings = await app.root.practice.bookingSettings()
  await app.root.practice.saveBookingSettings({ autoAccept: true })
  try {
    const { date, startMin } = await openDate(app)
    const booking = await app.root.booking.create(patientInput(date, startMin))
    assert.equal(booking.status, 'confirmed')
    assert.equal(booking.holdExpiresAt, null)
    const mails = await outbox(app)
    assert.equal(mails.length, 1)
    assert.equal(mails[0]!.kind, 'confirmed')
  } finally {
    await app.root.practice.saveBookingSettings({ autoAccept: settings.autoAccept })
  }
})

test('cancelling frees the slot and emails the patient with the reason', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const booking = await app.root.booking.create(patientInput(date, startMin))
  const cancelled = await app.root.booking.cancel(booking.id, 'staff:1', { reason: 'Krankheit' })
  assert.equal(cancelled.status, 'cancelled')
  const mails = await outbox(app)
  assert.equal(mails.at(-1)!.kind, 'cancelled')
  assert.match(mails.at(-1)!.text, /Krankheit/)
  assert.match(mails.at(-1)!.ics!, /STATUS:CANCELLED/)
  const again = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  assert.equal(again.result.kind, 'ok')
  if (again.result.kind === 'ok') assert.ok(again.result.slots.some((slot) => slot.startMin === startMin))
})

test('staff booking is confirmed at once; moving checks the new slot and updates the treatment duration', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const booking = await app.root.booking.create(patientInput(date, startMin), { source: 'staff' })
  assert.equal(booking.status, 'confirmed')
  assert.equal(booking.source, 'staff')
  assert.equal((await outbox(app)).at(-1)!.kind, 'confirmed')

  const free = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  assert.equal(free.result.kind, 'ok')
  const target = free.result.kind === 'ok' ? free.result.slots.find((slot) => slot.startMin > startMin + 60) : undefined
  assert.ok(target !== undefined, 'a later slot is free')
  const moved = await app.root.booking.move(booking.id, { startMin: target!.startMin }, 'staff:1')
  assert.equal(moved.startMin, target!.startMin)
  assert.equal(moved.status, 'confirmed')
  assert.equal(moved.calendarSequence, 1)
  assert.equal((await outbox(app)).at(-1)!.kind, 'moved')

  const oldSlot = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  if (oldSlot.result.kind === 'ok') assert.ok(oldSlot.result.slots.some((slot) => slot.startMin === startMin), 'the old slot is free again')

  // Moving onto a slot another booking holds is refused.
  const other = await app.root.booking.create(patientInput(date, startMin, { patientEmail: 'other@example.com' }), { source: 'staff' })
  await assert.rejects(
    app.root.booking.move(booking.id, { startMin: other.startMin }, 'staff:1'),
    (error: unknown) => error instanceof BookingError && error.code === 'conflict',
  )

  // A treatment change updates the stored duration (erstbefund is 60 minutes).
  const assessment = await app.root.booking.availability({ treatmentId: 'erstbefund', practitionerId: 'muster', date })
  assert.equal(assessment.result.kind, 'ok')
  const later = assessment.result.kind === 'ok' ? assessment.result.slots.find((slot) => slot.startMin >= target!.startMin + 60) : undefined
  assert.ok(later !== undefined)
  const withAssessment = await app.root.booking.move(booking.id, { startMin: later!.startMin, treatmentId: 'erstbefund' }, 'staff:1')
  assert.equal(withAssessment.treatmentId, 'erstbefund')
  assert.equal(withAssessment.durationMin, 60)
})

test('a patient rescheduling a confirmed booking returns it to requested with a fresh hold', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const booking = await app.root.booking.create(patientInput(date, startMin))
  await app.root.booking.accept(booking.id, 'staff:1')
  const free = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date })
  const target = free.result.kind === 'ok' ? free.result.slots.find((slot) => slot.startMin > startMin + 60) : undefined
  assert.ok(target !== undefined)
  const now = new Date()
  const moved = await app.root.booking.move(booking.id, { startMin: target!.startMin }, `patient:${booking.manageToken}`, { byPatient: true, now })
  assert.equal(moved.status, 'requested')
  assert.ok(moved.holdExpiresAt !== null)
  assert.equal(new Date(moved.holdExpiresAt!).getTime() - now.getTime(), 48 * 3_600_000)
})

test('an unanswered request expires after its hold, frees the slot and emails the patient once', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const t0 = new Date()
  const booking = await app.root.booking.create(patientInput(date, startMin), { now: t0 })
  assert.ok(booking.holdExpiresAt !== null)
  const holdEnd = new Date(booking.holdExpiresAt)

  const afterHold = await app.root.booking.availability(
    { treatmentId: 'physio45', practitionerId: 'muster', date },
    new Date(holdEnd.getTime() + 60_000),
  )
  assert.equal(afterHold.result.kind, 'ok')
  if (afterHold.result.kind === 'ok') assert.ok(afterHold.result.slots.some((slot) => slot.startMin === startMin), 'the slot is free once the hold ran out')

  const beforeHold = await app.root.booking.availability({ treatmentId: 'physio45', practitionerId: 'muster', date }, new Date(holdEnd.getTime() - 60_000))
  if (beforeHold.result.kind === 'ok') assert.ok(!beforeHold.result.slots.some((slot) => slot.startMin === startMin))

  const tickAt = new Date(holdEnd.getTime() + 60_000)
  const first = await app.root.booking.releaseExpiredHolds(tickAt)
  assert.equal(first, 1)
  const expired = await app.root.booking.get(booking.id)
  assert.equal(expired?.status, 'expired')
  assert.equal(expired?.holdExpiresAt, null)
  const mails = await outbox(app)
  assert.equal(mails.filter((mail) => mail.kind === 'expired').length, 1)
  assert.match(mails.at(-1)!.subject, /abgelaufen/)
  const second = await app.root.booking.releaseExpiredHolds(tickAt)
  assert.equal(second, 0)
  assert.equal((await outbox(app)).filter((mail) => mail.kind === 'expired').length, 1)

  const rebook = await app.root.booking.create(patientInput(date, startMin, { patientEmail: 'next@example.com' }), { now: tickAt })
  assert.equal(rebook.status, 'requested')
})

test('the day-before reminder goes out once for confirmed bookings and never for requests', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const t0 = new Date(new Date(`${date}T09:00:00.000Z`).getTime() - 2 * 86_400_000)
  const confirmed = await app.root.booking.create(patientInput(date, startMin, { patientEmail: 'confirmed@example.com' }), {
    source: 'staff',
    now: t0,
  })
  const requested = await app.root.booking.create(patientInput(date, startMin + 30, { patientEmail: 'requested@example.com', practitionerId: 'leitner' }), {
    now: t0,
  })
  assert.equal(requested.status, 'requested')
  await app.root.db.run('DELETE FROM mail_outbox')

  const eveningBefore = new Date(`${date}T09:00:00.000Z`)
  const dayBefore = new Date(eveningBefore.getTime() - 86_400_000)
  const sent = await app.root.booking.sendReminders(dayBefore)
  assert.equal(sent, 1)
  const mails = await outbox(app)
  assert.equal(mails.length, 1)
  assert.equal(mails[0]!.recipient, 'confirmed@example.com')
  assert.equal(mails[0]!.kind, 'reminder')
  assert.match(mails[0]!.subject, /Erinnerung/)
  assert.match(mails[0]!.ics!, /STATUS:CONFIRMED/)
  assert.equal(mails[0]!.text.includes(confirmed.reference), true)

  assert.equal(await app.root.booking.sendReminders(dayBefore), 0)
  assert.equal((await outbox(app)).length, 1)
  const twoDaysBefore = new Date(dayBefore.getTime() - 86_400_000)
  assert.equal(await app.root.booking.sendReminders(twoDaysBefore), 0)
  assert.equal(await app.root.booking.get(requested.id).then((item) => item?.status), 'requested')
})

test('two simultaneous requests for the same slot: exactly one wins', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const attempts = await Promise.allSettled(
    [1, 2, 3, 4].map((index) =>
      app.root.booking.create(patientInput(date, startMin, { patientEmail: `racer${String(index)}@example.com` })),
    ),
  )
  const won = attempts.filter((attempt) => attempt.status === 'fulfilled')
  const lost = attempts.filter((attempt) => attempt.status === 'rejected')
  assert.equal(won.length, 1, 'exactly one request gets the slot')
  assert.equal(lost.length, 3)
  for (const attempt of lost) {
    assert.ok(attempt.status === 'rejected' && attempt.reason instanceof BookingError && attempt.reason.code === 'conflict')
  }
  const rows = await app.root.db.all<{ count: number }>(
    `SELECT COUNT(*) AS count FROM bookings WHERE date = ? AND start_min = ? AND status IN ('requested', 'confirmed')`,
    date,
    startMin,
  )
  assert.equal(rows[0]!.count, 1)
  assert.equal((await outbox(app)).length, 1, 'only the winning booking sends a mail')
})

test('two simultaneous "any" requests take the two practitioners, a third is refused', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app, 'physio45', 'any')
  const attempts = await Promise.allSettled([
    app.root.booking.create(patientInput(date, startMin, { practitionerId: 'any', patientEmail: 'one@example.com' })),
    app.root.booking.create(patientInput(date, startMin, { practitionerId: 'any', patientEmail: 'two@example.com' })),
    app.root.booking.create(patientInput(date, startMin, { practitionerId: 'any', patientEmail: 'three@example.com' })),
  ])
  const won = attempts.filter((attempt): attempt is PromiseFulfilledResult<Awaited<ReturnType<App['root']['booking']['create']>>> => attempt.status === 'fulfilled')
  assert.equal(won.length, 2)
  assert.deepEqual(won.map((item) => item.value.practitionerId).sort(), ['leitner', 'muster'])
  const refused = attempts.find((attempt) => attempt.status === 'rejected')
  assert.ok(refused !== undefined && refused.status === 'rejected' && refused.reason instanceof BookingError && refused.reason.code === 'conflict')
})

test('validation refuses bad input with a field, emergencies cannot be booked online', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const bad = async (overrides: Record<string, unknown>, field: string) => {
    await assert.rejects(
      app.root.booking.create(patientInput(date, startMin, overrides)),
      (error: unknown) => error instanceof BookingError && error.code === 'validation' && error.field === field,
    )
  }
  await bad({ patientName: '' }, 'name')
  await bad({ patientPhone: 'abc' }, 'phone')
  await bad({ patientEmail: 'not-an-email' }, 'email')
  await bad({ consent: '' }, 'consent')
  await bad({ note: 'x'.repeat(501) }, 'note')
  await bad({ treatmentId: 'akut' }, 'treatment')
  await bad({ treatmentId: 'nope' }, 'treatment')
  await bad({ practitionerId: 'albrecht' }, 'practitioner')
})

test('the manage token opens the booking and its calendar file; unknown tokens do not', async () => {
  const app = await booted()
  await clean(app)
  const { date, startMin } = await openDate(app)
  const booking = await app.root.booking.create(patientInput(date, startMin))
  assert.equal((await app.root.booking.byToken(booking.manageToken))?.id, booking.id)
  assert.equal(await app.root.booking.byToken('not-a-token'), undefined)
  const calendar = await app.root.booking.calendarForToken(booking.manageToken, new Date(), 'https://praxis.example')
  assert.ok(calendar !== undefined)
  assert.equal(calendar!.filename, `termin-${booking.reference}.ics`)
  assert.match(calendar!.content, /BEGIN:VCALENDAR/)
  assert.match(calendar!.content, /UID:/)
  assert.match(calendar!.content, /DTSTART;TZID=Europe\/Vienna:/)
  assert.match(calendar!.content, new RegExp(`${date.replaceAll('-', '')}T${formatTime(startMin).replace(':', '')}00`))
})

test('team accounts: scrypt hash, login, session and logout', async () => {
  const app = await booted()
  const auth = app.root.auth
  assert.equal(await auth.userCount(), 0)
  const user = await auth.createUser({ email: 'Team@Physio-Muster.example', password: 'richtig langes Passwort', name: 'Team', role: 'admin' })
  assert.equal(user.email, 'team@physio-muster.example')
  assert.equal(user.role, 'admin')
  await assert.rejects(auth.createUser({ email: 'team@physio-muster.example', password: 'another long one' }), /bereits registriert/)
  await assert.rejects(auth.createUser({ email: 'other@example.com', password: 'too shy' }), /mindestens 8 Zeichen/)
  assert.equal(await auth.verifyLogin('team@physio-muster.example', 'wrong password'), undefined)
  const login = await auth.verifyLogin('TEAM@physio-muster.example', 'richtig langes Passwort')
  assert.equal(login?.id, user.id)
  const now = new Date('2026-12-18T10:00:00.000Z')
  const token = await auth.startSession(user.id, now)
  assert.equal((await auth.userFor(token, now))?.email, 'team@physio-muster.example')
  assert.equal(await auth.userFor(token, new Date(now.getTime() + 31 * 86_400_000)), undefined, 'sessions expire')
  await auth.endSession(token)
  assert.equal(await auth.userFor(token, now), undefined)
})
