import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordScales, diatonic, explore, secondaryDominants } from '../plugins/composer/explorer.js'

test('a major key has seven diatonic sevenths with roman numerals in numbers', () => {
  const rows = diatonic(1, 'major')
  assert.equal(rows.length, 7)
  assert.deepEqual(rows[0]?.numbers, [1, 5, 8, 12])
  assert.equal(rows[0]?.roman, 'I')
  assert.deepEqual(rows[4]?.numbers, [8, 12, 3, 6], 'V is G7 in C')
})

test('the four key types are all seven chords, with their own qualities', () => {
  assert.equal(diatonic(10, 'naturalMinor').length, 7)
  assert.equal(diatonic(10, 'harmonicMinor')[4]?.quality, 'dom7', 'V is a dominant in harmonic minor')
  assert.equal(diatonic(10, 'melodicMinor')[4]?.quality, 'dom7')
  assert.equal(diatonic(1, 'unknown').length, 0)
})

test('a secondary dominant has its own ii and a tritone substitute', () => {
  const [toII] = secondaryDominants(1) // V/ii in C is A7, its ii is Em7, substitute Eb7
  assert.equal(toII?.of, 'ii')
  assert.equal(toII?.dominant.root, 10)
  assert.deepEqual(toII?.dominant.numbers, [10, 2, 5, 8])
  assert.equal(toII?.ii.root, 5)
  assert.equal(toII?.substitute.root, 4)
  assert.equal(secondaryDominants(1).length, 5)
})

test('each chord gets the scale it takes, by catalogue id', () => {
  const scales = chordScales(1, 'major')
  assert.equal(scales[0]?.scaleId, 'major:0', 'I is Ionian')
  assert.equal(scales[1]?.scaleId, 'major:1', 'ii is Dorian')
  assert.equal(scales[4]?.scaleId, 'major:4', 'V is Mixolydian')
  assert.equal(chordScales(1, 'harmonicMinor')[4]?.scaleId, 'harmonicMinor:4')
  assert.equal(chordScales(1, 'melodicMinor')[6]?.scaleId, 'melodicMinor:6')
})

test('explore gathers all of it for a key, and only major has secondary dominants', () => {
  const major = explore(1)
  assert.equal(major.secondary.length, 5)
  assert.equal(major.diatonic.length, 7)
  assert.equal(major.chordScales.length, 7)
  assert.equal(explore(10, 'naturalMinor').secondary.length, 0)
})
