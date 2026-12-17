/** The sketch is pure: one sentence in, a timeline project out, with no engine and no model. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOOK_RHYTHM_CELLS, chordNotes, chordNotesInScale, progressionLabel, readBrief, sketch, type Sketch } from '../plugins/daw-tools/sketch.ts'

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

/** The Hook lane and the ladder index of each note in its bar (the chord tones of that bar, in order). */
function hookLadderIndices(built: Sketch): number[][] {
  const lane = built.lanes.find((l) => l.name === 'Hook')
  assert.ok(lane, 'a Hook lane')
  const barSec = (60 / built.bpm) * 4
  const indices: number[][] = []
  for (let bar = 0; bar < built.bars; bar += 1) {
    const degree = built.progression[bar]!
    const ladder = chordNotesInScale(built.scale.id, built.root, degree, 5, true)
    const inBar = lane.notes.filter((n) => n.startSec >= bar * barSec - 1e-9 && n.startSec < (bar + 1) * barSec - 1e-9)
    indices.push(inBar.map((n) => ladder.indexOf(n.note)))
  }
  return indices
}

test('hook mode writes a monophonic, rhythm-locked Hook lane and leaves the bed underneath', () => {
  const built = sketch({ brief: 'bright hook', bars: 8, bpm: 120, root: 1, mode: 'major', hook: true, contour: 'flat', motif: 'aaab', rhythm: 'straight' })
  assert.equal(built.hook, true)
  assert.equal(built.contour, 'flat')
  assert.equal(built.motif, 'aaab')
  assert.equal(built.rhythm, 'straight')
  assert.deepEqual(built.motifPlan, ['A', 'A', 'A', 'B', 'A', 'A', 'A', 'B'])
  assert.deepEqual(built.lanes.map((l) => l.name), ['Chords', 'Bass', 'Hook'])

  const hook = built.lanes[2]!.notes
  const barSec = (60 / built.bpm) * 4
  const beatSec = 60 / built.bpm
  // every bar locks to the same cell
  for (let bar = 0; bar < built.bars; bar += 1) {
    const onsets = hook
      .filter((n) => n.startSec >= bar * barSec - 1e-9 && n.startSec < (bar + 1) * barSec - 1e-9)
      .map((n) => (n.startSec - bar * barSec) / beatSec)
    assert.deepEqual(onsets, [...HOOK_RHYTHM_CELLS.straight])
  }
  // monophonic: each note ends before the next starts, and all are chord tones of their bar
  for (let i = 0; i + 1 < hook.length; i += 1) assert.ok(hook[i]!.startSec + hook[i]!.durationSec <= hook[i + 1]!.startSec + 1e-9)
  for (const bar of hookLadderIndices(built)) for (const index of bar) assert.ok(index >= 0, 'hook notes are chord tones')
  assert.ok(hook.every((n) => n.channel === 1))
})

test('the hook is deterministic: the same input writes the same notes', () => {
  const input = { brief: 'dark hook', bars: 8, root: 2, mode: 'minor' as const, bpm: 90, hook: true, contour: 'arch' as const, motif: 'abab' as const, rhythm: 'dotted' as const }
  const first = sketch(input)
  const second = sketch(input)
  assert.deepEqual(first.lanes, second.lanes)
  assert.deepEqual(first.motifPlan, second.motifPlan)
})

test('the motif letters repeat and vary: A A A B is three statements and a changed fourth', () => {
  const built = sketch({ bars: 4, mode: 'minor', root: 1, hook: true, contour: 'flat', motif: 'aaab', rhythm: 'straight' })
  const [a, b, c, d] = hookLadderIndices(built)
  assert.deepEqual(a, b)
  assert.deepEqual(a, c)
  assert.notDeepEqual(a, d)
  const varied = sketch({ bars: 4, mode: 'minor', root: 1, hook: true, contour: 'flat', motif: 'abcd', rhythm: 'syncopated' })
  const letters = hookLadderIndices(varied)
  for (let i = 0; i < letters.length; i += 1) for (let j = i + 1; j < letters.length; j += 1) assert.notDeepEqual(letters[i], letters[j])
})

test('the contour shapes the hook across each 4-bar phrase', () => {
  const mean = (built: Sketch): number[] =>
    hookLadderIndices(built).map((bar) => bar.reduce((sum, n) => sum + n, 0) / bar.length)
  const base = { bars: 4, mode: 'minor' as const, root: 1, hook: true, motif: 'aaaa' as const, rhythm: 'straight' as const }
  const rising = mean(sketch({ ...base, contour: 'rising' }))
  const falling = mean(sketch({ ...base, contour: 'falling' }))
  const flat = mean(sketch({ ...base, contour: 'flat' }))
  for (let i = 1; i < 4; i += 1) {
    assert.ok(rising[i]! >= rising[i - 1]!, 'rising rises')
    assert.ok(falling[i]! <= falling[i - 1]!, 'falling falls')
  }
  assert.ok(rising[3]! > rising[0]!)
  assert.ok(falling[3]! < falling[0]!)
  assert.ok(flat.every((value) => value === flat[0]), 'flat stays in one register')
  // arch peaks in the middle
  const arch = mean(sketch({ ...base, contour: 'arch' }))
  assert.ok(arch[1]! >= arch[0]! && arch[2]! >= arch[3]!)
})

test('without hook mode the sketch is the plain three-lane melody and names itself a sketch', () => {
  const plain = sketch({ bars: 4 })
  assert.equal(plain.hook, false)
  assert.equal(plain.contour, undefined)
  assert.deepEqual(plain.lanes.map((l) => l.name), ['Chords', 'Bass', 'Melody'])
  assert.equal(plain.name, 'Minor sketch, 4 bars')
  assert.equal(sketch({ bars: 4, hook: true }).name, 'Minor hook, 4 bars')
})
