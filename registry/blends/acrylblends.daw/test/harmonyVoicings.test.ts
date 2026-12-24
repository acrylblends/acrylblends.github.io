/** The pack's voicings: inversions and their shapes, and how the score sounds them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordPack, chordVoicings, voicingPack } from '../frontend/src/utils/harmonyPack.ts'
import { QUALITIES } from '../plugins/harmony/engine.ts'
import { harmonyTracks, voicedMidis } from '../frontend/src/utils/harmonyScore.ts'

test('a chord has one voicing per note, the bass walking up; the pack has every inversion of every chord', () => {
  const maj7 = chordPack(1).find((c) => c.name === 'Cmaj7')!
  const voicings = chordVoicings(maj7)
  assert.deepEqual(voicings.map((v) => v.name), ['Cmaj7', 'Cmaj7/E', 'Cmaj7/G', 'Cmaj7/B'])
  assert.deepEqual(voicings.map((v) => v.bass), [1, 5, 8, 12])
  assert.deepEqual(voicings[1]!.intervals, [0, 3, 7, 8])
  assert.deepEqual(voicings[1]!.numbers, [5, 8, 12, 1])
  assert.deepEqual(voicings[3]!.intervals, [0, 1, 5, 8])
  // the whole pack: 12 keys × the sum of the qualities' note counts
  const expected = 12 * QUALITIES.reduce((sum, quality) => sum + quality.intervals.length, 0)
  assert.equal(voicingPack().length, expected)
  assert.equal(voicingPack(1).length, QUALITIES.reduce((sum, quality) => sum + quality.intervals.length, 0))
  const inversions = voicingPack(undefined, '/E')
  assert.ok(inversions.length > 0)
  assert.ok(inversions.every((v) => v.name.endsWith('/E')))
})

test('the score sounds an inversion from its bass up, and the bass follows the inversion', () => {
  const chord = { numbers: [1, 5, 8, 12], voicing: [0, 3, 7, 8], bass: 5 } // Cmaj7/E
  assert.deepEqual(voicedMidis(chord), [64, 67, 71, 72]) // E4 G4 B4 C5
  assert.deepEqual(voicedMidis({ numbers: [1, 5, 8] }), [60, 64, 67])
  const tracks = harmonyTracks([chord], { bpm: 120, addBass: true, style: '' })
  assert.deepEqual(tracks[0]!.notes.slice(0, 4).map((n) => n.note), [64, 67, 71, 72])
  assert.equal(tracks[1]!.notes[0]!.note, 40) // E2: the inversion's bass
})
