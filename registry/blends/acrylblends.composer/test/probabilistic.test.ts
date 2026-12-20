import assert from 'node:assert/strict'
import { test } from 'node:test'
import { passes, retention, samplePass, withProbability } from '../plugins/composer/probabilistic.js'

test('a threshold of 0 or 1 is deterministic', () => {
  assert.deepEqual(samplePass([0, 0, 1, 1]), [0, 0, 1, 1])
  assert.deepEqual(withProbability([1, 0, 1, 0], 1), [1, 0, 1, 0])
  assert.deepEqual(withProbability([1, 0], 0), [0, 0])
})

test('a probability of one half sounds about half the steps, reproducibly', () => {
  const grid = Array.from({ length: 200 }, () => 0.5)
  const pass = samplePass(grid, 7)
  assert.deepEqual(pass, samplePass(grid, 7), 'same seed, same pass')
  const share = pass.filter(Boolean).length / pass.length
  assert.ok(share > 0.35 && share < 0.65, `expected around half, got ${share}`)
})

test('passes differ from one another and the retention is the mean probability', () => {
  const grid = withProbability([1, 0, 1, 0, 1, 0, 1, 0], 0.5)
  const all = passes(grid, 4, 3)
  assert.equal(all.length, 4)
  assert.notDeepEqual(all[0], all[1], 'a different pass, not a repeat')
  assert.deepEqual(all , passes(grid, 4, 3), 'the sequence is seeded too')
  assert.equal(retention([0, 1]), 0.5)
  assert.equal(retention([]), 0)
})
