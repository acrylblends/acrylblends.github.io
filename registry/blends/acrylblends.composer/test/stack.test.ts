import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordsOf } from '../plugins/harmony/engine.ts'

test('chords stack in thirds by default', () => {
  const chords = chordsOf(1, 'major:0')
  assert.deepEqual(chords[0]?.numbers, [1, 5, 8, 12])
  assert.equal(chords[0]?.symbol, 'Cmaj7')
})

test('quartal and second stacks follow the scale steps', () => {
  const quartal = chordsOf(1, 'major:0', { stack: 'fourths', size: 3 })
  assert.deepEqual(quartal[0]?.numbers, [1, 6, 12], 'C F B — fourths through the scale, not a Bb outside it')
  const seconds = chordsOf(1, 'major:0', { stack: 'seconds', size: 3 })
  assert.deepEqual(seconds[0]?.numbers, [1, 3, 5], 'C D E')
})

test('a ninth stack wraps into the next octave and keeps the number set', () => {
  const ninths = chordsOf(1, 'major:0', { size: 5 })
  assert.deepEqual(ninths[0]?.numbers, [1, 3, 5, 8, 12], 'Cmaj9 as pitch classes')
})

test('non-tertian stacks carry a q or s instead of a question mark', () => {
  assert.equal(chordsOf(1, 'major:0', { stack: 'fourths', size: 3 })[0]?.symbol, 'Cq')
  assert.equal(chordsOf(1, 'major:0', { stack: 'seconds', size: 3 })[0]?.symbol, 'Cs')
  assert.equal(chordsOf(1, 'major:0')[0]?.symbol, 'Cmaj7', 'tertian names are untouched')
})

test('a five-note scale gives five chords, a whole-tone scale six', () => {
  const pentatonic = chordsOf(1, 'pentatonic:major', { size: 3 })
  assert.equal(pentatonic.length, 5)
  assert.deepEqual(pentatonic[0]?.numbers, [1, 5, 10], 'C E A — thirds through a five-note scale')
  const wholeTone = chordsOf(1, 'symmetric:wholeTone', { size: 3 })
  assert.equal(wholeTone.length, 6)
  assert.equal(chordsOf(1, 'major:0').length, 7, 'sevenths still give seven')
})

test('size is clamped and a sevenths:false still gives a triad', () => {
  assert.equal(chordsOf(1, 'major:0', { sevenths: false })[0]?.numbers.length, 3)
  assert.equal(chordsOf(1, 'major:0', { size: 99 })[0]?.numbers.length, 5)
})
