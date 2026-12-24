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
import { dawTools } from '../plugins/daw-tools/index.ts'
import type { Context } from '@deepseek-ai/cordis'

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

test('the frame’s agent gets the studio’s tools, as DSH definitions', () => {
  // The definitions are built without a service: `dawTools` is pure, so the test can read their names and parameters
  // without mounting DSH's tools registry (which only the frame host provides).
  const tools = dawTools({ get: () => undefined } as unknown as Context)
  const names = tools.map((tool) => tool.name)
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
    'daw_set_tempo',
    'daw_open_editor',
    'daw_sections',
    'daw_add_section',
    'daw_set_section',
    'daw_analyse',
    'daw_move_section',
    'daw_play',
    'daw_stop',
    'daw_duplicate_section',
    'daw_harmony',
    'daw_mix',
    'daw_section_mix',
    'daw_loop',
    'daw_transpose',
    'daw_chord',
    'daw_identify',
    'daw_scales_for',
    'daw_keys',
    'daw_mood',
    'daw_pack',
    'daw_progression',
  ])
    assert.ok(names.includes(name), `${name} is registered`)
  for (const tool of tools) {
    assert.equal(typeof tool.execute, 'function', `${tool.name} has an execute`)
    assert.ok(tool.description.length > 20, `${tool.name} says what it does`)
    assert.equal(tool.output?.schema?.type, 'string', `${tool.name} answers with a string`)
  }
  // `parameters` is the JSON Schema DSH derives from the definition's map: the required fields are named there.
  const sketchTool = tools.find((tool) => tool.name === 'daw_sketch')!
  assert.deepEqual((sketchTool.parameters as { required?: string[] }).required ?? [], [])
  const tempo = tools.find((tool) => tool.name === 'daw_set_tempo')!
  assert.deepEqual((tempo.parameters as { required?: string[] }).required, ['project', 'bpm'])
})
