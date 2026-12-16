/** The piano-roll edits: add, move, resize, remove — snapped, clamped and non-mutating. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addNote, moveNote, noteAtPoint, removeNote, resizeNote } from '../frontend/src/audio/midiEdit.ts'

const step = 0.25
const notes = [{ note: 60, startSec: 0, durationSec: 0.5, velocity: 80, channel: 1 }] as const

test('a new note snaps to the grid and starts at or after zero', () => {
  const out = addNote(notes, 63.6, -0.1, step)
  assert.equal(out.length, 2)
  assert.equal(out[1]!.note, 64)
  assert.equal(out[1]!.startSec, 0)
  assert.equal(out[1]!.durationSec, step)
  const past = addNote(notes, 100, 0.7, step)
  assert.equal(past[1]!.note, 100)
  assert.equal(past[1]!.startSec, 0.75)
})

test('moving a note changes its pitch and start, within the MIDI range', () => {
  const up = moveNote(notes, 0, 0.6, 62, step)
  assert.equal(up[0]!.startSec, 0.5)
  assert.equal(up[0]!.note, 62)
  assert.equal(notes[0]!.startSec, 0, 'the input is untouched')
  assert.equal(moveNote(notes, 0, 0, 200, step)[0]!.note, 127)
  assert.equal(moveNote(notes, 0, -3, -5, step)[0]!.note, 0)
  assert.equal(moveNote(notes, 0, -3, 60, step)[0]!.startSec, 0)
  assert.equal(moveNote(notes, 9, 1, 60, step)[0]!.startSec, 0)
})

test('resizing keeps at least one step; removing drops exactly that note', () => {
  assert.equal(resizeNote(notes, 0, 0.9, step)[0]!.durationSec, 1)
  assert.equal(resizeNote(notes, 0, 0.01, step)[0]!.durationSec, step)
  assert.equal(removeNote([...notes, { note: 62, startSec: 1, durationSec: 0.25 }], 0).length, 1)
  assert.equal(removeNote(notes, 0).length, 0)
})

test('a point finds the note under it', () => {
  assert.equal(noteAtPoint(notes, 60, 0.2), 0)
  assert.equal(noteAtPoint(notes, 60, 0.6), -1)
  assert.equal(noteAtPoint(notes, 61, 0.2), -1)
})
