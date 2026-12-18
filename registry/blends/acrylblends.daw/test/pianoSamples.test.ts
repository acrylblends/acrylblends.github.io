/** The sampled piano's table: 30 samples, one every three semitones, picked by nearest note and shifted by rate. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PIANO_SAMPLES, nearestPianoSample, pianoSampleUrl } from '../frontend/src/audio/pianoSamples.ts'

test('30 samples every three semitones, A0 (21) to C8 (108)', () => {
  assert.equal(PIANO_SAMPLES.length, 30)
  assert.deepEqual(PIANO_SAMPLES[0], ['A0', 21])
  assert.deepEqual(PIANO_SAMPLES[29], ['C8', 108])
  for (let i = 1; i < PIANO_SAMPLES.length; i += 1) assert.equal(PIANO_SAMPLES[i]![1] - PIANO_SAMPLES[i - 1]![1]!, 3)
})

test('a note plays from the nearest sample, pitch-shifted by the rate', () => {
  assert.deepEqual(nearestPianoSample(60), { midi: 60, name: 'C4', rate: 1 })
  const up = nearestPianoSample(61)
  assert.equal(up.midi, 60)
  assert.ok(Math.abs(up.rate - Math.pow(2, 1 / 12)) < 1e-12)
  const down = nearestPianoSample(62)
  assert.equal(down.midi, 63)
  assert.ok(Math.abs(down.rate - Math.pow(2, -1 / 12)) < 1e-12)
  assert.equal(nearestPianoSample(21).midi, 21)
  assert.equal(nearestPianoSample(108).midi, 108)
  assert.equal(nearestPianoSample(59).midi, 60)
})

test('the samples are served from /piano', () => {
  assert.equal(pianoSampleUrl('C4'), '/piano/C4.mp3')
})
