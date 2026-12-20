import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addDays,
  choosePractitioner,
  computeSlots,
  formatTime,
  holdsSlot,
  isPractitionerFree,
  viennaNow,
  type DomainBooking,
  type DomainRules,
} from '../plugins/booking/domain.ts'

const H = (hours: number, minutes = 0): number => hours * 60 + minutes

/** A clean rules fixture: Mon-Thu 08:00-12:00 and 13:00-17:00, Fri 08:00-12:00. */
function rules(overrides: Partial<DomainRules> = {}): DomainRules {
  return {
    openingHours: [
      ...[1, 2, 3, 4].flatMap((weekday) => [
        { weekday, startMin: H(8), endMin: H(12) },
        { weekday, startMin: H(13), endMin: H(17) },
      ]),
      { weekday: 5, startMin: H(8), endMin: H(12) },
    ],
    closures: [],
    practitioners: [
      { id: 'a', sort: 1, treatmentIds: ['check'] },
      { id: 'b', sort: 2, treatmentIds: ['check'] },
      { id: 'c', sort: 3, treatmentIds: ['hyg'] },
    ],
    schedules: [
      ...[1, 2, 3, 4].map((weekday) => ({ practitionerId: 'a', weekday, startMin: H(8), endMin: H(17) })),
      { practitionerId: 'a', weekday: 5, startMin: H(8), endMin: H(12) },
      ...[1, 2, 3, 4, 5].map((weekday) => ({ practitionerId: 'b', weekday, startMin: H(8), endMin: H(17) })),
      ...[1, 2, 3, 4, 5].map((weekday) => ({ practitionerId: 'c', weekday, startMin: H(8), endMin: H(12) })),
    ],
    breaks: [],
    blocks: [],
    bookings: [],
    leadTimeMinutes: 120,
    maxDaysAhead: 90,
    slotStepMinutes: 15,
    ...overrides,
  }
}

const MONDAY = '2027-01-11'
const TUESDAY = '2027-01-12'
const SATURDAY = '2027-01-16'
const NOW_BEFORE_MONDAY = { date: '2027-01-10', minutes: H(10) }
const NOW_ISO = '2027-01-10T09:00:00.000Z'

function slotStarts(result: ReturnType<typeof computeSlots>): number[] {
  assert.equal(result.kind, 'ok')
  return result.kind === 'ok' ? result.slots.map((slot) => slot.startMin) : []
}

test('a 30-minute slot fits once inside each opening window and starts on the 15-minute grid', () => {
  const result = computeSlots(rules(), {
    date: MONDAY,
    durationMin: 30,
    treatmentId: 'check',
    practitionerId: 'a',
    now: NOW_BEFORE_MONDAY,
    nowIso: NOW_ISO,
  })
  const starts = slotStarts(result)
  assert.equal(starts[0], H(8))
  assert.equal(starts.at(-1), H(16, 30))
  assert.equal(starts.length, 30)
  assert.ok(starts.includes(H(11, 30)))
  assert.ok(!starts.includes(H(11, 45)), 'a slot crossing 12:00 is not offered')
  assert.ok(!starts.includes(H(12, 30)), 'lunch is not offered')
  assert.ok(starts.includes(H(13)), 'the afternoon window starts at 13:00')
  assert.ok(!starts.includes(H(16, 45)), 'a slot crossing 17:00 is not offered')
})

test('each treatment duration is respected at the edges of the window', () => {
  const starts = slotStarts(
    computeSlots(rules(), {
      date: MONDAY,
      durationMin: 45,
      treatmentId: 'check',
      practitionerId: 'a',
      now: NOW_BEFORE_MONDAY,
      nowIso: NOW_ISO,
    }),
  )
  assert.ok(starts.includes(H(8)))
  assert.ok(starts.includes(H(11, 15)))
  assert.ok(!starts.includes(H(11, 30)), '11:30 + 45 minutes crosses 12:00')
  assert.ok(starts.includes(H(13)))
  assert.ok(starts.includes(H(16, 15)))
  assert.ok(!starts.includes(H(16, 30)), '16:30 + 45 minutes crosses 17:00')
})

test('a break removes every slot that overlaps it, and a practice-wide break affects everyone', () => {
  const withBreak = rules({ breaks: [{ practitionerId: 'a', weekday: 1, startMin: H(10), endMin: H(10, 30) }] })
  const starts = slotStarts(
    computeSlots(withBreak, {
      date: MONDAY,
      durationMin: 30,
      treatmentId: 'check',
      practitionerId: 'a',
      now: NOW_BEFORE_MONDAY,
      nowIso: NOW_ISO,
    }),
  )
  assert.ok(starts.includes(H(9, 30)), '09:30-10:00 ends when the break starts')
  assert.ok(!starts.includes(H(9, 45)), '09:45-10:15 overlaps the break')
  assert.ok(!starts.includes(H(10)))
  assert.ok(!starts.includes(H(10, 15)))
  assert.ok(starts.includes(H(10, 30)), '10:30-11:00 starts when the break ends')

  const wide = slotStarts(
    computeSlots(withBreak, {
      date: MONDAY,
      durationMin: 45,
      treatmentId: 'check',
      practitionerId: 'a',
      now: NOW_BEFORE_MONDAY,
      nowIso: NOW_ISO,
    }),
  )
  assert.ok(wide.includes(H(9, 15)), '09:15-10:00 is free')
  assert.ok(!wide.includes(H(9, 30)), '09:30-10:15 overlaps')

  const practiceWide = rules({ breaks: [{ practitionerId: null, weekday: 1, startMin: H(10), endMin: H(10, 30) }] })
  for (const practitionerId of ['a', 'b']) {
    const list = slotStarts(
      computeSlots(practiceWide, { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId, now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    )
    assert.ok(!list.includes(H(10)))
  }
})

test('a block removes slots for one practitioner or the whole practice, and only on its date', () => {
  const blocked = rules({ blocks: [{ practitionerId: 'a', date: MONDAY, startMin: H(14), endMin: H(15) }] })
  const startsA = slotStarts(
    computeSlots(blocked, { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
  )
  assert.ok(!startsA.includes(H(13, 45)))
  assert.ok(!startsA.includes(H(14)))
  assert.ok(!startsA.includes(H(14, 45)))
  assert.ok(startsA.includes(H(13, 30)))
  assert.ok(startsA.includes(H(15)))
  const startsB = slotStarts(
    computeSlots(blocked, { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'b', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
  )
  assert.ok(startsB.includes(H(14)), 'another practitioner is not blocked')
  const nextDay = slotStarts(
    computeSlots(blocked, { date: TUESDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
  )
  assert.ok(nextDay.includes(H(14)), 'the block is for one date only')

  const wholePractice = rules({ blocks: [{ practitionerId: null, date: MONDAY, startMin: H(9), endMin: H(9, 30) }] })
  for (const practitionerId of ['a', 'b', 'c']) {
    const list = slotStarts(
      computeSlots(wholePractice, { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId, now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    )
    assert.ok(!list.includes(H(9)))
  }
})

test('closures close their date range, a weekend is closed, and past or far dates are refused', () => {
  const closed = rules({ closures: [{ dateFrom: '2027-01-12', dateTo: '2027-01-13' }] })
  assert.deepEqual(
    computeSlots(closed, { date: '2027-01-12', durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'closed', reason: 'closure' },
  )
  assert.deepEqual(
    computeSlots(closed, { date: '2027-01-13', durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'closed', reason: 'closure' },
  )
  assert.equal(
    computeSlots(closed, { date: '2027-01-14', durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }).kind,
    'ok',
  )
  assert.deepEqual(
    computeSlots(rules(), { date: SATURDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'closed', reason: 'closure' },
  )
  assert.deepEqual(
    computeSlots(rules(), { date: '2027-01-09', durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'closed', reason: 'past' },
  )
  assert.deepEqual(
    computeSlots(rules(), { date: '2027-05-01', durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'closed', reason: 'too-far' },
  )
  assert.deepEqual(
    computeSlots(rules(), { date: '2027-02-30', durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'closed', reason: 'invalid' },
  )
})

test('lead time hides slots too soon today and rounds to the slot grid', () => {
  const today = { date: MONDAY, minutes: H(9) }
  const todayIso = '2027-01-11T08:00:00.000Z'
  const starts = slotStarts(
    computeSlots(rules(), { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: today, nowIso: todayIso }),
  )
  assert.ok(!starts.includes(H(10, 45)), '10:45 is inside the 120-minute lead time')
  assert.ok(starts.includes(H(11)), '11:00 is exactly the lead time')
  const late = slotStarts(
    computeSlots(rules(), { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: { date: MONDAY, minutes: H(10, 45) }, nowIso: todayIso }),
  )
  assert.ok(!late.includes(H(11)), '11:00 would be less than 120 minutes ahead')
  assert.ok(late.includes(H(13)))
})

test('existing bookings block overlapping slots; only confirmed and live requests hold', () => {
  const bookings: DomainBooking[] = [
    { id: 'b1', practitionerId: 'a', date: MONDAY, startMin: H(9), durationMin: 30, status: 'confirmed', holdExpiresAt: null },
    { id: 'b2', practitionerId: 'a', date: MONDAY, startMin: H(14), durationMin: 30, status: 'requested', holdExpiresAt: '2027-01-12T10:00:00.000Z' },
    { id: 'b3', practitionerId: 'a', date: MONDAY, startMin: H(15), durationMin: 30, status: 'requested', holdExpiresAt: '2027-01-09T10:00:00.000Z' },
    { id: 'b4', practitionerId: 'a', date: MONDAY, startMin: H(16), durationMin: 30, status: 'cancelled', holdExpiresAt: null },
    { id: 'b5', practitionerId: 'a', date: MONDAY, startMin: H(8, 30), durationMin: 15, status: 'expired', holdExpiresAt: null },
  ]
  const starts = slotStarts(
    computeSlots(rules({ bookings }), { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
  )
  assert.ok(starts.includes(H(8)), '08:00-08:30 ends when the booking starts')
  assert.ok(!starts.includes(H(8, 45)), '08:45-09:15 overlaps the 09:00 booking')
  assert.ok(!starts.includes(H(9)))
  assert.ok(!starts.includes(H(9, 15)))
  assert.ok(starts.includes(H(9, 30)))
  assert.ok(!starts.includes(H(13, 45)), 'the live request at 14:00 holds its slot')
  assert.ok(!starts.includes(H(14)))
  assert.ok(starts.includes(H(14, 30)), '14:30 starts after it ends')
  assert.ok(starts.includes(H(15)), 'an expired request no longer holds')
  assert.ok(starts.includes(H(16)), 'a cancelled booking no longer holds')

  assert.equal(holdsSlot({ status: 'requested', holdExpiresAt: '2027-01-10T09:00:00.000Z' }, NOW_ISO), false)
  assert.equal(holdsSlot({ status: 'requested', holdExpiresAt: '2027-01-10T09:00:00.001Z' }, NOW_ISO), true)
  assert.equal(holdsSlot({ status: 'requested', holdExpiresAt: null }, NOW_ISO), true)
  assert.equal(holdsSlot({ status: 'confirmed', holdExpiresAt: null }, NOW_ISO), true)
  assert.equal(holdsSlot({ status: 'completed', holdExpiresAt: null }, NOW_ISO), false)

  const excluded = slotStarts(
    computeSlots(rules({ bookings: [bookings[0]!] }), {
      date: MONDAY,
      durationMin: 30,
      treatmentId: 'check',
      practitionerId: 'a',
      now: NOW_BEFORE_MONDAY,
      nowIso: NOW_ISO,
      excludeBookingId: 'b1',
    }),
  )
  assert.ok(excluded.includes(H(9)), 'rescheduling a booking does not block itself')
})

test('any practitioner offers the union of free slots in practice order; qualifications filter', () => {
  const bookings: DomainBooking[] = [
    { id: 'b1', practitionerId: 'a', date: MONDAY, startMin: H(8), durationMin: 30, status: 'confirmed', holdExpiresAt: null },
  ]
  const result = computeSlots(rules({ bookings }), {
    date: MONDAY,
    durationMin: 30,
    treatmentId: 'check',
    practitionerId: 'any',
    now: NOW_BEFORE_MONDAY,
    nowIso: NOW_ISO,
  })
  assert.equal(result.kind, 'ok')
  if (result.kind !== 'ok') return
  const eight = result.slots.find((slot) => slot.startMin === H(8))
  assert.deepEqual(eight?.practitionerIds, ['b'], 'a is booked at 08:00, b takes the slot')
  const nine = result.slots.find((slot) => slot.startMin === H(9))
  assert.deepEqual(nine?.practitionerIds, ['a', 'b'], 'c is not qualified for a general treatment')
  assert.equal(result.slots.length, 30, 'b fills every slot of the morning and afternoon')

  const hygiene = computeSlots(rules(), {
    date: MONDAY,
    durationMin: 30,
    treatmentId: 'hyg',
    practitionerId: 'any',
    now: NOW_BEFORE_MONDAY,
    nowIso: NOW_ISO,
  })
  assert.equal(hygiene.kind, 'ok')
  if (hygiene.kind === 'ok') {
    assert.ok(hygiene.slots.every((slot) => slot.practitionerIds.length === 1 && slot.practitionerIds[0] === 'c'))
    assert.ok(hygiene.slots.every((slot) => slot.startMin < H(12)))
  }
  assert.deepEqual(
    computeSlots(rules(), { date: MONDAY, durationMin: 30, treatmentId: 'hyg', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
    { kind: 'ok', slots: [] },
    'a is not qualified for hygiene',
  )
})

test('the first candidate start is rounded up to the grid when opening starts off-grid', () => {
  const offGrid = rules({
    openingHours: [{ weekday: 1, startMin: H(8, 7), endMin: H(9) }],
    schedules: [{ practitionerId: 'a', weekday: 1, startMin: H(8, 7), endMin: H(9) }],
  })
  const starts = slotStarts(
    computeSlots(offGrid, { date: MONDAY, durationMin: 30, treatmentId: 'check', practitionerId: 'a', now: NOW_BEFORE_MONDAY, nowIso: NOW_ISO }),
  )
  assert.deepEqual(starts, [H(8, 15), H(8, 30)])
})

test('Vienna wall-clock conversion across both DST changes', () => {
  // Spring forward: 2027-03-28 02:00 CET becomes 03:00 CEST (01:00 UTC).
  const beforeSpring = viennaNow(new Date('2027-03-28T00:59:00.000Z'))
  assert.equal(beforeSpring.date, '2027-03-28')
  assert.equal(beforeSpring.minutes, H(1, 59))
  const afterSpring = viennaNow(new Date('2027-03-28T01:00:00.000Z'))
  assert.equal(afterSpring.date, '2027-03-28')
  assert.equal(afterSpring.minutes, H(3, 0))
  // Sunday is closed; the Monday after the change still has 08:00 local slots.
  const springNow = new Date('2027-03-28T00:30:00.000Z')
  const monday = '2027-03-29'
  const springSlots = slotStarts(
    computeSlots(rules(), {
      date: monday,
      durationMin: 30,
      treatmentId: 'check',
      practitionerId: 'a',
      now: { date: viennaNow(springNow).date, minutes: viennaNow(springNow).minutes },
      nowIso: springNow.toISOString(),
    }),
  )
  assert.equal(springSlots[0], H(8))

  // Fall back: 2027-10-31 03:00 CEST becomes 02:00 CET (01:00 UTC).
  const beforeFall = viennaNow(new Date('2027-10-31T00:59:00.000Z'))
  assert.equal(beforeFall.minutes, H(2, 59))
  const afterFall = viennaNow(new Date('2027-10-31T01:00:00.000Z'))
  assert.equal(afterFall.minutes, H(2, 0))
  const fallNow = new Date('2027-10-31T00:59:00.000Z')
  const fallSlots = slotStarts(
    computeSlots(rules(), {
      date: '2027-11-01',
      durationMin: 30,
      treatmentId: 'check',
      practitionerId: 'a',
      now: { date: viennaNow(fallNow).date, minutes: viennaNow(fallNow).minutes },
      nowIso: fallNow.toISOString(),
    }),
  )
  assert.equal(fallSlots[0], H(8))
  assert.equal(formatTime(H(8)), '08:00')
  assert.equal(addDays('2027-03-27', 2), '2027-03-29')
})

test('choosePractitioner picks the preferred or the first free one and reports a taken slot', () => {
  const bookings: DomainBooking[] = [
    { id: 'b1', practitionerId: 'a', date: MONDAY, startMin: H(9), durationMin: 30, status: 'confirmed', holdExpiresAt: null },
  ]
  const base = { date: MONDAY, startMin: H(9), durationMin: 30, treatmentId: 'check', nowIso: NOW_ISO }
  assert.equal(choosePractitioner(rules({ bookings }), { ...base, practitionerId: 'any' }), 'b')
  assert.equal(choosePractitioner(rules({ bookings }), { ...base, practitionerId: 'b' }), 'b')
  assert.equal(choosePractitioner(rules({ bookings }), { ...base, practitionerId: 'a' }), undefined)
  assert.equal(choosePractitioner(rules({ bookings }), { ...base, practitionerId: 'a', excludeBookingId: 'b1' }), 'a')
  assert.equal(isPractitionerFree(rules({ bookings }), 'a', MONDAY, H(9, 30), 30, NOW_ISO), true)
  assert.equal(isPractitionerFree(rules({ bookings }), 'a', MONDAY, H(9), 30, NOW_ISO), false)
})
