import assert from 'node:assert/strict'
import { test } from 'node:test'
import { density, euclidean, evenness, gaps, patternString, rotate } from '../plugins/composer/rhythm.js'

test('E(8,3) is the tresillo', () => {
  assert.equal(patternString(euclidean(8, 3)), '10010010')
  assert.equal(patternString(euclidean(16, 4)), '1000100010001000')
  assert.equal(patternString(euclidean(16, 1)), '1000000000000000')
})

test('pulses are clamped and a degenerate size still gives a pattern', () => {
  assert.equal(euclidean(8, 99).filter(Boolean).length, 8)
  assert.ok(euclidean(0, 0).length >= 1, 'a zero size falls back to the default grid')
})

test('rotation is cyclic and the gaps close the circle', () => {
  assert.equal(patternString(rotate([1, 0, 0], 1)), '001')
  assert.equal(patternString(rotate([1, 0, 0], -1)), '010')
  assert.deepEqual(gaps([1, 0, 1, 0]), [2, 2], 'the gap wraps from the second onset back to the first')
  assert.deepEqual(gaps([0, 0, 0]), [])
})

test('evenness separates a meter from a pile-up', () => {
  assert.equal(evenness([1, 0, 1, 0, 1, 0, 1, 0]), 1)
  assert.ok(evenness(euclidean(8, 3)) > 0.5, 'the tresillo is fairly even')
  assert.ok(evenness([1, 1, 1, 1, 0, 0, 0, 0]) < evenness(euclidean(8, 3)))
  assert.equal(evenness([1, 0, 0]), 1)
  assert.equal(evenness([0, 0]), 0)
})

test('density is the share of steps that sound', () => {
  assert.equal(density([1, 1, 0, 0]), 0.5)
  assert.equal(density([]), 0)
})
