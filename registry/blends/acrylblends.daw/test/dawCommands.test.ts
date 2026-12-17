/** The studio's slash commands: registered on the commands service, and what they answer with the engine up. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as commandsPlugin from '../plugins/daw-commands/index.ts'

interface Registered {
  name: string
  description: string
  input?: { hint?: string }
  handler: (invocation: { rawInput: string; signal?: AbortSignal }) => Promise<{ kind: string; text: string }>
}

function setup(door?: { run: (verb: string, input: unknown, signal: AbortSignal) => Promise<{ text?: string }> }) {
  const registered: Registered[] = []
  const services: Record<string, unknown> = {
    commands: { register: (command: Registered) => registered.push(command) },
  }
  if (door) services.door = door
  const ctx = { get: (name: string) => services[name] } as never
  commandsPlugin.apply(ctx)
  return registered
}

const originalFetch = globalThis.fetch
function mockEngine(projects: { id: number; name: string; updated_at: string }[]) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.endsWith('/api/system/resources')) return new Response('{}', { status: 200 })
    if (url.endsWith('/api/projects')) return new Response(JSON.stringify({ data: projects }), { status: 200, headers: { 'content-type': 'application/json' } })
    return new Response('{}', { status: 404 })
  }) as typeof fetch
}

test('three commands are registered with descriptions and the open hint', () => {
  const commands = setup()
  assert.deepEqual(commands.map((c) => c.name), ['daw-open', 'daw-play', 'daw-stop'])
  assert.ok(commands.every((c) => c.description.length > 10))
  assert.equal(commands[0]!.input?.hint, '<project id or name>')
})

test('daw-open lists, opens by id or name through the door, and says when nothing matches', async () => {
  mockEngine([
    { id: 5, name: 'Cinematic template', updated_at: '2026-12-17T00:00:00Z' },
    { id: 1, name: 'Night train', updated_at: '2026-12-16T00:00:00Z' },
  ])
  try {
    const navigations: unknown[] = []
    const door = { run: async (verb: string, input: unknown) => { if (verb === 'act') navigations.push(input); return { text: 'ok' } } }
    const commands = setup(door)
    const open = commands[0]!
    const listed = await open.handler({ rawInput: '' })
    assert.equal(listed.kind, 'success')
    assert.match(listed.text, /#5 Cinematic template/)
    const byName = await open.handler({ rawInput: 'night' })
    assert.deepEqual(byName, { kind: 'success', text: 'Opened Night train (#1) in the editor.' })
    assert.deepEqual(navigations, [{ op: 'navigate', path: '/editor/1' }])
    const missing = await open.handler({ rawInput: 'nope' })
    assert.equal(missing.kind, 'error')
    assert.match(missing.text, /No project named or numbered "nope"/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('daw-play and daw-stop press the transport through the door', async () => {
  const clicks: unknown[] = []
  const door = {
    run: async (verb: string, input: unknown) => {
      if (verb === 'look') return { text: '0.1.1 Button "Play"\n0.1.2 Button "Pause"' }
      clicks.push(input)
      return { text: 'ok' }
    },
  }
  const commands = setup(door)
  const play = await commands[1]!.handler({ rawInput: '' })
  assert.equal(play.kind, 'success')
  assert.match(play.text, /Pressed/)
  const stop = await commands[2]!.handler({ rawInput: '' })
  assert.equal(stop.kind, 'success')
  assert.equal(clicks.length, 2)
})

test('without a door the transport commands explain where the transport lives', async () => {
  const commands = setup()
  const play = await commands[1]!.handler({ rawInput: '' })
  assert.equal(play.kind, 'error')
  assert.match(play.text, /No studio page is open/)
})
