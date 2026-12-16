/** The suspend points of an offline render are evenly spread and honest about edge cases. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { progressTimes } from '../frontend/src/audio/renderProgress.ts'

test('eight slices give seven suspend points, evenly spaced', () => {
  assert.deepEqual(progressTimes(8, 8), [1, 2, 3, 4, 5, 6, 7])
  const times = progressTimes(10, 5)
  assert.deepEqual(times, [2, 4, 6, 8])
})

test('no duration or no slices means no suspends', () => {
  assert.deepEqual(progressTimes(0), [])
  assert.deepEqual(progressTimes(10, 1), [])
  assert.deepEqual(progressTimes(Number.NaN), [])
})
