import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bestKey, keyAreas, namedProgressions, numeralIn, pivotsBetween, roadmap } from '../plugins/composer/roadmap.js'

const bars = [
  { bar: 1, numbers: [1, 5, 8, 12] }, // Cmaj7
  { bar: 2, numbers: [10, 1, 5, 8] }, // Am7
  { bar: 3, numbers: [3, 6, 10, 1] }, // Dm7
  { bar: 4, numbers: [8, 12, 3, 6] }, // G7
]

test('a ii–V–I tune stays in one key and its numerals are right', () => {
  const result = roadmap(bars)
  assert.equal(result.areas.length, 1)
  assert.deepEqual({ root: result.areas[0]?.root, mode: result.areas[0]?.mode }, { root: 1, mode: 'major' })
  assert.deepEqual(result.perBar.map((row) => row.numeral), ['I', 'vi', 'ii', 'V'])
  assert.ok(result.names[0]?.names.includes('I–vi–ii–V turnaround'))
})

test('a modulation opens a second key area and the pivots name what the keys share', () => {
  const modulated = [...bars.slice(0, 2), { bar: 3, numbers: [2, 6, 9, 13] }, { bar: 4, numbers: [8, 12, 4, 7] }]
  const result = roadmap(modulated)
  assert.ok(result.areas.length >= 2, 'the D7/G area is a new key')
  const transition = result.transitions[0]
  assert.ok(transition !== undefined)
  assert.ok(transition.pivots.length > 0)
})

test('numerals come from the bar\'s own key, and out-of-key chords are marked', () => {
  assert.equal(numeralIn([1, 5, 8, 12], 1, 'major'), 'I')
  assert.equal(numeralIn([10, 1, 5, 8], 1, 'major'), 'vi')
  assert.equal(numeralIn([8, 12, 3, 6], 1, 'major'), 'V')
  assert.equal(numeralIn([2, 6, 9, 13], 1, 'major'), '?', 'D7 is not in C major')
})

test('ii–V and the turnaround are named, and the best key picks the tonic', () => {
  assert.deepEqual(namedProgressions(['ii', 'V']), ['ii–V'])
  assert.deepEqual(namedProgressions(['ii', 'V', 'I']), ['ii–V–I'])
  assert.deepEqual(bestKey([1, 5, 8, 12]), { root: 1, mode: 'major' })
  assert.deepEqual(bestKey([10, 1, 5, 8]), { root: 10, mode: 'minor' })
  assert.equal(keyAreas(bars).length, 1)
})
