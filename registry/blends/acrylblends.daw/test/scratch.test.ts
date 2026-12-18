/** The melody scratchpad: eight keys, the 1/8 grid, and a note that never lasts less than one cell. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCRATCH_KEYS, scratchEnd, scratchNote, scratchStart, scratchStep } from '../frontend/src/utils/scratch.ts'

test('A S D F G H J K are C major from middle C, one key per scale degree', () => {
  assert.deepEqual(Object.keys(SCRATCH_KEYS), ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k'])
  assert.deepEqual(Object.values(SCRATCH_KEYS), [60, 62, 64, 65, 67, 69, 71, 72])
})

test('the 1/8 grid at 120 BPM is a quarter second', () => {
  assert.equal(scratchStep(120), 0.25)
  assert.ok(Math.abs(scratchStep(90) - 1 / 3) < 1e-9)
  assert.equal(scratchStep(0), 0.25, 'a bad tempo falls back to 120')
})

test('a note starts on the grid cell the playhead is in and lasts at least one cell', () => {
  const step = 0.25
  assert.equal(scratchStart(0.3, step), 0.25)
  assert.equal(scratchStart(0.49, step), 0.25)
  assert.equal(scratchStart(0.5, step), 0.5)
  assert.equal(scratchEnd(0.26, step), 0.5)
  assert.equal(scratchEnd(0.5, step), 0.5)
  assert.deepEqual(scratchNote(62, 0.3, 0.32, step), { note: 62, startSec: 0.25, durationSec: 0.25, velocity: 90, channel: 1 })
  assert.deepEqual(scratchNote(64, 0.26, 0.72, step), { note: 64, startSec: 0.25, durationSec: 0.5, velocity: 90, channel: 1 })
  assert.equal(scratchNote(60, -1, -1, step).startSec, 0)
})
