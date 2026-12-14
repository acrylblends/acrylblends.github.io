import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SLOTS,
  rateItems,
  shiftItems,
  transposeNumber,
  transposeNumbers,
  WINDOW_SECONDS,
  barsFor,
  endsAt,
  fromMidiNotes,
  fromNumbers,
  fromSequence,
  laneCenter,
  laneOf,
  laneWidth,
  soundingLanes,
  visible,
  yForTime,
} from '../plugins/composer/roll.js'

test('a lane is a pitch class: C = 0, and the numbers are 1-based', () => {
  assert.equal(SLOTS, 12)
  assert.equal(laneOf(1 - 1), 0, 'number 1 is C, lane 0')
  assert.equal(laneOf(2 - 1), 1, 'number 2 is C#, lane 1')
  assert.equal(laneOf(12 - 1), 11, 'number 12 is B, lane 11')
  assert.equal(laneOf(60), 0, 'middle C in MIDI is lane 0')
  assert.equal(laneOf(61), 1)
  assert.equal(laneOf(-1), 11, 'a negative pitch wraps')
})

test('the playhead is the bottom, the window is above it', () => {
  const height = 200
  assert.equal(yForTime(10, 10, height), height, 'a note now is on the line')
  assert.equal(yForTime(14, 10, height), 0, 'four seconds out is at the top')
  assert.equal(yForTime(12, 10, height), 100, 'halfway is halfway')
  assert.equal(WINDOW_SECONDS, 4)
})

test('lanes are evenly spaced', () => {
  assert.equal(laneWidth(1200, 12), 100)
  assert.equal(laneCenter(0, 1200), 50)
  assert.equal(laneCenter(11, 1200), 1150)
})

test('only notes that matter are drawn', () => {
  const items = [
    { lane: 0, start: 0, duration: 1 },
    { lane: 1, start: 10, duration: 1 },
    { lane: 2, start: -5, duration: 1 },
    { lane: 3, start: 3, duration: 2 },
  ]
  const now = 2
  const shown = visible(items, now, 4).map((item) => item.lane).sort((a, b) => a - b)
  assert.deepEqual(shown, [3], 'the finished one, the far future one and the prehistory one are out')
})

test('a sounding bar sits at the playhead and grows while it lasts', () => {
  const bars = barsFor([{ lane: 0, start: 0, duration: 2 }], 1, 1200, 200)
  assert.equal(bars.length, 1)
  const bar = bars[0]
  assert.ok(bar)
  assert.equal(bar.sounding, true)
  assert.ok(bar.y >= 0 && bar.y + bar.height <= 200.001, `inside the canvas: ${JSON.stringify(bar)}`)
  assert.ok(bar.width > 0 && bar.width < 100, 'a bar is thinner than its lane')
  assert.ok(Math.abs(bar.x + bar.width / 2 - 50) < 1, 'centred on its lane')
})

test('the keys light only while a note sounds', () => {
  const items = [{ lane: 4, start: 1, duration: 1 }]
  assert.deepEqual([...soundingLanes(items, 0.5)], [])
  assert.deepEqual([...soundingLanes(items, 1.5)], [4])
  assert.deepEqual([...soundingLanes(items, 2.5)], [])
})

test('a chord, a scale and a file all become roll items', () => {
  const chord = fromNumbers([1, 5, 8, 12], 1.1)
  assert.equal(chord.length, 4)
  assert.deepEqual(chord.map((i) => i.lane), [0, 4, 7, 11], 'C, E, G, B')
  assert.ok(chord.every((i) => i.start === 0))

  const scale = fromSequence([1, 3, 5], 0.2, 0.3)
  assert.deepEqual(scale.map((i) => i.start), [0, 0.2, 0.4])

  const file = fromMidiNotes([
    { midi: 72, time: 5, duration: 1 },
    { midi: 60, time: 4, duration: 2 },
  ])
  assert.deepEqual(file.map((i) => i.start).sort((a, b) => a - b), [0, 1], 'shifted so the file starts at 0')
  assert.equal(endsAt(file), 2)
})


test('transposition is addition on the numbers, and it wraps', () => {
  assert.equal(transposeNumber(1, 3), 4, 'C up three is D#')
  assert.equal(transposeNumber(12, 1), 1, 'B up one is C')
  assert.equal(transposeNumber(2, -1), 1, 'C# down one is C')
  assert.equal(transposeNumber(1, -1), 12, 'C down one is B')
  assert.deepEqual(transposeNumbers([1, 5, 8, 12], 2), [3, 7, 10, 2])
  assert.deepEqual(transposeNumbers([1, 5, 8, 12], 12), [1, 5, 8, 12], 'an octave changes nothing')
})

test('the roll shifts and speeds up without touching the music', () => {
  const items = [{ lane: 0, start: 1, duration: 2 }]
  assert.deepEqual(shiftItems(items, 2), [{ lane: 2, start: 1, duration: 2 }])
  assert.deepEqual(rateItems(items, 2), [{ lane: 0, start: 0.5, duration: 1 }])
  assert.deepEqual(rateItems(items, 0), items, 'a zero rate is refused, not a division by zero')
})
