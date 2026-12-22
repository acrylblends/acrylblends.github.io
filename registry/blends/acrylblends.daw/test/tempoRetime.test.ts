/** Moving an arrangement onto the new tempo map's bars: beats from the old map, seconds from the new one. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beatsToSeconds, secondsToBeats } from '../frontend/src/utils/tempoMap.ts'
import { retimeForTempoMap } from '../frontend/src/utils/tempoRetime.ts'

test('beatsToSeconds is the inverse of secondsToBeats', () => {
  const map = [{ bar: 2, bpm: 60 }]
  assert.equal(beatsToSeconds(120, map, 0), 0)
  assert.equal(beatsToSeconds(120, map, 4), 2)
  assert.equal(beatsToSeconds(120, map, 8), 4)
  assert.equal(beatsToSeconds(120, map, 12), 8)
  assert.equal(beatsToSeconds(120, map, 20), 16)
  for (const beats of [0, 1, 7, 8, 9, 16, 40]) {
    const s = beatsToSeconds(120, map, beats)
    assert.ok(Math.abs(secondsToBeats(120, map, s) - beats) < 1e-9, `round trip ${beats}`)
  }
})

test('clips, notes, sections and the loop keep their bars under a tempo change at bar 2 (120 → 60)', () => {
  const project = {
    bpm: 120,
    lanes: [
      { clips: [
        { type: 'midi', timelineStart: 0, trimStart: 0, trimEnd: 10, notes: [{ note: 60, startSec: 6, durationSec: 1 }, { note: 64, startSec: 0, durationSec: 0.5 }] },
        { type: 'audio', timelineStart: 6, trimStart: 0, trimEnd: 2 },
      ] },
    ],
    sections: [{ startSec: 4, endSec: 6 }],
    loopRegion: { start: 2, end: 8, enabled: true },
  }
  const { project: next, moved } = retimeForTempoMap(project, [{ bar: 2, bpm: 60 }])
  const midi = next.lanes[0]!.clips[0]!
  const audio = next.lanes[0]!.clips[1]!
  // the 10 s MIDI clip (bar 0 to bar 5) now runs 16 s; the note at 6 s (bar 3) moves to 8 s and lasts 2 s
  assert.equal(midi.timelineStart, 0)
  assert.equal(midi.trimEnd, 16)
  assert.deepEqual(midi.notes, [{ note: 60, startSec: 8, durationSec: 2 }, { note: 64, startSec: 0, durationSec: 0.5 }])
  // the audio clip keeps its length (2 s), it only moves
  assert.equal(audio.timelineStart, 8)
  assert.equal(audio.trimEnd, 2)
  assert.deepEqual(next.sections, [{ startSec: 4, endSec: 8 }])
  // the loop ended at 8 s = bar 4 at 120; under the map bar 4 starts at 4 + 2×4 = 12 s
  assert.deepEqual(next.loopRegion, { start: 2, end: 12, enabled: true })
  assert.deepEqual(next.tempoMap, [{ bar: 2, bpm: 60 }])
  assert.deepEqual(moved, { midiClips: 1, audioClips: 1, notes: 2, sections: 1 })
  // the original is untouched
  assert.equal(project.lanes[0]!.clips[0]!.trimEnd, 10)
  assert.equal(project.lanes[0]!.clips[0]!.notes![0]!.startSec, 6)
})

test('without a map before, nothing moves until the first change; removing a change brings the bars back', () => {
  const project = { bpm: 100, lanes: [{ clips: [{ type: 'midi', timelineStart: 2, trimStart: 0, trimEnd: 4, notes: [{ startSec: 0, durationSec: 1 }] }] }] }
  const added = retimeForTempoMap(project, [{ bar: 4, bpm: 50 }])
  // bars 0-3 at 100: bar 4 starts at 9.6 s, so the clip at 2 s stays
  assert.equal(added.project.lanes[0]!.clips[0]!.timelineStart, 2)
  const back = retimeForTempoMap(added.project, [])
  assert.equal(back.project.lanes[0]!.clips[0]!.timelineStart, 2)
  assert.deepEqual(back.project.tempoMap, [])
})
