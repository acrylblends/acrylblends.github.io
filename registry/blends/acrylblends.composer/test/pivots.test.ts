import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keyChords, pivotChords } from '../plugins/composer/pivots.js'

test('a major key has seven sevenths, numbered 1-12', () => {
  const chords = keyChords(1, 'major')
  assert.equal(chords.length, 7)
  assert.deepEqual(chords[0], { root: 1, quality: 'maj7', numbers: [1, 5, 8, 12], label: '1maj7' })
  assert.ok(chords.every((c) => c.numbers.every((n) => n >= 1 && n <= 12)))
})

test('C major and G major share three chords', () => {
  const pivots = pivotChords(1, 8).map((c) => c.label)
  assert.deepEqual(pivots.sort(), ['1maj7', '10m7', '5m7'].sort(), 'Cmaj7, Am7, Em7')
})

test('C major and A minor share almost everything', () => {
  const pivots = pivotChords(1, 10, 'major', 'minor').map((c) => c.label)
  assert.ok(pivots.includes('1maj7'), 'Cmaj7')
  assert.ok(pivots.includes('6maj7'), 'Fmaj7')
  assert.ok(pivots.length >= 6)
})

test('a key is a pivot with itself', () => {
  assert.equal(pivotChords(4, 4).length, 7)
})
