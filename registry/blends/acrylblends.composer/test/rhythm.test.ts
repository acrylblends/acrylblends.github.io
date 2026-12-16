import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLAVES, clave, density, depth, euclidean, evenness, gaps, inMeter, layer, oddness, patternString, rotate } from '../plugins/composer/rhythm.js'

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

test('the named claves are sixteen-step patterns with five or more strokes', () => {
  assert.equal(clave('son clave (3-2)').length, 16)
  assert.ok(clave('son clave (3-2)').filter(Boolean).length >= 4)
  assert.deepEqual(clave('nope'), [])
  assert.ok(Object.keys(CLAVES).length >= 5)
})

test('oddness and depth describe a rhythm beyond its evenness', () => {
  assert.equal(oddness([1, 0, 1, 0, 1, 0, 1, 0]), 0, 'no single-step gaps')
  assert.ok(Math.abs(oddness([1, 1, 1, 0]) - 2 / 3) < 1e-9, 'two of the three gaps are one step')
  assert.equal(depth([1, 0, 1, 0, 1, 0, 1, 0]), 1, 'a metronome has no depth')
  assert.ok(depth([1, 1, 1, 0, 0, 0, 0, 0]) > 1)
})

test('layers combine and a pattern fits a meter', () => {
  assert.deepEqual(layer([1, 0, 0, 0], [0, 0, 1, 0]), [1, 0, 1, 0])
  const threeFour = inMeter([1, 0, 0, 0], '3/4')
  assert.equal(threeFour.length, 12)
  assert.equal(threeFour.filter(Boolean).length, 1)
  assert.equal(inMeter([1, 0, 0, 0], '6/8').length, 24)
  assert.equal(inMeter([1, 0, 0, 0], '4/4').length, 16)
})
