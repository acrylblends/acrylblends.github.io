import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arpeggio, cellLine, patternOver, register, semitone } from '../plugins/composer/notePatterns.js'

const Cmaj7 = [1, 5, 8, 12]

test('arpeggio orders: up, down, and up then down', () => {
  assert.deepEqual(arpeggio(Cmaj7, 'up'), [1, 5, 8, 12])
  assert.deepEqual(arpeggio(Cmaj7, 'down'), [12, 8, 5, 1])
  assert.deepEqual(arpeggio(Cmaj7, 'updown'), [1, 5, 8, 12, 8, 5])
  assert.deepEqual(arpeggio([1, 1, 5], 'up'), [1, 5], 'duplicates collapse')
})

test('a cell indexes the arpeggio and repeats to length', () => {
  assert.deepEqual(cellLine(Cmaj7, [0, 2, 1], 6), [1, 8, 5, 1, 8, 5])
  assert.deepEqual(cellLine(Cmaj7, [9], 3), [5, 5, 5], 'an index past the end wraps')
  assert.deepEqual(cellLine(Cmaj7, [], 4), [])
})

test('the register carries the octave, and the semitone is arithmetic', () => {
  assert.deepEqual(register([1, 5], 1), [{ note: 1, octave: 1 }, { note: 5, octave: 1 }])
  assert.equal(semitone({ note: 1, octave: 0 }), 0)
  assert.equal(semitone({ note: 1, octave: 1 }), 12)
  assert.equal(semitone({ note: 5, octave: -1 }), 4 - 12)
})

test('a pattern over a chart gives one line per chord, or the scale instead of the chord', () => {
  const progression = [{ numbers: [1, 5, 8, 12] }, { numbers: [6, 10, 1, 5] }]
  const chordLines = patternOver(progression, { order: 'up', cell: [0, 2], length: 4, octave: 1 })
  assert.deepEqual(chordLines[0]?.notes, [{ note: 1, octave: 1 }, { note: 8, octave: 1 }, { note: 1, octave: 1 }, { note: 8, octave: 1 }])
  const scaleLines = patternOver(progression, { scale: [1, 3, 5, 6, 8], order: 'up', length: 5 })
  assert.deepEqual(scaleLines[1]?.notes.map((n) => n.note), [1, 3, 5, 6, 8])
})
