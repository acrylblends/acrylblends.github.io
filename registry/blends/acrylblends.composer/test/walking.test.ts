import assert from 'node:assert/strict'
import { test } from 'node:test'
import { walkingBass } from '../plugins/composer/walking.js'

const F7 = { root: 6, numbers: [6, 10, 1, 4] }
const Bb7 = { root: 11, numbers: [11, 3, 6, 9] }

test('a bar is root, third, fifth and a leading note', () => {
  const [bar] = walkingBass([F7])
  assert.deepEqual(bar?.notes, [6, 10, 1, 6], 'F A C F at the end')
  assert.equal(bar?.approach, 'root')
})

test('the fourth note leads into the next root', () => {
  const [first, second] = walkingBass([F7, Bb7])
  assert.deepEqual(first?.notes, [6, 10, 1, 10], 'F A C, then A leads to Bb')
  assert.equal(first?.approach, 'chromatic')
  assert.deepEqual(second?.notes, [11, 3, 6, 11])
})

test('a repeated root does not approach itself chromatically', () => {
  const [bar] = walkingBass([F7, F7])
  assert.equal(bar?.approach, 'third')
  assert.notEqual(bar?.notes[3], bar?.notes[0])
})

test('every note is in the twelve-number system, and an empty chart is empty', () => {
  const line = walkingBass([F7, Bb7, F7, { root: 1, numbers: [1, 5, 8, 12] }])
  assert.ok(line.every((bar) => bar.notes.every((n) => n >= 1 && n <= 12)))
  assert.deepEqual(walkingBass([]), [])
})
