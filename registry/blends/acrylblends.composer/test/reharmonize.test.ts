import assert from 'node:assert/strict'
import { test } from 'node:test'
import { substitutions } from '../plugins/composer/reharmonize.js'

test('a dominant gets a tritone sub, a ii–V and an altered colour', () => {
  const suggestions = substitutions([8, 12, 3, 6]) // G7
  const ids = suggestions.map((s) => s.id)
  assert.ok(ids.includes('tritone'))
  assert.ok(ids.includes('ii-v'))
  assert.ok(ids.includes('altered'))

  const tritone = suggestions.find((s) => s.id === 'tritone')
  assert.deepEqual(tritone?.numbers, [2, 6, 9, 12], 'Db7 is the tritone of G7')
})

test('a minor chord offers its relative major', () => {
  const suggestions = substitutions([10, 1, 5, 8]) // Am7
  const relative = suggestions.find((s) => s.id === 'relative')
  assert.deepEqual(relative?.numbers, [1, 5, 8, 12], 'Cmaj7 is the relative major')
  assert.ok(suggestions.some((s) => s.id === 'min9'))
})

test('a major chord offers its relative minor and a lydian colour', () => {
  const suggestions = substitutions([1, 5, 8, 12]) // Cmaj7
  assert.equal(suggestions.find((s) => s.id === 'relative')?.numbers[0], 10, 'Am7')
  assert.ok(suggestions.some((s) => s.id === 'maj7sharp11'))
  assert.ok(suggestions.every((s) => s.numbers.every((n) => n >= 1 && n <= 12)), 'numbers stay 1–12')
})

test('every suggestion is distinct and every chord is a real triad or seventh', () => {
  for (const chord of [[1, 5, 8, 12], [8, 12, 3, 6], [10, 1, 5, 8], [3, 7, 10, 1]]) {
    const suggestions = substitutions(chord)
    assert.ok(suggestions.length >= 2)
    assert.equal(new Set(suggestions.map((s) => s.numbers.join(','))).size, suggestions.length)
    for (const suggestion of suggestions) assert.ok(suggestion.numbers.length >= 3)
  }
  assert.deepEqual(substitutions([1, 5]), [], 'two notes are not a chord')
})
