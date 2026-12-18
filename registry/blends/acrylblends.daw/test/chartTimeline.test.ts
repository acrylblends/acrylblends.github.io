/** A chart from the harmony engine becomes timeline sections and a chord pad. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHART_MAX_BARS, chartToTimeline } from '../frontend/src/utils/chartTimeline.ts'

const chord = (symbol: string, numbers: number[]) => ({ symbol, numbers })

test('a chart becomes sections in seconds and a chord pad; a % bar repeats the bar before', () => {
  const plan = chartToTimeline({
    sections: [
      {
        label: 'A',
        bars: [
          { text: 'C G', repeat: false, chords: [chord('C', [1, 5, 8]), chord('G', [8, 12, 3])] },
          { text: 'Am F', repeat: false, chords: [chord('Am', [10, 1, 5]), chord('F', [6, 10, 1])] },
          { text: '%', repeat: true, chords: [] },
        ],
      },
      { label: 'B', bars: [{ text: 'C', repeat: false, chords: [chord('C', [1, 5, 8])] }] },
    ],
  }, 120)
  assert.equal(plan.barSec, 2)
  assert.deepEqual(plan.sections, [
    { name: 'A', startSec: 0, endSec: 6 },
    { name: 'B', startSec: 6, endSec: 8 },
  ])
  assert.equal(plan.bars, 4)
  assert.equal(plan.endSec, 8)
  assert.equal(plan.chords, 7)
  // bar 1: C at 0 (0.95 s) and G at 1; the repeat bar has Am at 4 and F at 5
  const first = plan.notes.filter((n) => n.startSec === 0)
  assert.deepEqual(first.map((n) => n.note), [48, 52, 55])
  assert.equal(first[0]!.durationSec, 0.95)
  assert.deepEqual(plan.notes.filter((n) => n.startSec === 4).map((n) => n.note), [57, 48, 52])
  assert.deepEqual(plan.notes.filter((n) => n.startSec === 5).map((n) => n.note), [53, 57, 48])
  assert.ok(plan.notes.every((n) => n.velocity === 70 && n.channel === 1))
})

test('an empty label is named; bars before the first chord add nothing; 90 bpm scales the seconds', () => {
  const plan = chartToTimeline({
    sections: [
      { label: '', bars: [{ text: '', chords: [] }, { text: 'C', chords: [chord('C', [1])] }] },
      { label: '   ', bars: [] },
    ],
  }, 90)
  assert.equal(plan.sections.length, 1)
  assert.equal(plan.sections[0]!.name, 'Section 1')
  assert.ok(Math.abs(plan.barSec - (60 / 90) * 4) < 1e-9)
  assert.ok(Math.abs(plan.sections[0]!.endSec - 2 * plan.barSec) < 1e-9)
  assert.equal(plan.notes.length, 1)
  assert.ok(Math.abs(plan.notes[0]!.startSec - plan.barSec) < 1e-9)
})

test('chord numbers wrap onto the octave and a bad tempo falls back to 120', () => {
  const plan = chartToTimeline({ sections: [{ label: 'A', bars: [{ text: 'x', chords: [chord('x', [12, 1, 13])] }] }] }, 0)
  assert.equal(plan.barSec, 2)
  assert.deepEqual(plan.notes.map((n) => n.note), [59, 48, 48])
  assert.equal(CHART_MAX_BARS, 512)
  assert.deepEqual(chartToTimeline({}, 120), { sections: [], notes: [], bass: [], drums: [], bars: 0, barSec: 2, endSec: 0, chords: 0 })
})
