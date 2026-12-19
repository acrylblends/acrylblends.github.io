/** The tempo map's arithmetic: bars start and end at the tempo in force, and beats follow. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { barAtTime, barLengthAt, barStartTime, mapSpanSeconds, normalizeTempoMap, secondsToBeats, tempoAtBar } from '../frontend/src/utils/tempoMap.ts'

test('changes are cleaned: bars from 1, tempos in range, one per bar, no restated tempo', () => {
  const map = normalizeTempoMap(120, [
    { bar: 4, bpm: 90 },
    { bar: 0, bpm: 140 },
    { bar: 2, bpm: 10 },
    { bar: 4, bpm: 100 },
    { bar: 6, bpm: 100 },
    { bar: 1.7, bpm: 80 },
  ])
  assert.deepEqual(map, [{ bar: 1, bpm: 80 }, { bar: 4, bpm: 100 }])
  assert.deepEqual(normalizeTempoMap(120, undefined), [])
  assert.deepEqual(normalizeTempoMap(120, [{ bar: 3, bpm: 120 }]), [])
})

test('bars before a change keep the old tempo, bars from it use the new one', () => {
  const map = [{ bar: 4, bpm: 90 }]
  assert.equal(tempoAtBar(120, map, 0), 120)
  assert.equal(tempoAtBar(120, map, 3), 120)
  assert.equal(tempoAtBar(120, map, 4), 90)
  assert.equal(tempoAtBar(120, map, 20), 90)
  assert.equal(barLengthAt(120, map, 3), 2)
  assert.ok(Math.abs(barLengthAt(120, map, 4) - 8 / 3) < 1e-9)
  assert.equal(barStartTime(120, map, 0), 0)
  assert.equal(barStartTime(120, map, 4), 8)
  assert.ok(Math.abs(barStartTime(120, map, 7) - (8 + 8)) < 1e-9)
  assert.ok(Math.abs(mapSpanSeconds(120, map, 4, 7) - 8) < 1e-9)
})

test('a time maps to the bar and the beat it falls on', () => {
  const map = [{ bar: 2, bpm: 60 }]
  // bars 0 and 1 at 120 (2 s each); from bar 2 at 60 (4 s each)
  assert.equal(barAtTime(120, map, 0), 0)
  assert.equal(barAtTime(120, map, 1.999), 0)
  assert.equal(barAtTime(120, map, 2), 1)
  assert.equal(barAtTime(120, map, 3.9), 1)
  assert.equal(barAtTime(120, map, 4), 2)
  assert.equal(barAtTime(120, map, 7.99), 2)
  assert.equal(barAtTime(120, map, 8), 3)
  // beats: 2 s at 120 is 4 beats; 4 more beats at 60 take 4 s, so 8 s is beat 12
  assert.equal(secondsToBeats(120, map, 2), 4)
  assert.ok(Math.abs(secondsToBeats(120, map, 8) - 12) < 1e-9)
  // no map: the plain tempo
  assert.equal(barAtTime(120, [], 5), 2)
  assert.equal(secondsToBeats(120, [], 1), 2)
})
