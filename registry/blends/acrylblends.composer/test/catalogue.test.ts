import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCALES, chordsOf, scaleById } from '../plugins/harmony/engine.ts'

test('the catalogue grew, and every scale is well formed', () => {
  assert.equal(SCALES.length, 92, `the catalogue should hold 92 scales, has ${SCALES.length}`)
  const ids = new Set()
  for (const scale of SCALES) {
    assert.ok(!ids.has(scale.id), `duplicate id ${scale.id}`)
    ids.add(scale.id)
    assert.equal(scale.intervals[0], 0, `${scale.id} starts on the root`)
    assert.ok(scale.intervals.every((i) => i >= 0 && i < 12), `${scale.id} stays inside the octave`)
    assert.ok(scale.intervals.length >= 5, `${scale.id} has at least five notes`)
  }
})

test('the exotic names resolve and build chords', () => {
  assert.equal(scaleById('exotic:phrygianDominant')?.name, 'Phrygian dominant')
  const chords = chordsOf(1, 'exotic:harmonicMajor', { size: 3 })
  assert.equal(chords.length, 7)
  assert.equal(chordsOf(1, 'exotic:hirajoshi', { size: 3 }).length, 5)
  assert.equal(chordsOf(1, 'exotic:lydianDominant', { size: 4 }).length, 7)
})
