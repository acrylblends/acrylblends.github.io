/** Our own chord & progression pack: qualities × 12 roots, and the progressions of the seven modes. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PACK_MODES, chordPack, progressionCount, progressionPack, KEY_NAMES } from '../frontend/src/utils/harmonyPack.ts'

test('the chord pack is every quality on every root, searchable, and the seven modes are there', () => {
  assert.equal(KEY_NAMES.length, 12)
  assert.deepEqual(PACK_MODES.map((m) => m.name), ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'])
  const all = chordPack()
  assert.equal(all.length, 12 * 22)
  assert.equal(new Set(all.map((c) => c.name)).size, all.length, 'names are unique')
  const cs = chordPack(2)
  assert.equal(cs.length, 22)
  const m7 = cs.find((c) => c.quality === 'm7')!
  assert.equal(m7.name, 'C#m7')
  assert.deepEqual(m7.numbers, [2, 5, 9, 12])
  assert.deepEqual(m7.relative, [1, 4, 8, 11])
  // search by name and by numbers
  assert.ok(chordPack(undefined, 'maj7').every((c) => c.name.toLowerCase().includes('maj7')))
  assert.ok(chordPack(1, '1 5 8').some((c) => c.name === 'C'))
})

test('the progression pack: 7^3 from the tonic, 7^4 in all, per key and mode', () => {
  assert.equal(progressionCount(4, true), 343)
  assert.equal(progressionCount(4, false), 2401)
  assert.equal(progressionCount(3, true), 49)
  const pack = progressionPack(1, 'major:0', { bars: 4, limit: 1000 })
  assert.equal(pack.total, 343)
  assert.ok(pack.items.every((p) => p.romans.length === 4 && p.romans[0] === 'I'))
  assert.ok(pack.items.every((p) => p.names.every((n) => n.length > 0)))
  // the curated order: cadences (ending on I or V) first
  assert.equal(pack.items[0]!.cadence, true)
  // a mode uses its own chords: C# Dorian's first chord is C#m
  const dorian = progressionPack(2, 'major:1', { bars: 3, limit: 5 })
  assert.equal(dorian.items[0]!.names[0], 'C#m')
  assert.equal(dorian.total, 49)
  // the query filters by numerals or names
  const wanted = progressionPack(1, 'major:0', { bars: 4, query: 'vi IV V', limit: 20 })
  assert.ok(wanted.items.length > 0)
  const norm = (text: string): string => text.toLowerCase().replace(/[\s|,·/\\-]+/g, '')
  assert.ok(wanted.items.every((p) => norm(`${p.romans.join(' ')} ${p.names.join(' ')}`).includes('viivv')))
})
