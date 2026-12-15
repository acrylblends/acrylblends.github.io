import assert from 'node:assert/strict'
import { test } from 'node:test'
import { degreeIndex, harmonize } from '../plugins/composer/harmonize.js'

const major = [1, 3, 5, 6, 8, 10, 12]

test('a note maps to its step in the scale', () => {
  assert.equal(degreeIndex(major, 1), 0)
  assert.equal(degreeIndex(major, 8), 4)
  assert.equal(degreeIndex(major, 2), -1)
})

test('each note of a scale harmonises to a chord inside the scale', () => {
  const chords = harmonize([1, 3, 5, 8], major, 3)
  assert.deepEqual(chords.map((c) => c.chord), [
    [1, 5, 8],
    [3, 6, 10],
    [5, 8, 12],
    [8, 12, 3],
  ])
  assert.ok(chords.every((c) => c.inScale))
})

test('sevenths and ninths wrap into the next octave', () => {
  const seventh = harmonize([8], major, 4)[0]
  assert.deepEqual(seventh?.chord, [8, 12, 3, 6], 'G7')
  const ninth = harmonize([1], major, 5)[0]
  assert.deepEqual(ninth?.chord, [1, 5, 8, 12, 3], 'Cmaj9 — the ninth is the second step, 3 in the twelve-number system')
})

test('a note outside the scale still gets a chord, marked as such', () => {
  const [outside] = harmonize([2], major, 3)
  assert.equal(outside?.inScale, false)
  assert.equal(outside?.chord.length, 3)
})

test('degenerate input is empty, not a crash', () => {
  assert.deepEqual(harmonize([], major), [])
  assert.deepEqual(harmonize([1], [1]), [])
  assert.deepEqual(harmonize([1, 2], []), [])
})
