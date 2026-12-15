import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { createApp } from '../src/app.ts'
import type {} from '../plugins/agent/index.ts'
import type {} from '../plugins/composer/index.ts'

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


test('the agent sets a progression the open page is watching', () =>
  withApp(async (app) => {
    const result = (await app.root.tools.call('composer_set_progression', {
      root: 4,
      mode: 'major',
      romans: ['I', 'vi', 'IV', 'V'],
      play: true,
    })) as { sent: boolean; chords: { label: string; numbers: number[] }[] }
    assert.equal(result.sent, true)
    assert.equal(result.chords.length, 4)
    assert.match(result.chords[0]?.label ?? '', /^I /)

    const command = app.root.composer.last()
    assert.equal(command.type, 'progression')
    assert.equal(command.root, 4)
    assert.equal(command.chords?.length, 4)
    assert.equal(command.play, true)
  }))

test('the agent applies a mood and can list the moods', () =>
  withApp(async (app) => {
    const result = (await app.root.tools.call('composer_apply_mood', { mood: 'sad', root: 6 })) as {
      sent: boolean
      bpm: number
      chords: { label: string }[]
    }
    assert.equal(result.sent, true)
    assert.equal(result.bpm, 72)
    assert.equal(result.chords.length, 4)
    const command = app.root.composer.last()
    assert.equal(command.type, 'mood')
    assert.equal(command.mood, 'sad')
    assert.equal(command.root, 6)

    const unknown = (await app.root.tools.call('composer_apply_mood', { mood: 'nope' })) as { error: string; moods: string[] }
    assert.match(unknown.error, /unknown mood/)
    assert.ok(unknown.moods.includes('happy'))
  }))


test('a sketch composes a section and a motif for the page', () =>
  withApp(async (app) => {
    const result = (await app.root.tools.call('composer_sketch', { brief: 'dark 8-bar verse', root: 4, play: false })) as {
      sent: boolean
      section: { root: number; style: string; chords: { label: string }[] }
      melody: { midi: number; time: number }[]
    }
    assert.equal(result.sent, true)
    assert.equal(result.section.root, 4)
    assert.equal(result.section.style, 'drive', 'dark gets drive')
    assert.ok(result.section.chords.length >= 4)
    assert.equal(result.melody.length, 4)

    const command = app.root.composer.last()
    assert.equal(command.type, 'sketch')
    assert.equal(command.play, false)
    assert.equal(command.melody?.length, 4)
  }))
