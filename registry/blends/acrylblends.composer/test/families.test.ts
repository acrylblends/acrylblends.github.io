import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scaleFamilies } from '../plugins/harmony/engine.ts'

test('every modal family lists its seven modes with intervals starting on the root', () => {
  const families = scaleFamilies()
  assert.ok(families.length >= 9, `expected nine families, got ${families.length}`)
  for (const family of families) {
    assert.equal(family.modes.length, 7, `${family.family} has seven modes`)
    for (const mode of family.modes) {
      assert.equal(mode.intervals[0], 0)
      assert.ok(mode.intervals.every((i) => i >= 0 && i < 12))
    }
  }
})

test('the major family rotations are the seven church modes', () => {
  const major = scaleFamilies().find((f) => f.family === 'major')
  assert.deepEqual(major?.modes.map((m) => m.name), ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'])
  assert.deepEqual(major?.modes[1]?.intervals, [0, 2, 3, 5, 7, 9, 10], 'Dorian is a rotation of the major scale')
})

test('mode ids match the catalogue', () => {
  const ids = new Set(scaleFamilies().flatMap((f) => f.modes.map((m) => m.id)))
  assert.ok(ids.has('major:0') && ids.has('harmonicMinor:4') && ids.has('exotic:phrygianDominant') === false)
})
