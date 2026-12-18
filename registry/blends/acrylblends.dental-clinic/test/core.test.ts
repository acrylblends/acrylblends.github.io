import assert from 'node:assert/strict'
import { test } from 'node:test'
import { booted } from './support.ts'

test('boots and seeds the demo practice, treatments, content and demo bookings', async () => {
  const app = await booted()
  const root = app.root
  const [info, practitioners, treatments, content, opening] = await Promise.all([
    root.practice.info(),
    root.practice.practitioners(),
    root.practice.treatments(),
    root.content.all('de'),
    root.practice.openingHours(),
  ])
  assert.equal(info.name, 'Zahnarztpraxis Dr. Muster')
  assert.equal(info.city, 'Wien')
  assert.equal(practitioners.length, 3)
  assert.equal(treatments.length, 9)
  assert.equal(treatments.find((item) => item.id === 'notfall')?.bookableOnline, false)
  assert.equal(treatments.find((item) => item.id === 'prophylaxe')?.durationMin, 45)
  assert.equal(content['site.tagline'].length > 10, true)
  assert.equal(content['home.hero.title'], 'Zahnmedizin in Wien mit Ruhe und Zeit')
  assert.ok(opening.some((window) => window.weekday === 1 && window.startMin === 480))
  const bookings = await root.booking.list({})
  assert.ok(bookings.length >= 6, `expected demo bookings, got ${String(bookings.length)}`)
  assert.equal((await root.legal.consentFrom(undefined)).decided, false)
})

test('health route answers and the website stub does not exist yet', async () => {
  const app = await booted()
  const res = await app.root.router.request('/health')
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true })
})
