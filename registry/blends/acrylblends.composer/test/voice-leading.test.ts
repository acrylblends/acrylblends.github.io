import assert from 'node:assert/strict'
import { test } from 'node:test'
import { movement, rootless, soWhat, voiceLead, withTensions } from '../plugins/composer/voicings.js'

test('rootless and So What are the standard upper structures', () => {
  assert.deepEqual(rootless([0, 4, 7, 11]), [4, 7, 11, 16], 'E G B D — the root is the bass player\'s')
  assert.deepEqual(soWhat([0, 3, 7, 10]), [3, 7, 10, 14], 'Dm7: F A C E')
})

test('tensions come only from the scale and only when they are not already there', () => {
  const major = [0, 2, 4, 5, 7, 9, 11]
  const withNinth = withTensions([0, 4, 7, 11], major, 1)
  assert.deepEqual(withNinth, [0, 2, 4, 7, 11])
  assert.deepEqual(withTensions([0, 4, 7, 11], [0, 1, 3, 4, 6, 8, 10]), [0, 4, 7, 11], 'the altered scale holds no 9, 11 or 13')
})

test('movement is the distance a player would feel', () => {
  assert.equal(movement([0, 4, 7], [0, 4, 7]), 0)
  assert.equal(movement([0, 4], [1, 5]), 2)
})

test('voice leading picks the inversion that moves least through a ii–V–I', () => {
  const line = voiceLead([[2, 3, 7, 10], [7, 4, 7, 10], [0, 4, 7, 11]])
  assert.equal(line.length, 3)
  assert.equal(line[0]?.movementFromPrevious, 0)
  assert.ok(line[1]!.movementFromPrevious <= movement([2, 3, 7, 10], [7, 4, 7, 10]) + 0.001)
  for (const step of line) assert.ok(step.movementFromPrevious < 12, 'no step should leap an octave')
})
