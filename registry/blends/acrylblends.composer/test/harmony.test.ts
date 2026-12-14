import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { createApp } from '../src/app.ts'
import {
  SCALES,
  chordSymbol,
  chordFromIntervals,
  chordsOf,
  circleOfFifths,
  identifyChords,
  keysForChords,
  keysForNotes,
  interval,
  intervalClass,
  invert,
  nameOf,
  parentOf,
  parseChord,
  pattern,
  scaleNumbers,
  scaleView,
  scalesContaining,
  toNumber,
  transpose,
} from '../plugins/harmony/engine.ts'

const scratch = join(fileURLToPath(new URL('..', import.meta.url)), '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })
const projectRoot = fileURLToPath(new URL('..', import.meta.url))

async function withApp(run: (app: Awaited<ReturnType<typeof createApp>>) => Promise<void>) {
  const home = await mkdtemp(join(scratch, 'harmony-test-'))
  const app = await createApp(withPort(pinnedInstance(home, { root: projectRoot }), 0), { listen: false })
  try {
    await run(app)
  } finally {
    await app.stop()
    await rm(home, { recursive: true, force: true })
  }
}

// --- the number system ----------------------------------------------------------------------------------------

test('numbers are pitches, sharps only, and C is 1', () => {
  assert.equal(nameOf(1), 'C')
  assert.equal(nameOf(2), 'C#')
  assert.equal(nameOf(11), 'A#')
  assert.equal(nameOf(12), 'B')
  assert.equal(nameOf(13), 'C', 'the octave is the same pitch class')
  assert.equal(toNumber('Bb'), 11, 'a flat reads as its sharp equivalent')
  assert.equal(toNumber('Db'), 2)
  assert.equal(toNumber('H'), null)
})

test('an interval is a subtraction, and the class does not care which way you go', () => {
  assert.equal(interval(1, 12), 11)
  assert.equal(interval(12, 1), 1)
  assert.equal(intervalClass(1, 8), 5, 'C to G is a fifth')
  assert.equal(intervalClass(8, 1), 5)
  assert.equal(intervalClass(1, 7), 6, 'C to F# is a tritone')
  assert.equal(transpose(12, 1), 1)
  assert.equal(invert(1), 1)
  assert.equal(invert(2), 12)
  assert.equal(invert(3), 11)
})

// --- scales ---------------------------------------------------------------------------------------------------

test('the scale shapes are the ones in the notes', () => {
  const shape = (id: string) => scaleView(1, id).shape
  assert.equal(shape('major:0'), '1 3 5 6 8 10 12 13')
  assert.equal(shape('major:1'), '1 3 4 6 8 10 11 13')
  assert.equal(shape('major:2'), '1 2 4 6 8 9 11 13')
  assert.equal(shape('major:3'), '1 3 5 7 8 10 12 13')
  assert.equal(shape('major:4'), '1 3 5 6 8 10 11 13')
  assert.equal(shape('major:5'), '1 3 4 6 8 9 11 13')
  assert.equal(shape('major:6'), '1 2 4 6 7 9 11 13')
  assert.equal(shape('melodicMinor:6'), '1 2 4 5 7 9 11 13', 'altered')
  assert.equal(shape('symmetric:diminishedWH'), '1 3 4 6 7 9 10 12 13')
})

test('positions are absolute, so C# major starts at 2 and ends at 14', () => {
  const view = scaleView(2, 'major:0')
  assert.deepEqual(view.numbers, [2, 4, 6, 7, 9, 11, 13])
  assert.equal(view.positions, '2 4 6 7 9 11 13 14')
})

test('a mode belongs to a parent, in numbers', () => {
  assert.deepEqual([parentOf(1, 'major:1')?.root, parentOf(1, 'major:1')?.scale.name], [11, 'Ionian'])
  assert.equal(parentOf(1, 'major:2')?.root, 9, 'C phrygian belongs to G#/Ab major')
  assert.equal(parentOf(1, 'major:3')?.root, 8, 'C lydian belongs to G major')
  assert.equal(parentOf(1, 'major:4')?.root, 6, 'C mixolydian belongs to F major')
  assert.equal(parentOf(1, 'major:5')?.root, 4, 'C aeolian belongs to D#/Eb major')
  assert.equal(parentOf(1, 'major:6')?.root, 2, 'C locrian belongs to C#/Db major')
  assert.equal(parentOf(10, 'major:5')?.root, 1, 'A aeolian belongs to C major')
  assert.equal(parentOf(1, 'symmetric:wholeTone'), null)
})

test('the step pattern is T and S', () => {
  assert.deepEqual(pattern('major:0'), ['T', 'T', 'S', 'T', 'T', 'T', 'S'])
  assert.deepEqual(pattern('major:1'), ['T', 'S', 'T', 'T', 'T', 'S', 'T'])
  assert.deepEqual(pattern('major:6'), ['S', 'T', 'T', 'S', 'T', 'T', 'T'])
  assert.deepEqual(pattern('melodicMinor:6'), ['S', 'T', 'S', 'T', 'T', 'T', 'T'])
})

// --- chords ---------------------------------------------------------------------------------------------------

test('the chords of a key are the ones the notes list', () => {
  const sevenths = chordsOf(1, 'major:0').map((c) => c.symbol)
  assert.deepEqual(sevenths, ['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7b5'])
  const romans = chordsOf(1, 'major:0').map((c) => c.roman)
  assert.deepEqual(romans, ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viiø'])
  const triads = chordsOf(1, 'major:0', { sevenths: false }).map((c) => c.symbol)
  assert.deepEqual(triads, ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])
  const minorTriads = chordsOf(10, 'major:5', { sevenths: false }).map((c) => c.symbol)
  assert.deepEqual(minorTriads, ['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'])
})

test('a chord is a set of numbers from its root', () => {
  const b7 = parseChord('Bb7')
  assert.ok(b7)
  assert.equal(b7.root, 11)
  assert.deepEqual(b7.numbers, [11, 3, 6, 9])
  assert.deepEqual(b7.relative, [1, 5, 8, 11])

  const cmaj7 = parseChord('Cmaj7')
  assert.deepEqual(cmaj7?.numbers, [1, 5, 8, 12])
  assert.deepEqual(cmaj7?.relative, [1, 5, 8, 12])

  const g = parseChord('G;B')
  assert.deepEqual(g?.numbers, [8, 12, 3], 'the pack writes a voicing after a semicolon')

  const dim = parseChord('Bdim')
  assert.deepEqual(dim?.numbers, [12, 3, 6])

  const altered = parseChord('C7#11')
  assert.ok(altered)
  assert.ok(altered.intervals.includes(6), 'a sharp eleventh is the tritone')

  assert.equal(parseChord('not a chord'), null)
})

test('the quality names round-trip', () => {
  assert.equal(chordSymbol(1, [1, 5, 8]), 'C')
  assert.equal(chordSymbol(1, [1, 4, 8]), 'Cm')
  assert.equal(chordSymbol(1, [1, 5, 8, 12]), 'Cmaj7')
  assert.equal(chordSymbol(1, [1, 5, 8, 11]), 'C7')
  assert.equal(chordSymbol(12, [12, 3, 6]), 'Bdim')
  assert.deepEqual(chordFromIntervals(1, [0, 4, 7]).numbers, [1, 5, 8])
})

test('scales that contain a chord, the same root first', () => {
  const matches = scalesContaining([1, 5, 8, 12], { sameRoot: 1 })
  const names = matches.filter((m) => m.root === 1).map((m) => m.scale.name)
  assert.ok(names.includes('Ionian'), 'C major contains C E G B')
  assert.ok(names.includes('Lydian'), 'C lydian contains C E G B')
  const first = matches[0]
  assert.equal(first?.root, 1, 'the chord’s own root is offered first')
})

test('the circle of fifths is +7', () => {
  assert.deepEqual(circleOfFifths(1), [1, 8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6])
  assert.deepEqual(circleOfFifths(11), [11, 6, 1, 8, 3, 10, 5, 12, 7, 2, 9, 4])
})

test('every scale in the catalogue is well formed', () => {
  for (const scale of SCALES) {
    const ivs = [...scale.intervals].sort((a, b) => a - b)
    assert.deepEqual(ivs, scale.intervals, `${scale.id} is ascending`)
    assert.equal(new Set(scale.intervals).size, scale.intervals.length, `${scale.id} has no duplicates`)
    assert.equal(scale.intervals[0], 0, `${scale.id} starts at the tonic`)
    assert.equal(new Set(scaleNumbers(1, scale.id)).size, scale.intervals.length, `${scale.id} has distinct pitches`)
  }
})

// --- the API --------------------------------------------------------------------------------------------------

test('the harmony API answers a key in numbers', () =>
  withApp(async (app) => {
    const response = await app.root.router.request('/harmony/key?root=1')
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      shape: string
      circle: number[]
      sevenths: { name: string; numbers: number[] }[]
      modes: unknown[]
    }
    assert.equal(body.shape, '1 3 5 6 8 10 12 13')
    assert.equal(body.circle[0], 1)
    assert.equal(body.sevenths.length, 7)
    assert.equal(body.sevenths[0]?.name, 'Cmaj7')
    assert.deepEqual(body.sevenths[0]?.numbers, [1, 5, 8, 12])
    assert.equal(body.modes.length, 7)
  }))

test('the harmony API reads a chord symbol and finds its scales', () =>
  withApp(async (app) => {
    const chord = (await (await app.root.router.request('/harmony/chord?symbol=Bb7')).json()) as {
      numbers: number[]
      relative: number[]
    }
    assert.deepEqual(chord.numbers, [11, 3, 6, 9])

    const scales = (await (await app.root.router.request('/harmony/scales-for?numbers=11,3,6,9')).json()) as {
      scales: { root: number; name: string }[]
    }
    const names = scales.scales.map((s) => `${s.root} ${s.name}`)
    assert.ok(names.includes('11 Mixolydian'), 'A# mixolydian is the home of A#7')
    assert.ok(names.includes('4 Ionian'), 'D#/Eb major contains A# D F G#')
  }))

test('the harmony API refuses what it cannot read', () =>
  withApp(async (app) => {
    assert.equal((await app.root.router.request('/harmony/scales-for?numbers=99')).status, 400)
    assert.equal((await app.root.router.request('/harmony/scale?id=nope')).status, 400)
    assert.equal((await app.root.router.request('/harmony/chord?symbol=???')).status, 404)
  }))

// --- recognition ----------------------------------------------------------------------------------------------

test('a set of notes is named as the chords it could be', () => {
  const cmaj7 = identifyChords([1, 5, 8, 12])
  assert.equal(cmaj7[0]?.name, 'Cmaj7')

  assert.deepEqual(identifyChords([1, 5, 8]).map((chord) => chord.name), ['C'], 'C E G is C major, whatever the bass')
  assert.deepEqual(identifyChords([10, 1, 5]).map((chord) => chord.name), ['Am'], 'A C E is A minor')
  assert.deepEqual(identifyChords([1, 2]).map((chord) => chord.name), [], 'two notes are not a chord')
})

test('a set of notes points at its keys, with Roman numerals', () => {
  const keys = keysForNotes([1, 5, 8, 12])
  const first = keys[0]
  assert.ok(first)
  assert.equal(first.root, 1)
  assert.equal(first.mode, 'major')
  assert.equal(first.score, 1)
  assert.deepEqual(first.romans, ['I', 'iii', 'V', 'vii°'])
})

test('chords point at their key: I vi IV V is one major key', () => {
  const chords = ['C', 'Am', 'F', 'G'].map((symbol) => parseChord(symbol)).filter((chord) => chord !== null)
  const keys = keysForChords(chords)
  const first = keys[0]
  assert.ok(first)
  assert.equal(first.root, 1)
  assert.equal(first.mode, 'major')
  assert.deepEqual(first.romans, ['I', 'vi', 'IV', 'V'])
  assert.equal(first.score, 1)
})
