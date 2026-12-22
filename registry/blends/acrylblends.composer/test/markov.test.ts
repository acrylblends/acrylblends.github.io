import assert from 'node:assert/strict'
import { test } from 'node:test'
import { markovLine, row, surprise, transitionMatrix } from '../plugins/composer/markov.js'

const take = [0, 2, 1, 2, 0, 2].map((degree, start) => ({ degree, start, duration: 1 }))

test('the matrix counts pairs and its rows are probabilities', () => {
  const matrix = transitionMatrix(take)
  assert.equal(matrix[0]?.[2], 1, '0 always goes to 2 in this take')
  assert.equal(matrix[2]?.[1], 0.5)
  assert.equal(matrix[2]?.[0], 0.5)
  const rowSum = row(matrix, 2).reduce((sum, [, p]) => sum + p, 0)
  assert.ok(Math.abs(rowSum - 1) < 1e-9, 'the row normalises')
})

test('a walk starts at the take and follows only degrees it knows', () => {
  const line = markovLine(take, { length: 12, seed: 3 })
  assert.equal(line.length, 12)
  assert.equal(line[0]?.degree, 0)
  const matrix = transitionMatrix(take)
  for (let i = 1; i < line.length; i++) {
    const before = line[i - 1].degree
    const after = line[i].degree
    assert.ok(after >= 0 && after <= 6)
    assert.ok((matrix[before]?.[after] ?? 0) > 0 || matrix[before] === undefined, 'a known transition or a dead-end step')
  }
})

test('the same seed makes the same line; another seed makes another', () => {
  assert.deepEqual(markovLine(take, { seed: 5 }), markovLine(take, { seed: 5 }))
  assert.notDeepEqual(markovLine(take, { seed: 5 }), markovLine(take, { seed: 6 }))
})

test('surprise measures how unlikely the line was under the matrix, and empty input is handled', () => {
  const matrix = transitionMatrix(take)
  assert.ok(surprise(markovLine(take, { seed: 2 }), matrix) >= 0)
  assert.equal(surprise([], matrix), 0)
  assert.deepEqual(markovLine([], {}), [])
  assert.equal(markovLine(take, { length: 1 })[0]?.degree, 0)
})
