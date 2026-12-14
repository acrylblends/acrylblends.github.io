import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { createApp } from '../src/app.ts'
import { categoryOf, keyOf, readMidi, splitName } from '../plugins/pack/scan.ts'

const scratch = join(fileURLToPath(new URL('..', import.meta.url)), '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })
const projectRoot = fileURLToPath(new URL('..', import.meta.url))

async function withApp(run: (app: Awaited<ReturnType<typeof createApp>>) => Promise<void>) {
  const home = await mkdtemp(join(scratch, 'pack-test-'))
  const app = await createApp(withPort(pinnedInstance(home, { root: projectRoot }), 0), { listen: false })
  try {
    await run(app)
  } finally {
    await app.stop()
    await rm(home, { recursive: true, force: true })
  }
}

/** A one-track MIDI file with the given notes struck together: enough for the reader, no library needed. */
function midi(notes: number[], division = 96): Buffer {
  const track: number[] = []
  const event = (delta: number, ...bytes: number[]) => track.push(delta, ...bytes)
  notes.forEach((note) => event(0, 0x90, note, 100))
  notes.forEach((note, i) => event(i === 0 ? division : 0, 0x80, note, 0))
  event(0, 0xff, 0x2f, 0x00)
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (division >> 8) & 0xff, division & 0xff]
  const length = track.length
  const chunk = [0x4d, 0x54, 0x72, 0x6b, (length >> 24) & 0xff, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff]
  return Buffer.from([...header, ...chunk, ...track])
}

/** The same shape the pack ships: key folder / category / key-or-mode folder / file. */
function fixture(root: string): void {
  const put = (path: string, notes: number[]) => {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), midi(notes))
  }
  put('Unison MIDI Chord Pack - 2021 Update/Unison MIDI Chord Pack/01 - C Major - A Minor/1 Triads/01 - C Major/I - C Maj.mid', [60, 64, 67])
  put('Unison MIDI Chord Pack - 2021 Update/Unison MIDI Chord Pack/01 - C Major - A Minor/1 Triads/01 - C Major/V - G7.mid', [67, 71, 74, 77])
  put('Unison MIDI Chord Pack - 2021 Update/Unison MIDI Chord Pack/01 - C Major - A Minor/1 Triads/02 - A Minor/i - A Min.mid', [69, 72, 76])
  put('Unison MIDI Chord Pack - 2021 Update/Unison MIDI Chord Pack/01 - C Major - A Minor/4 Progressions/Major Progressions/Major Prog 1 (I-V-vi-IV).mid', [60, 64, 67, 67, 71, 74, 69, 72, 76, 65, 69, 72])
  put('Unison MIDI Chord Pack - 2021 Update/Unison MIDI Chord Pack/02 - Db Major - Bb Minor/1 Triads/01 - Db Major/I - Db Maj.mid', [61, 65, 68])
}

// --- reading the folder structure -----------------------------------------------------------------------------

test('a key folder names its key, in numbers', () => {
  assert.deepEqual(keyOf(['01 - C Major - A Minor']), { key: 1, mode: 'major' })
  assert.deepEqual(keyOf(['02 - A Minor']), { key: 10, mode: 'minor' })
  assert.deepEqual(keyOf(['04 - Eb Major - C Minor']), { key: 4, mode: 'major' })
  assert.deepEqual(keyOf(['02 - Db Major - Bb Minor']), { key: 2, mode: 'major' })
  assert.equal(keyOf(['no key here']), null)
})

test('the category comes from the folder, never from the file name', () => {
  assert.equal(categoryOf(['x', '1 Triads', 'y']), 'triads')
  assert.equal(categoryOf(['x', '2 Extended Chords']), 'extended')
  assert.equal(categoryOf(['x', '3 Borrowed & Modal Chords']), 'borrowed')
  assert.equal(categoryOf(['x', '4 Progressions']), 'progressions')
  assert.equal(categoryOf(['x', '5 Something New']), 'other')
})

test('a file name gives a Roman numeral and a chord, or neither', () => {
  assert.deepEqual(splitName('V - Bb7.mid'), { degree: 'V', symbol: 'Bb7' })
  assert.deepEqual(splitName('ii - Fm7Add11.mid'), { degree: 'ii', symbol: 'Fm7Add11' })
  assert.deepEqual(splitName('All Triads (C Major).mid'), { degree: null, symbol: 'All Triads (C Major)' })
})

test('the pitches come from the file, not the name', () => {
  const read = readMidi(midi([67, 71, 74, 77]))
  assert.deepEqual(read.pcs.sort((a, b) => a - b), [3, 6, 8, 12])
  assert.equal(read.bass, 8, 'G is the lowest note')
  assert.equal(read.notes, 4)
})

// --- the index and its API ------------------------------------------------------------------------------------

test('the pack is scanned into numbers, and searched by shape', async () => {
  const root = await mkdtemp(join(scratch, 'pack-fixture-'))
  try {
    fixture(root)
    await withApp(async (app) => {
      const chosen = await app.root.router.request('/pack/root', {
        method: 'POST',
        headers: new Headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ root }),
      })
      assert.equal(chosen.status, 200)

      const scan = (await (await app.root.router.request('/pack/scan', { method: 'POST' })).json()) as {
        count: number
        categories: { category: string; files: number }[]
      }
      assert.equal(scan.count, 5, 'five files in the fixture')
      assert.ok(scan.categories.some((c) => c.category === 'triads'))

      const g7 = (await (
        await app.root.router.request(`/pack/search?numbers=3,6,8,12`)
      ).json()) as { total: number; entries: { name: string; key: number; degree: string; relative: number[]; numbers: number[] }[] }
      assert.equal(g7.total, 1)
      assert.equal(g7.entries[0]?.name, 'G7')
      assert.equal(g7.entries[0]?.key, 1)
      assert.equal(g7.entries[0]?.degree, 'V')
      assert.deepEqual(g7.entries[0]?.relative, [1, 5, 8, 11], 'a dominant seventh, root-relative')

      const moved = (await (
        await app.root.router.request(`/pack/search?numbers=3,6,8,12&transposeTo=4`)
      ).json()) as { entries: { key: number; numbers: number[] }[] }
      assert.deepEqual(moved.entries[0]?.numbers, [6, 9, 11, 3], 'the same shape up three semitones, in key 4')

      // The same chord in the other key folder is a different entry but the same shape relative to its key.
      const sameShape = (await (
        await app.root.router.request(`/pack/search?has=1,5`)
      ).json()) as { total: number }
      assert.ok(sameShape.total >= 1)
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an id is a path inside the pack, and cannot leave it', async () => {
  const root = await mkdtemp(join(scratch, 'pack-guard-'))
  try {
    fixture(root)
    await withApp(async (app) => {
      await app.root.router.request('/pack/root', {
        method: 'POST',
        headers: new Headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ root }),
      })
      const traversal = await app.root.router.request(`/pack/file?id=../../../../etc/passwd.mid`)
      assert.equal(traversal.status, 404)
      const missing = await app.root.router.request(`/pack/file?id=nope.mid`)
      assert.equal(missing.status, 404)
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('the pack reports that it has no folder yet', () =>
  withApp(async (app) => {
    const status = (await (await app.root.router.request('/pack/status')).json()) as { configured: boolean; count: number }
    assert.equal(status.configured, false)
    assert.equal(status.count, 0)
    const search = await app.root.router.request('/pack/search?numbers=1,5,8')
    assert.equal(search.status, 409)
  }))
