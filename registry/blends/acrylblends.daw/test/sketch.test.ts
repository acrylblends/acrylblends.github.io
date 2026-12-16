/** The sketch is pure: one sentence in, a timeline project out, with no engine and no model. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordNotes, chordNotesInScale, progressionLabel, readBrief, sketch } from '../plugins/daw-tools/sketch.ts'

test('a chord on a degree is the mode’s own thirds, stacked', () => {
  // C major on the tonic: C E G B
  assert.deepEqual(chordNotes(1, 'major', 1), [60, 64, 67, 71])
  // A minor on the tonic: A C E G. Octave 4 starts at C4, so A in it is 69 (A4).
  assert.deepEqual(chordNotes(10, 'minor', 1), [69, 72, 76, 79])
  // The sixth degree of C major: A C E G, an octave up where the stack leaves the scale
  assert.deepEqual(chordNotes(1, 'major', 6), [69, 72, 76, 79])
})

test('the numerals follow the third: upper for major, lower for minor', () => {
  assert.equal(progressionLabel('minor', [1, 6, 3, 7]), 'i–VI–III–VII')
  assert.equal(progressionLabel('major', [1, 5, 6, 4]), 'I–V–vi–IV')
})

test('a brief picks the mood; nothing it says falls back to the defaults', () => {
  assert.deepEqual(readBrief('a dark 8-bar intro'), { mode: 'minor', bpm: 84 })
  assert.deepEqual(readBrief('bright chorus at 128'), { mode: 'major', bpm: 120 })
  assert.deepEqual(readBrief('something for a training montage'), { mode: 'minor', bpm: 100 })
  assert.deepEqual(readBrief(undefined), { mode: 'minor', bpm: 100 })
})

test('a sketch is a project: three lanes, a loop over the whole thing, one clip each', () => {
  const built = sketch({ brief: 'dark 8-bar intro', root: 4 })
  assert.equal(built.bpm, 84)
  assert.equal(built.bars, 8)
  assert.equal(built.mode, 'minor')
  assert.equal(built.root, 4)
  assert.equal(built.seconds, (60 / 84) * 4 * 8)
  assert.equal(built.lanes.length, 3)
  assert.deepEqual(built.lanes.map((lane) => lane.name), ['Chords', 'Bass', 'Melody'])
  assert.equal(built.progressionLabel, 'i–VI–III–VII')

  const project = built.project as {
    lanes: Array<{ clips: Array<{ type: string; trimEnd: number; notes: unknown[] }>; name: string }>
    loopRegion: { start: number; end: number; enabled: boolean }
    bpm: number
  }
  assert.equal(project.bpm, 84)
  assert.equal(project.lanes.length, 3)
  assert.deepEqual(project.loopRegion, { start: 0, end: built.seconds, enabled: true })
  for (const lane of project.lanes) {
    assert.equal(lane.clips.length, 1)
    assert.equal(lane.clips[0]!.type, 'midi')
    assert.equal(lane.clips[0]!.trimEnd, built.seconds)
    assert.ok(lane.clips[0]!.notes.length > 0, `${lane.name} has notes`)
  }
  // Every note is inside the clip: the editor trims by that, and a note past the end never sounds.
  for (const lane of built.lanes)
    for (const note of lane.notes) {
      assert.ok(note.startSec >= 0 && note.startSec < built.seconds, `${lane.name} ${note.startSec}`)
      assert.ok(note.durationSec > 0)
      assert.ok(note.note >= 0 && note.note <= 127)
    }
})

test('the numbers the caller gives win over the words', () => {
  const built = sketch({ brief: 'dark and slow', root: 12, mode: 'major', bpm: 140, bars: 4 })
  assert.equal(built.root, 12)
  assert.equal(built.mode, 'major')
  assert.equal(built.bpm, 140)
  assert.equal(built.bars, 4)
  assert.equal(built.seconds, (60 / 140) * 4 * 4)
})

test('the harmony engine names the bars and knows more scales than major and minor', () => {
  const minor = sketch({ brief: 'intro', root: 2, mode: 'minor', bars: 4 })
  assert.deepEqual(minor.chordNames.slice(0, 4), ['C#m7', 'Amaj7', 'Emaj7', 'B7'])
  assert.equal(minor.scale.id, 'major:5')
  const dorian = sketch({ brief: 'dreamy', root: 2, scale: 'major:1', bars: 4 })
  assert.equal(dorian.scale.name, 'Dorian')
  assert.equal(dorian.chordNames[0], 'C#m7')
  assert.equal(dorian.chordNames[1], 'A#m7b5')
  // The same chord on the same degree, written through the engine, has the same notes either way.
  assert.deepEqual(chordNotesInScale('major:5', 2, 1), chordNotes(2, 'minor', 1))
  assert.deepEqual(chordNotesInScale('major:0', 1, 5, 4, false), chordNotes(1, 'major', 5, 4, false))
})
