import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyze } from '../plugins/harmony/engine.ts'

test('a chord is named, numbered, familied and placed in the key', () => {
  const analysis = analyze('Cmaj7', 1, 'major')
  assert.equal(analysis?.family, 'major seventh')
  assert.equal(analysis?.complexity, 4)
  assert.equal(analysis?.roman, 'I')
  assert.equal(analysis?.inKey, true)
  assert.deepEqual(analysis?.numbers, [1, 5, 8, 12])
})

test('the roman numeral follows the mode and the minor gets lower case', () => {
  assert.equal(analyze('Dm7', 1, 'major')?.roman, 'ii')
  assert.equal(analyze('G7', 1, 'major')?.roman, 'V')
  assert.equal(analyze('Am7', 1, 'major')?.roman, 'vi')
  assert.equal(analyze('Fmaj7', 10, 'minor')?.roman, 'VI')
})

test('a chord outside the key is marked non-diatonic, with its complexity', () => {
  const analysis = analyze('Bb7', 1, 'major')
  assert.equal(analysis?.inKey, false)
  assert.equal(analysis?.roman, 'non-diatonic')
  assert.equal(analysis?.complexity, 4)
})

test('an unknown symbol is null, not a guess', () => {
  assert.equal(analyze('???'), null)
  assert.equal(analyze(''), null)
})
