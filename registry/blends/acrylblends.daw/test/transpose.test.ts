/** Transposing pitches and notes: whole semitones, clamped to the MIDI range, the input left alone. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transposeNotes, transposePitch } from '../frontend/src/utils/transpose.ts'

test('a pitch moves by whole semitones and clamps at 0 and 127', () => {
  assert.equal(transposePitch(60, 1), 61)
  assert.equal(transposePitch(60, -12), 48)
  assert.equal(transposePitch(0, -3), 0)
  assert.equal(transposePitch(126, 5), 127)
  assert.equal(transposePitch(60, 2.6), 63)
  assert.equal(transposePitch(60, 0), 60)
})

test('notes are copied with their other fields kept', () => {
  const notes = [{ note: 60, startSec: 1, durationSec: 0.5, velocity: 80, channel: 1 }, { note: 67, startSec: 2, durationSec: 0.25, velocity: 70, channel: 1 }]
  const up = transposeNotes(notes, 3)
  assert.deepEqual(up.map((n) => n.note), [63, 70])
  assert.deepEqual(up[0], { note: 63, startSec: 1, durationSec: 0.5, velocity: 80, channel: 1 })
  assert.deepEqual(notes.map((n) => n.note), [60, 67], 'the input is untouched')
  assert.deepEqual(transposeNotes(notes, -100).map((n) => n.note), [0, 0])
})
