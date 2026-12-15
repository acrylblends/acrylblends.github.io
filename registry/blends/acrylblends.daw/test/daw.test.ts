/**
 * The studio row: the interface from the build, the engine behind `/api`, and the tools that let the agent read the
 * engine. The engine is not started here (NODE_ENV=test), so `/api` answers 502 and says so — which is exactly what a
 * person sees when backend/.venv is missing.
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { type App, createApp } from '../src/app.ts'
import { SPA_ROUTES } from '../plugins/daw/index.ts'

const scratch = join(fileURLToPath(new URL('..', import.meta.url)), '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })
const projectRoot = fileURLToPath(new URL('..', import.meta.url))

async function withApp(run: (app: App) => Promise<void>) {
  const home = await mkdtemp(join(scratch, 'daw-test-'))
  // No engine, whatever is running on this machine: one port that nothing answers on, for the length of the test.
  const saved = process.env.ACRYLDAW_API
  process.env.ACRYLDAW_API = 'http://127.0.0.1:1'
  process.env.ACRYLDAW_AUTOSTART = 'off'
  const app = await createApp(withPort(pinnedInstance(home, { root: projectRoot }), 0), { listen: false })
  try {
    await run(app)
  } finally {
    await app.stop()
    if (saved === undefined) delete process.env.ACRYLDAW_API
    else process.env.ACRYLDAW_API = saved
    delete process.env.ACRYLDAW_AUTOSTART
    await rm(home, { recursive: true, force: true })
  }
}

test('serves the built studio at / and at every route the Vue router declares', () =>
  withApp(async (app) => {
    for (const route of SPA_ROUTES) {
      const path = route.replace(':id', '1')
      const response = await app.root.router.request(path, { headers: { accept: 'text/html' } })
      assert.equal(response.status, 200, path)
      const page = await response.text()
      assert.match(page, /<div id="app"><\/div>/, path)
      // Relative assets (`base: './'`) need the base, or a nested route would resolve them under itself.
      assert.match(page, /<base href="\/">/, path)
    }
  }))

test('the SPA list is the router’s list: a route added to the interface cannot be forgotten here', async () => {
  const source = await (await import('node:fs/promises')).readFile(
    join(projectRoot, 'frontend', 'src', 'router.ts'),
    'utf8',
  )
  const declared = [...source.matchAll(/path:\s*'([^']+)'/gu)].map((match) => match[1]!)
  for (const path of declared) assert.ok(SPA_ROUTES.includes(path), `router.ts declares ${path}, plugins/daw does not serve it`)
  for (const path of SPA_ROUTES) assert.ok(declared.includes(path), `plugins/daw serves ${path}, router.ts does not declare it`)
})

test('serves a hashed asset from the build, and 404 for a path neither the page nor a plugin owns', () =>
  withApp(async (app) => {
    const html = await (await app.root.router.request('/', { headers: { accept: 'text/html' } })).text()
    const asset = /src="\.\/(assets\/[^"]+\.js)"/u.exec(html)?.[1]
    assert.ok(asset, 'the built page names its script')
    const script = await app.root.router.request(`/${asset}`)
    assert.equal(script.status, 200)
    assert.match(script.headers.get('content-type') ?? '', /javascript/)
    assert.match(script.headers.get('cache-control') ?? '', /immutable/)
    await script.body?.cancel()
    const missing = await app.root.router.request('/nope')
    assert.equal(missing.status, 404)
    await missing.body?.cancel()
  }))

test('forwards /api to the engine, and reports the engine offline with a way to start it', () =>
  withApp(async (app) => {
    const response = await app.root.router.request('/api/projects')
    assert.equal(response.status, 502)
    const body = (await response.json()) as { error: string; hint: string }
    assert.match(body.error, /engine is not running/u)
    assert.match(body.hint, /backend\/run\.sh/u)
  }))

test('the agent has the studio’s tools', () =>
  withApp(async (app) => {
    const names = app.root.tools.list().map((tool) => tool.name)
    for (const name of [
      'daw_status',
      'daw_projects',
      'daw_project',
      'daw_create_project',
      'daw_rename_project',
      'daw_tracks',
      'daw_jobs',
      'daw_generate',
      'daw_sketch',
    ])
      assert.ok(names.includes(name), `${name} is registered`)
    for (const tool of app.root.tools.list().filter((entry) => entry.name.startsWith('daw_'))) {
      assert.match(tool.description, /engine|library|project|queue|ACE-Step|studio/u)
      assert.equal(tool.parameters?.type, 'object', tool.name)
    }
  }))
