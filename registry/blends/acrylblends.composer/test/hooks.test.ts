import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CONTOURS, RHYTHMS, makeHook, rhythmSlots, syllables, toMidi, variations } from '../plugins/composer/hooks.js'

test('syllables are vowel groups, at least one per word', () => {
  assert.equal(syllables('hello world'), 3)
  assert.equal(syllables('never gonna give you up'), 7)
  assert.equal(syllables(''), 0)
  assert.equal(syllables('rhythm'), 1)
})

test('a rhythm skeleton repeats bar by bar and is cut to the syllables', () => {
  const slots = rhythmSlots(RHYTHMS[0], 2, 10)
  assert.equal(slots.length, 10)
  assert.equal(slots[0]?.start, 0)
  assert.ok(slots.every((slot) => slot.duration > 0))
})

test('a hook is deterministic and stays in the scale', () => {
  const a = makeHook({ seed: 42, count: 8, bars: 2, scaleSize: 7 })
  const b = makeHook({ seed: 42, count: 8, bars: 2, scaleSize: 7 })
  assert.deepEqual(a, b)
  assert.equal(a.notes.length, 8)
  for (const note of a.notes) assert.ok(note.degree >= 0 && note.degree <= 6)
  assert.equal(a.notes[0]?.degree, 0)
  const c = makeHook({ seed: 43, count: 8, bars: 2 })
  assert.notDeepEqual(a.notes, c.notes)
})

test('three variations, each labelled, and MIDI notes from degrees', () => {
  const takes = variations({ count: 6, bars: 2 })
  assert.equal(takes.length, CONTOURS.length)
  assert.ok(takes.every((take) => take.notes.length === 6 && take.label.length > 0))
  const midi = toMidi(takes[0].notes, [1, 3, 5, 6, 8, 10, 12])
  assert.equal(midi[0]?.midi, 72)
  for (const note of midi) assert.ok(note.midi >= 60 && note.midi <= 96)
})
