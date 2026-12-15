import assert from 'node:assert/strict'
import { test } from 'node:test'
import { borrowed, duplicate, melodyEnd, melodyKeys, move, quantize, remove } from '../plugins/composer/arrange.js'

const chords = [
  { label: 'I', numbers: [1, 5, 8] },
  { label: 'vi', numbers: [10, 1, 5] },
  { label: 'IV', numbers: [6, 10, 1] },
  { label: 'V', numbers: [8, 12, 3] },
]

test('moving a chord keeps the order of the rest', () => {
  assert.deepEqual(move(chords, 0, 2).map((c) => c.label), ['vi', 'IV', 'I', 'V'])
  assert.deepEqual(move(chords, 3, 0).map((c) => c.label), ['V', 'I', 'vi', 'IV'])
  assert.deepEqual(move(chords, 1, 1).map((c) => c.label), chords.map((c) => c.label))
  assert.deepEqual(move(chords, 9, 0), chords, 'an index that is not there changes nothing')
})

test('duplicating and removing one chord', () => {
  assert.deepEqual(duplicate(chords, 1).map((c) => c.label), ['I', 'vi', 'vi', 'IV', 'V'])
  assert.deepEqual(remove(chords, 2).map((c) => c.label), ['I', 'vi', 'V'])
  assert.deepEqual(remove(chords, 9), chords)
})

test('a major key borrows iv, bVI, bVII, bIII and bII from its neighbours', () => {
  const chordsOfC = borrowed(1)
  assert.deepEqual(chordsOfC.map((c) => c.label), ['iv', 'bVI', 'bVII', 'bIII', 'bII'])
  assert.deepEqual(chordsOfC[0]?.numbers, [6, 9, 1], 'F minor: F Ab C')
  assert.deepEqual(chordsOfC[1]?.numbers, [9, 1, 4], 'Ab major: Ab C Eb')
  assert.deepEqual(chordsOfC[2]?.numbers, [11, 3, 6], 'Bb major: Bb D F')
  assert.deepEqual(chordsOfC[3]?.numbers, [4, 8, 11], 'Eb major: Eb G Bb')
  assert.deepEqual(chordsOfC[4]?.numbers, [2, 6, 9], 'Db major: Db F Ab')
})

test('the melody keyboard follows the scale and the recording snaps', () => {
  assert.deepEqual(melodyKeys([1, 3, 5, 6, 8, 10, 12]), [72, 74, 76, 77, 79, 81, 83])
  const notes = [
    { midi: 72, time: 0.11, duration: 0.3 },
    { midi: 74, time: 0.62, duration: 0.2 },
  ]
  assert.deepEqual(quantize(notes, 0.25).map((n) => n.time), [0, 0.5])
  assert.deepEqual(quantize(notes, 0), notes)
  assert.ok(Math.abs(melodyEnd(notes) - 0.82) < 1e-9, 'the last note ends the melody')
})
