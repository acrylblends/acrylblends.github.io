/** The pure part of daw_mix / daw_section_mix: clamped faders and a section override merge. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyMixPatch, findLaneId, findSectionId, setSectionOverride } from '../plugins/daw-tools/mix.ts'

test('a lane patch sets the clamps and keeps the rest of the chain', () => {
  const before = { volume: 1, pan: 0, muted: false, solo: false, eq: { low: 2 } }
  const out = applyMixPatch(before, { volume: 5, pan: -3, muted: true, reverbSend: 0.4 })
  assert.equal(out.volume, 2)
  assert.equal(out.pan, -1)
  assert.equal(out.muted, true)
  assert.deepEqual(out.sends, { reverb: 0.4 })
  assert.deepEqual(out.eq, { low: 2 })
  assert.equal(before.volume, 1)
})

test('the master has no pan, mute or sends', () => {
  const out = applyMixPatch({ volume: 1 }, { volume: -1, pan: 1, muted: true, reverbSend: 1 }, true)
  assert.equal(out.volume, 0)
  assert.equal(out.pan, undefined)
  assert.equal(out.muted, undefined)
  assert.equal(out.sends, undefined)
})

test('a lane and a section are found by id or by name, without case', () => {
  const lanes = [{ id: 'l1', name: 'Chords' }, { id: 'l2', name: 'Bass' }]
  assert.equal(findLaneId(lanes, 'bass'), 'l2')
  assert.equal(findLaneId(lanes, 'l1'), 'l1')
  assert.equal(findLaneId(lanes, 'Drums'), null)
  const sections = [{ id: 's1', name: 'Intro' }, { id: 's2', name: 'Chorus' }]
  assert.equal(findSectionId(sections, 'chorus'), 's2')
  assert.equal(findSectionId(sections, 'Verse'), null)
})

test('a section override merges into the lane entry and leaves other lanes alone', () => {
  const overrides = { l1: { volume: 0.5 }, l2: { muted: true } }
  const out = setSectionOverride(overrides, 'l1', { volume: 1.4, muted: false })
  assert.deepEqual(out.l1, { volume: 1.4, muted: false })
  assert.deepEqual(out.l2, { muted: true })
  assert.deepEqual(overrides.l1, { volume: 0.5 })
})
