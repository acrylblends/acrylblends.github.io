/** The named progressions and the next-chord ideas. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMMON_PROGRESSIONS, commonProgression, nextChordIdeas } from '../frontend/src/utils/harmonyCommon.ts'

test('the five named progressions map to the mode\'s own chords, with the mode\'s own numerals', () => {
  assert.equal(COMMON_PROGRESSIONS.length, 5)
  const c = commonProgression(1, 'major:0', 'I-V-vi-IV')
  assert.deepEqual(c.map((x) => x.name), ['C', 'G', 'Am', 'F'])
  assert.deepEqual(c.map((x) => x.roman), ['I', 'V', 'vi', 'IV'])
  const ii = commonProgression(1, 'major:0', 'ii-V-I')
  assert.deepEqual(ii.map((x) => x.name), ['Dm', 'G', 'C'])
  // a Dorian key: the tonic is minor, so I is i, and the iv is major
  const dorian = commonProgression(2, 'major:1', 'I-IV-V-I')
  assert.equal(dorian[0]!.name, 'C#m')
  assert.equal(dorian[0]!.roman, 'i')
  assert.deepEqual(commonProgression(1, 'major:0', 'nope'), [])
})

test('next-chord ideas: the mode\'s triads then the borrowed five, without the chord just used', () => {
  const ideas = nextChordIdeas(1, 'major:0', 'C')
  assert.ok(ideas.length >= 10)
  assert.ok(ideas.every((idea) => idea.name !== 'C'))
  assert.equal(ideas[0]!.name, 'Dm')
  assert.equal(ideas[0]!.label, 'ii Dm')
  assert.ok(ideas.some((idea) => idea.borrowed && idea.name === 'Fm'))
  assert.ok(ideas.some((idea) => !idea.borrowed && idea.name === 'G'))
  // the ideas' chords are distinct
  assert.equal(new Set(ideas.map((idea) => idea.name)).size, ideas.length)
  // the borrowed names include the naive duplicates (G# = Ab in Aeolian) only once in the list
  const aeolian = nextChordIdeas(1, 'major:5', 'Cm')
  assert.equal(new Set(aeolian.map((idea) => idea.name)).size, aeolian.length)
})
