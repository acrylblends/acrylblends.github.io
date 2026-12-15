import assert from 'node:assert/strict'
import { test } from 'node:test'
import { close, drop, inversions, quartal, shell, voicingsFor } from '../plugins/composer/voicings.js'

const maj7 = [0, 4, 7, 11]

test('close position is the intervals, sorted', () => {
  assert.deepEqual(close([0, 7, 4, 11]), [0, 4, 7, 11])
  assert.deepEqual(close([0, 3, 7, 10]), [0, 3, 7, 10])
})

test('inversions lift the notes below the root by an octave', () => {
  const [root, first, second, third] = inversions(maj7)
  assert.deepEqual(root, [0, 4, 7, 11])
  assert.deepEqual(first, [4, 7, 11, 12])
  assert.deepEqual(second, [7, 11, 12, 16])
  assert.deepEqual(third, [11, 12, 16, 19])
})

test('drops take a voice down an octave, shells keep three', () => {
  assert.deepEqual(drop(maj7, 2), [-5, 0, 4, 11])
  assert.deepEqual(drop(maj7, 3), [-8, 0, 7, 11])
  assert.deepEqual(drop([0, 4], 3), [0, 4], 'nothing to drop is not a crash')
  assert.deepEqual(shell(maj7), [0, 4, 11])
  assert.deepEqual(quartal(maj7), [0, 5, 10, 15])
})

test('every voicing keeps the notes of the chord', () => {
  const voicings = voicingsFor(maj7)
  assert.ok(voicings.length >= 6)
  const pcs = (notes: number[]): string => [...new Set(notes.map((n) => ((n % 12) + 12) % 12))].sort((a, b) => a - b).join(',')
  const chord = pcs(maj7)
  for (const voicing of voicings) {
    if (voicing.id === 'quartal') continue
    const notes = voicing.notes.map((n) => ((n % 12) + 12) % 12)
    const chordPcs = maj7.map((n) => ((n % 12) + 12) % 12)
    assert.ok(notes.every((pc) => chordPcs.includes(pc)), `${voicing.label} uses only the chord's notes`)
    if (voicing.id === 'root' || voicing.id === 'drop2' || voicing.id === 'drop3') {
      assert.equal(pcs(voicing.notes), chord, `${voicing.label} keeps every note`)
    }
  }
  assert.deepEqual(voicingsFor([0, 4, 7]).find((v) => v.id === '3rd inversion'), undefined, 'a triad has three inversions')
})
