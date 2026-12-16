/** The clip ↔ score bridge: seconds ↔ ticks, the same notes out as in (within a tick). */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clipNotesFromScore, scoreFromClipNotes } from '../frontend/src/audio/score/bridge.ts'

test('a clip becomes a one-voice score at the project tempo, with bars covering its last note', () => {
  const score = scoreFromClipNotes([
    { note: 60, startSec: 0, durationSec: 1 },
    { note: 64, startSec: 1, durationSec: 2.5 },
  ], 120, 'Chords')
  assert.equal(score.tempo, 120)
  assert.deepEqual(score.meter, [4, 4])
  assert.equal(score.title, 'Chords')
  assert.equal(score.voices.vocal.length, 0)
  assert.equal(score.voices.ins.length, 2)
  // 120 bpm: 48 ticks a second
  assert.deepEqual(score.voices.ins.map((n) => [n.start, n.dur]), [[0, 48], [48, 120]])
  // 3.5 s = 168 ticks; two bars of 96 ticks each
  assert.equal(score.bars, 2)
})

test('a score comes back as clip notes in seconds, both voices merged and sorted', () => {
  const score = scoreFromClipNotes([{ note: 60, startSec: 0.5, durationSec: 0.5 }], 120)
  score.voices.vocal.push({ id: 'v', pitch: 72, start: 0, dur: 24 })
  const notes = clipNotesFromScore(score)
  assert.equal(notes.length, 2)
  assert.equal(notes[0]!.note, 72)
  assert.ok(Math.abs(notes[0]!.startSec - 0) < 1e-9)
  assert.equal(notes[1]!.note, 60)
  assert.ok(Math.abs(notes[1]!.startSec - 0.5) < 1e-9)
  assert.ok(Math.abs(notes[1]!.durationSec - 0.5) < 1e-9)
})

test('a round trip keeps the notes and their timing to the nearest tick', () => {
  const input = [
    { note: 62, startSec: 0.25, durationSec: 0.5 },
    { note: 65, startSec: 1.0, durationSec: 0.125 },
  ]
  const out = clipNotesFromScore(scoreFromClipNotes(input, 96))
  assert.equal(out.length, 2)
  for (let i = 0; i < input.length; i += 1) {
    assert.equal(out[i]!.note, input[i]!.note)
    assert.ok(Math.abs(out[i]!.startSec - input[i]!.startSec) < 0.03)
    assert.ok(Math.abs(out[i]!.durationSec - input[i]!.durationSec) < 0.03)
  }
})
