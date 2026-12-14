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

test('the first screen links to the composer', () =>
  withApp(async (app) => {
    const home = await app.root.router.request('/', { headers: { accept: 'text/html' } })
    const html = await home.text()
    assert.match(html, /data-widget="composer"/)
    assert.match(html, /href="composer"/, 'a relative link, so it works under the frame’s prefix too')
  }))

test('the page asks the harmony and pack APIs, in numbers', () =>
  withApp(async (app) => {
    const script = await (await app.root.router.request('/composer/app.js')).text()
    assert.match(script, /\/harmony\/key\?root=/)
    assert.match(script, /\/harmony\/scales-for\?numbers=/)
    assert.match(script, /\/pack\/search\?/)
    assert.match(script, /\/pack\/notes\?id=/)
  }))
