/** The rhythm-section styles ported from ACRYL Composer: bars, fills, and the chart/sketch that use them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BACKING_DRUM, BACKING_STYLES, backingStyleById, barEvents, sectionEvents } from '../frontend/src/utils/backingStyles.ts'
import { sketch } from '../plugins/daw-tools/sketch.ts'
import { chartToTimeline } from '../frontend/src/utils/chartTimeline.ts'

test('four styles; pop is kick 0/2, snare 1/3, eighths on the hat; a fill comes every fourth bar', () => {
  assert.deepEqual(BACKING_STYLES.map((s) => s.id), ['block', 'pop', 'ballad', 'drive'])
  assert.equal(backingStyleById('nope').id, 'block')
  const pop = backingStyleById('pop')
  assert.deepEqual(pop.kick, [0, 2])
  assert.deepEqual(pop.snare, [1, 3])
  assert.equal(pop.hat.length, 7)
  assert.equal(pop.bass.length, 2)
  assert.equal(pop.comp.length, 3)
  assert.deepEqual(barEvents(pop, 0).kick, [0, 2])
  assert.deepEqual(barEvents(pop, 3).kick, [0, 2, 3.5])
  assert.deepEqual(barEvents(pop, 3).snare, [1, 3, 3.75])
  assert.deepEqual(BACKING_DRUM, { kick: 36, snare: 38, hat: 42 })
  const events = sectionEvents(pop, 4)
  assert.equal(events.filter((e) => e.role === 'kick').length, 2 * 3 + 3)
  assert.equal(events.filter((e) => e.role === 'comp').length, 3 * 4)
})

test('daw_sketch with a style gains a Drums lane on channel 10, and block is the plain pad', () => {
  const plain = sketch({ bars: 4 })
  assert.equal(plain.lanes.length, 3)
  assert.equal(plain.style, undefined)
  const pop = sketch({ bars: 4, bpm: 120, root: 1, mode: 'major', style: 'pop' })
  assert.equal(pop.style, 'pop')
  assert.deepEqual(pop.lanes.map((l) => l.name), ['Chords', 'Bass', 'Drums', 'Melody'])
  const drums = pop.lanes.find((l) => l.name === 'Drums')!.notes
  assert.ok(drums.every((n) => n.channel === 10))
  assert.ok(drums.some((n) => n.note === 36))
  assert.ok(drums.some((n) => n.note === 38))
  assert.ok(drums.some((n) => n.note === 42))
  // the fill in bar 4 (index 3): a kick on beat 3.5 and a snare on 3.75 — 1.75 s and 1.875 s into a 2 s bar
  const bar3 = drums.filter((n) => n.startSec >= 6 - 1e-9 && n.startSec < 8 - 1e-9)
  assert.ok(bar3.some((n) => n.note === 36 && Math.abs(n.startSec - 7.75) < 1e-9))
  assert.ok(bar3.some((n) => n.note === 38 && Math.abs(n.startSec - 7.875) < 1e-9))
})

test('a chart with a backing style fills the chord, bass and drum lanes; block leaves them empty', () => {
  const chart = {
    sections: [{ label: 'A', bars: [
      { text: 'C', chords: [{ symbol: 'C', numbers: [1, 5, 8] }] },
      { text: 'C', chords: [{ symbol: 'C', numbers: [1, 5, 8] }] },
      { text: 'C', chords: [{ symbol: 'C', numbers: [1, 5, 8] }] },
      { text: 'C', chords: [{ symbol: 'C', numbers: [1, 5, 8] }] },
    ] }],
  }
  const block = chartToTimeline(chart, 120)
  assert.equal(block.bass.length, 0)
  assert.equal(block.drums.length, 0)
  assert.equal(block.notes.length, 12)
  const pop = chartToTimeline(chart, 120, 4, 'pop')
  // comp: 3 events a bar × 3 chord notes × 4 bars
  assert.equal(pop.notes.length, 36)
  assert.ok(Math.abs(pop.notes[0]!.durationSec - 1.4 * 0.5 * 0.95) < 1e-9)
  // bass: 2 a bar, root at the start and a fifth on beat 2
  assert.equal(pop.bass.length, 8)
  assert.equal(pop.bass[0]!.note, 48)
  assert.equal(pop.bass[1]!.note, 55)
  assert.ok(Math.abs(pop.bass[1]!.startSec - 1) < 1e-9)
  // drums: 11 a bar + 2 for the fill on the fourth
  assert.equal(pop.drums.length, 46)
  assert.ok(pop.drums.every((n) => n.channel === 10))
  assert.equal(pop.drums.filter((n) => n.note === 36).length, 2 * 3 + 3)
  assert.equal(pop.drums.filter((n) => n.note === 42).length, 7 * 4)
  assert.ok(pop.drums.some((n) => n.note === 36 && Math.abs(n.startSec - 7.75) < 1e-9))
})
