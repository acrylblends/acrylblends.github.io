/** Quantize is pure: a grid, a strength, notes in and notes out. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { notesOffGrid, quantizeNotes } from '../frontend/src/audio/quantize.ts'

test('a note lands on the nearest step and keeps its shape', () => {
  const notes = [{ note: 60, startSec: 0.34, durationSec: 0.26 }, { note: 64, startSec: 0.5, durationSec: 0.25 }]
  const out = quantizeNotes(notes, 0.25)
  assert.deepEqual(out.map((n) => n.startSec), [0.25, 0.5])
  assert.deepEqual(out.map((n) => n.durationSec), [0.25, 0.25])
  assert.deepEqual(out.map((n) => n.note), [60, 64])
})

test('strength moves a note only part of the way', () => {
  const [half] = quantizeNotes([{ note: 60, startSec: 0.375, durationSec: 0.25 }], 0.25, 0.5)
  assert.ok(half && Math.abs(half.startSec - 0.4375) < 1e-9)
})

test('nothing is quantized when there is no grid, and off-grid notes are counted', () => {
  const notes = [{ note: 60, startSec: 0.34, durationSec: 0.2 }]
  assert.deepEqual(quantizeNotes(notes, 0), notes)
  assert.equal(notesOffGrid(notes, 0.25), 1)
  assert.equal(notesOffGrid([{ note: 60, startSec: 0.5, durationSec: 0.2 }], 0.25), 0)
})
