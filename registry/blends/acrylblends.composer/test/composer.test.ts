import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { createApp } from '../src/app.ts'

const scratch = join(fileURLToPath(new URL('..', import.meta.url)), '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })
const projectRoot = fileURLToPath(new URL('..', import.meta.url))

async function withApp(run: (app: Awaited<ReturnType<typeof createApp>>) => Promise<void>) {
  const home = await mkdtemp(join(scratch, 'composer-test-'))
  const app = await createApp(withPort(pinnedInstance(home, { root: projectRoot }), 0), { listen: false })
  try {
    await run(app)
  } finally {
    await app.stop()
    await rm(home, { recursive: true, force: true })
  }
}

test('the composer page is served, with its own script and stylesheet', () =>
  withApp(async (app) => {
    const page = await app.root.router.request('/composer')
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-type') ?? '', /text\/html/)
    const html = await page.text()
    assert.match(html, /Circle of fifths/)
    assert.match(html, /\/composer\/app\.js/)
    assert.match(html, /appearance\.js/, 'the page follows the app’s Dark/Light choice')
    assert.match(html, /window\.__BASE__ = ""/, 'the standalone mount has no prefix')

    const script = await app.root.router.request('/composer/app.js')
    assert.equal(script.status, 200)
    assert.match(script.headers.get('content-type') ?? '', /javascript/)
    assert.match(await script.text(), /circle of fifths|playChord/)

    const style = await app.root.router.request('/composer/app.css')
    assert.equal(style.status, 200)
    assert.match(await style.text(), /var\(--bg\)/)
  }))

test('the composer is the first screen', () =>
  withApp(async (app) => {
    const home = await app.root.router.request('/', { headers: { accept: 'text/html' } })
    assert.equal(home.status, 200)
    const html = await home.text()
    assert.match(html, /id="wheel"/, 'the app opens on the instrument, not a starter page')
    assert.match(html, /window\.__BASE__ = ""/, 'on its own server the mount prefix is empty')
    assert.doesNotMatch(html, /This app runs an agent unless it is switched off/, 'the template starter text is gone')
  }))

test('the page asks the harmony and pack APIs, in numbers', () =>
  withApp(async (app) => {
    const script = await (await app.root.router.request('/composer/app.js')).text()
    assert.match(script, /\/harmony\/key\?root=/)
    assert.match(script, /\/harmony\/scales-for\?numbers=/)
    assert.match(script, /\/pack\/search\?/)
    assert.match(script, /\/pack\/notes\?id=/)
  }))

test('the roll ships with the page, as its own module', () =>
  withApp(async (app) => {
    const html = await (await app.root.router.request('/composer')).text()
    assert.match(html, /id="roll"/, 'the canvas is on the page')
    assert.match(html, /id="keys12"/, 'the twelve number keys are on the page')

    const roll = await app.root.router.request('/composer/roll.js')
    assert.equal(roll.status, 200)
    assert.match(roll.headers.get('content-type') ?? '', /javascript/)
    assert.match(await roll.text(), /export function barsFor/)

    for (const module of ['roll.js', 'moods.js', 'arrange.js', 'patterns.js']) {
      const served = await app.root.router.request(`/composer/${module}`)
      assert.equal(served.status, 200, `${module} is served`)
    }

    const arrange = await app.root.router.request('/composer/arrange.js')
    assert.equal(arrange.status, 200)
    assert.match(await arrange.text(), /export function borrowed/)

    const moods = await app.root.router.request('/composer/moods.js')
    assert.equal(moods.status, 200)
    assert.match(await moods.text(), /export const MOODS/)

    const script = await (await app.root.router.request('/composer/app.js')).text()
    assert.match(script, /from '\.\/roll\.js'/, 'the page imports the roll')
  }))

/** A one-track MIDI file with the given notes struck together. */
function midi(notes: number[], division = 96): Uint8Array<ArrayBuffer> {
  const track: number[] = []
  const event = (delta: number, ...bytes: number[]) => track.push(delta, ...bytes)
  notes.forEach((note) => event(0, 0x90, note, 100))
  notes.forEach((note, i) => event(i === 0 ? division : 0, 0x80, note, 0))
  event(0, 0xff, 0x2f, 0x00)
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (division >> 8) & 0xff, division & 0xff]
  const length = track.length
  const chunk = [0x4d, 0x54, 0x72, 0x6b, (length >> 24) & 0xff, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff]
  return new Uint8Array([...header, ...chunk, ...track])
}

test('any MIDI file can be read in numbers', () =>
  withApp(async (app) => {
    const response = await app.root.router.request('/composer/midi', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: new Blob([midi([60, 64, 67, 71])]),
    })
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      notes: { midi: number; time: number; duration: number }[]
      numbers: number[]
      duration: number
      tracks: number
    }
    assert.equal(body.notes.length, 4)
    assert.deepEqual(body.numbers, [1, 5, 8, 12], 'C E G B as numbers')
    assert.equal(body.tracks, 1)
    assert.ok(body.duration > 0)
  }))

test('a file that is not MIDI is refused, not crashed on', () =>
  withApp(async (app) => {
    const response = await app.root.router.request('/composer/midi', {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: new Blob([new Uint8Array([1, 2, 3, 4])]),
    })
    assert.equal(response.status, 400)
    const body = (await response.json()) as { error: string }
    assert.match(body.error, /not a MIDI file/)

    const empty = await app.root.router.request('/composer/midi', { method: 'POST', body: new Uint8Array() })
    assert.equal(empty.status, 400)
  }))


test('the documentation portal is served by the app', () =>
  withApp(async (app) => {
    const page = await app.root.router.request('/docs')
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.match(html, /Search the docs/)
    assert.match(html, /Getting started/)
    const image = await app.root.router.request('/docs/screenshot.png')
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/png')
  }))
