import assert from 'node:assert/strict'
import { test } from 'node:test'
import { editProgression, emptyDocument, parse, serialize, update } from '../plugins/composer/document.js'

test('an empty document carries every field with sane defaults', () => {
  const doc = emptyDocument()
  assert.equal(doc.key.root, 1)
  assert.equal(doc.key.mode, 'major')
  assert.equal(doc.bpm, 100)
  assert.deepEqual(doc.progression, [])
  assert.equal(doc.chart, '')
  assert.deepEqual(doc.melody, [])
})

test('a document round-trips through JSON and comes back equal', () => {
  const doc = update(emptyDocument(), { bpm: 132, style: 'drive', key: { root: 6, mode: 'minor', scaleId: 'harmonicMinor:0' }, chart: '[A] | Cmaj7 |' })
  assert.deepEqual(parse(serialize(doc)), doc)
  assert.equal(parse(serialize(doc)).key.root, 6)
})

test('unknown and corrupt input falls back instead of throwing', () => {
  assert.deepEqual(parse('not json'), emptyDocument())
  assert.deepEqual(parse(null), emptyDocument())
  assert.deepEqual(parse({ bpm: 'x', key: { root: 99, mode: 'nope' } }), { ...emptyDocument(), key: { ...emptyDocument().key, root: 12 } })
  assert.equal(update(emptyDocument(), { bpm: 999 }).bpm, 200)
  assert.equal(update(emptyDocument(), { transpose: -50 }).transpose, -12)
})

test('an old chart object is dropped to the text field, not carried as garbage', () => {
  const old = parse({ chart: { sections: [] }, version: 1, progression: [{ numbers: [1, 5, 8, 12] }, { bogus: true }] })
  assert.equal(old.chart, '')
  assert.equal(old.progression.length, 1, 'only a progression with numbers survives')
  assert.equal(old.version, 2)
})

test('progression edits add, remove, move and replace', () => {
  let doc = update(emptyDocument(), {})
  doc = editProgression(doc, { type: 'add', chord: { numbers: [1, 5, 8, 12] } })
  doc = editProgression(doc, { type: 'add', chord: { numbers: [3, 6, 10, 1] } })
  doc = editProgression(doc, { type: 'move', from: 0, to: 1 })
  assert.deepEqual(doc.progression.map((c) => c.numbers[0]), [3, 1])
  doc = editProgression(doc, { type: 'replace', index: 0, chord: { numbers: [8, 12, 3, 6] } })
  assert.equal(doc.progression[0]?.numbers[0], 8)
  doc = editProgression(doc, { type: 'remove', index: 1 })
  assert.equal(doc.progression.length, 1)
})
