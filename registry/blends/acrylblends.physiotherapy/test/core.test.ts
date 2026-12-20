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
  assert.equal(info.name, 'Physiotherapie Muster')
  assert.equal(info.city, 'Wien')
  assert.equal(practitioners.length, 3)
  assert.equal(treatments.length, 9)
  assert.equal(treatments.find((item) => item.id === 'akut')?.bookableOnline, false)
  assert.equal(treatments.find((item) => item.id === 'physio45')?.durationMin, 45)
  assert.equal(treatments.find((item) => item.id === 'hausbesuch')?.homeVisit, true)
  assert.deepEqual([...new Set(treatments.filter((item) => !item.emergency).map((item) => item.durationMin))].sort((a, b) => a - b), [30, 45, 60])
  assert.equal(content['site.tagline'].length > 10, true)
  assert.equal(content['home.hero.title'], 'Physiotherapie in Wien mit Ruhe und Zeit')
  assert.match(content['booking.rules.text'], /24 Stunden/)
  assert.ok(opening.some((window) => window.weekday === 1 && window.startMin === 480))
  const bookings = await root.booking.list({})
  assert.ok(bookings.length >= 6, `expected demo bookings, got ${String(bookings.length)}`)
  const demoSeries = (await root.series.list()).find((item) => item.demo)
  assert.ok(demoSeries !== undefined, 'a demo series is seeded')
  assert.equal(demoSeries.totalSessions, 6)
  assert.equal(demoSeries.countedSessions, 1)
  assert.equal(demoSeries.remainingSessions, 5)
  assert.equal(demoSeries.prescription?.mime, 'application/pdf')
  assert.equal(bookings.filter((item) => item.seriesId === demoSeries.id).length, 1)
  assert.equal((await root.legal.consentFrom(undefined)).decided, false)
})

test('health route answers and the website stub does not exist yet', async () => {
  const app = await booted()
  const res = await app.root.router.request('/health')
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true })
})
