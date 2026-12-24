/** The moods, the progression identify and the MIDI numbers. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MOODS, moodBpmPct, moodChords, surpriseChoice } from '../frontend/src/utils/harmonyMoods.ts'
import { identifyNumbers, identifyProgression, parseProgression, scalesForNumbers } from '../frontend/src/utils/harmonyIdentify.ts'
import { midiNumbersFromNotes } from '../frontend/src/utils/midiNumbers.ts'

test('the five moods are modes, tempos and degrees; a mood in C gives its chords', () => {
  assert.deepEqual(MOODS.map((m) => m.label), ['Happy', 'Sad', 'Dark', 'Epic', 'Dreamy'])
  assert.deepEqual(moodChords(1, MOODS[0]!).map((c) => c.name), ['C', 'G', 'Am', 'F'])
  assert.deepEqual(moodChords(1, MOODS[0]!).map((c) => c.roman), ['I', 'V', 'vi', 'IV'])
  // Sad in A (A Aeolian): Am, F, Dm, Em
  assert.deepEqual(moodChords(10, MOODS[1]!).map((c) => c.name), ['Am', 'F', 'Dm', 'Em'])
  assert.deepEqual(MOODS.map(moodBpmPct), [90, 60, 70, 80, 73])
  // a deterministic random gives a deterministic key and mood
  assert.deepEqual(surpriseChoice(() => 0), { root: 1, mood: MOODS[0] })
  assert.deepEqual(surpriseChoice(() => 0.99).root, 12)
  assert.equal(surpriseChoice(() => 0.99).mood, MOODS[4])
})

test('a pasted progression parses and gives its keys with the Roman numerals', () => {
  const parsed = parseProgression('C Am | F, G')
  assert.deepEqual(parsed.chords.map((c) => c.symbol), ['C', 'Am', 'F', 'G'])
  assert.deepEqual(parsed.unreadable, [])
  const result = identifyProgression('C Am F G')
  assert.equal(result.keys[0]!.root, 1)
  assert.equal(result.keys[0]!.mode, 'major')
  assert.equal(result.keys[0]!.score, 1)
  assert.deepEqual(result.keys[0]!.romans, ['I', 'vi', 'IV', 'V'])
  assert.deepEqual(parseProgression('C Am X F').unreadable, ['X'])
  assert.equal(identifyProgression('').keys.length, 0)
})

test('numbers identify as chords, keys and scales; a MIDI file becomes counts of its numbers', () => {
  const triad = identifyNumbers([1, 5, 8])
  assert.ok(triad.chords.some((c) => c.name === 'C'))
  assert.equal(triad.keys[0]!.root, 1)
  assert.ok(identifyNumbers([1, 5, 8, 11]).chords.some((c) => c.name === 'C7'))
  assert.ok(scalesForNumbers([1, 5, 8], 80).some((s) => s.name === 'Ionian' && s.root === 1))
  const m = midiNumbersFromNotes([
    { note: 60, startSec: 0, durationSec: 1 }, { note: 72, startSec: 1, durationSec: 1 }, { note: 64, startSec: 2, durationSec: 1 }, { note: 67, startSec: 3, durationSec: 2 },
  ])
  assert.equal(m.noteCount, 4)
  assert.equal(m.durationSec, 5)
  assert.equal(m.low, 60)
  assert.equal(m.high, 72)
  assert.deepEqual(m.set, [1, 5, 8])
  assert.deepEqual(m.numbers.map((n) => [n.name, n.count]), [['C', 2], ['E', 1], ['G', 1]])
  assert.deepEqual(midiNumbersFromNotes([]).numbers, [])
})
