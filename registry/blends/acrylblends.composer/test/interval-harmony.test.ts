import assert from 'node:assert/strict'
import { test } from 'node:test'
import { consonanceOf, intervalHarmony } from '../plugins/composer/harmonize.js'

const major = [1, 3, 5, 6, 8, 10, 12]

test('consonance separates perfect, imperfect and dissonant intervals', () => {
  assert.equal(consonanceOf(7), 1)
  assert.equal(consonanceOf(4), 0.75)
  assert.equal(consonanceOf(6), 0.25)
  assert.equal(consonanceOf(19), 1, 'a twelfth is a fifth')
})

test('a third above each note stays in the scale', () => {
  const line = intervalHarmony([1, 3, 5], major, 'third')
  assert.deepEqual(line.map((l) => l.added), [[5], [6], [8]], 'C→E, D→F, E→G')
  assert.deepEqual(line.map((l) => l.intervals), [[4], [3], [3]])
  assert.ok(line.every((l) => l.consonance >= 0.75))
})

test('a tenth is a third an octave up, and sixths are wider', () => {
  const tenth = intervalHarmony([1], major, 'tenth')[0]
  assert.equal(tenth?.added[0], 5, 'E, the pitch class of a tenth above C')
  assert.equal(tenth?.intervals[0], 4)
  const sixth = intervalHarmony([1], major, 'sixth')[0]
  assert.equal(sixth?.added[0], 10, 'A above C')
  assert.equal(sixth?.intervals[0], 9)
})

test('several voices stack, and a note outside the scale is still harmonised and marked', () => {
  const chord = intervalHarmony([1], major, 'third', 3)[0]
  assert.equal(chord?.added.length, 3)
  const outside = intervalHarmony([2], major, 'third')[0]
  assert.equal(outside?.inScale, false)
  assert.equal(outside?.added.length, 1)
})

test('degenerate input is empty', () => {
  assert.deepEqual(intervalHarmony([], major, 'third'), [])
  assert.deepEqual(intervalHarmony([1], [1], 'third'), [])
})
