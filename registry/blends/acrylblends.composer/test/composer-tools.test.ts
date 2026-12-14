import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { createApp } from '../src/app.ts'
import type {} from '../plugins/agent/index.ts'

const scratch = join(fileURLToPath(new URL('..', import.meta.url)), '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })
const projectRoot = fileURLToPath(new URL('..', import.meta.url))

async function withApp(run: (app: Awaited<ReturnType<typeof createApp>>) => Promise<void>) {
  const home = await mkdtemp(join(scratch, 'tools-test-'))
  const app = await createApp(withPort(pinnedInstance(home, { root: projectRoot }), 0), { listen: false })
  try {
    await run(app)
  } finally {
    await app.stop()
    await rm(home, { recursive: true, force: true })
  }
}

interface KeyAnswer {
  shape: string
  scale: string
  triads: { degree: string; chord: string; numbers: number[] }[]
  modes: { degree: string; mode: string; root: number }[]
}
interface ChordAnswer {
  numbers: number[]
  relative: number[]
  name: string
}
interface ScalesAnswer {
  scales: { root: number; scale: string }[]
}
interface PackAnswer {
  configured: boolean
  count: number
}

test('the agent has the composer tools', () =>
  withApp(async (app) => {
    const names = app.root.tools.list().map((tool) => tool.name)
    for (const name of ['composer_key', 'composer_scales_for', 'composer_chord', 'pack_status', 'pack_find']) {
      assert.ok(names.includes(name), `${name} is registered`)
    }
  }))

test('composer_key answers a key in numbers', () =>
  withApp(async (app) => {
    const key = (await app.root.tools.call('composer_key', { root: 1 })) as KeyAnswer
    assert.equal(key.shape, '1 3 5 6 8 10 12 13')
    assert.equal(key.scale, 'Ionian')
    assert.deepEqual(key.triads[0], { degree: 'I', chord: 'C', numbers: [1, 5, 8] })
    assert.equal(key.modes.length, 7)
    assert.equal(key.modes[1]?.mode, 'Dorian')
  }))

test('composer_chord reads a symbol into numbers', () =>
  withApp(async (app) => {
    const chord = (await app.root.tools.call('composer_chord', { symbol: 'Bb7' })) as ChordAnswer
    assert.equal(chord.name, 'A#7')
    assert.deepEqual(chord.numbers, [11, 3, 6, 9])
    assert.deepEqual(chord.relative, [1, 5, 8, 11])

    const bad = (await app.root.tools.call('composer_chord', { symbol: '???' })) as { error: string }
    assert.match(bad.error, /not a chord/)
  }))

test('composer_scales_for finds the scales of a chord', () =>
  withApp(async (app) => {
    const found = (await app.root.tools.call('composer_scales_for', { numbers: [11, 3, 6, 9] })) as ScalesAnswer
    const labels = found.scales.map((s) => `${s.root} ${s.scale}`)
    assert.ok(labels.includes('11 Mixolydian'), 'A# mixolydian over A#7')
    assert.ok(labels.length > 3)
  }))

test('pack_status says whether the pack is indexed', () =>
  withApp(async (app) => {
    const status = (await app.root.tools.call('pack_status', {})) as PackAnswer
    assert.equal(typeof status.configured, 'boolean')
    assert.equal(typeof status.count, 'number')
  }))
