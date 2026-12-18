/** The Hook lab from ACRYL Composer: a lyric's syllables become a rhythm, the rhythm a contour, deterministically. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOOK_LAB_CONTOURS, HOOK_LAB_RHYTHMS, HOOK_TAKES, hookMidis, makeLyricHook, rhythmSlots, seededRandom, syllablesOf } from '../plugins/daw-tools/hooks.ts'
import { sketch } from '../plugins/daw-tools/sketch.ts'

test('syllables count vowel groups, with a silent final e except -le / -ee', () => {
  assert.equal(syllablesOf('hello world'), 3)
  assert.equal(syllablesOf('make it through the night'), 5)
  assert.equal(syllablesOf('little'), 2)
  assert.equal(syllablesOf('see'), 1)
  assert.equal(syllablesOf(''), 0)
})

test('rhythm slots repeat the skeleton and cut to the syllable count', () => {
  const slots = rhythmSlots(HOOK_LAB_RHYTHMS[0]!, 2, 5)
  assert.equal(slots.length, 5)
  assert.deepEqual(slots.map((s) => s.start), [0, 0.5, 1, 1.5, 2])
  // the last note holds to the end of the phrase
  assert.equal(slots[4]!.duration, 6)
})

test('a lyric hook has one note per syllable, monophonic, deterministic from lyric and seed', () => {
  const built = sketch({ hook: true, lyric: 'hello world', bars: 2, bpm: 120 })
  assert.equal(built.hook, true)
  assert.equal(built.lyric, 'hello world')
  assert.equal(built.syllables, 3)
  assert.equal(built.takes, 4)
  assert.equal(built.seed, 1)
  assert.equal(built.rhythm, 'straight')
  const hook = built.lanes.find((l) => l.name === 'Hook')!
  assert.equal(hook.notes.length, 3)
  const again = sketch({ hook: true, lyric: 'hello world', bars: 2, bpm: 120 })
  assert.deepEqual(hook.notes, again.lanes.find((l) => l.name === 'Hook')!.notes)
  for (let i = 0; i + 1 < hook.notes.length; i += 1) assert.ok(hook.notes[i]!.startSec + hook.notes[i]!.durationSec <= hook.notes[i + 1]!.startSec + 1e-9)
  assert.ok(hook.notes.every((n) => n.startSec >= 0 && n.startSec < built.seconds))
})

test('four takes: a contour, a skeleton and a seed each, every take reproducible', () => {
  assert.equal(HOOK_TAKES.length, 4)
  const contourIds: Record<string, string> = { arch: 'arch', rise: 'rising', fall: 'falling', wave: 'wave' }
  const seen = new Set<string>()
  for (const take of HOOK_TAKES) {
    const a = sketch({ hook: true, lyric: 'hello world', bars: 2, take: take.take })
    const b = sketch({ hook: true, lyric: 'hello world', bars: 2, take: take.take })
    assert.equal(a.take, take.take)
    assert.equal(a.contour, contourIds[take.contour])
    assert.equal(a.rhythm, take.rhythm)
    assert.equal(a.seed, take.seed)
    assert.deepEqual(a.lanes, b.lanes)
    seen.add(`${a.contour}|${a.rhythm}`)
  }
  assert.equal(seen.size, 4)
  // an explicit contour without a take is respected
  assert.equal(sketch({ hook: true, lyric: 'hello world', bars: 2, contour: 'falling', rhythm: 'quarters' }).contour, 'falling')
})

test('strong beats land on the bar’s chord tones and notes stay in the scale', () => {
  // A flat contour aims at degree 2, a chord tone: every strong beat of a quarter-note skeleton lands on it.
  const flat = { id: 'flat', shape: () => 0.4 }
  const lab = makeLyricHook({
    seed: 1, count: 4, bars: 1, scaleSize: 7, rhythm: HOOK_LAB_RHYTHMS.find((r) => r.id === 'quarters')!, contour: flat,
    chordTonesForBar: () => [0, 2, 4, 6],
  })
  assert.deepEqual(lab.notes.map((n) => n.degree), [0, 2, 2, 2])
  assert.ok(lab.notes.every((n) => n.degree >= 0 && n.degree <= 6))
  // With the arch contour, every strong-beat note is a chord tone or at most a fourth away from the one before.
  const arch = makeLyricHook({ seed: 1, count: 8, bars: 2, scaleSize: 7, rhythm: HOOK_LAB_RHYTHMS[0]!, contour: HOOK_LAB_CONTOURS[0]!, chordTonesForBar: () => [0, 2, 4, 6] })
  let previous = 0
  for (const note of arch.notes) {
    assert.ok(Math.abs(note.degree - previous) <= 3 || Math.abs(note.start % 1) >= 0.01)
    assert.ok(note.degree >= 0 && note.degree <= 6)
    previous = note.degree
  }
})

test('the deterministic random, the MIDI ladder, and the quarters / long-short cells', () => {
  const r1 = seededRandom(42)
  const r2 = seededRandom(42)
  assert.equal(r1(), r2())
  assert.notEqual(seededRandom(42)(), seededRandom(43)())
  // C major offsets [0,2,4,5,7,9,11] at octave 5: degree 0 is C5 (72), degree 7 is C6 (84)
  assert.deepEqual(hookMidis([{ degree: 0, start: 0, duration: 1 }, { degree: 7, start: 1, duration: 1 }], [0, 2, 4, 5, 7, 9, 11], 1, 5), [72, 84])
  for (const rhythm of ['quarters', 'long-short'] as const) {
    const built = sketch({ hook: true, bars: 1, rhythm, contour: 'flat' })
    assert.equal(built.rhythm, rhythm)
    assert.ok(built.lanes.find((l) => l.name === 'Hook')!.notes.length > 0)
  }
})
