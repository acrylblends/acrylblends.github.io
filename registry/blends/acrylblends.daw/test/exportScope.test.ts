/** Export scope: a lane export, or a section turned into its own project. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scopeProject } from '../frontend/src/utils/exportScope.ts'

const project = {
  bpm: 120,
  lanes: [
    { id: 'a', name: 'Chords', settings: { volume: 1 }, clips: [{ id: 'c1', type: 'midi', timelineStart: 0, trimStart: 0, trimEnd: 8, notes: [{ note: 60, startSec: 0, durationSec: 1 }] }], automation: [{ timeSec: 0, value: 1 }, { timeSec: 5, value: 0.5 }] },
    { id: 'b', name: 'Bass', settings: { volume: 0.8 }, clips: [{ id: 'c2', type: 'audio', timelineStart: 0, trimStart: 0, trimEnd: 8 }] },
  ],
  sections: [{ id: 's1', name: 'Chorus', startSec: 4, endSec: 8, overrides: { a: { volume: 0.5 }, b: { muted: true } } }],
} as const

test('a lane export keeps only that lane', () => {
  const out = scopeProject(project as never, { kind: 'lane', laneId: 'b' })
  assert.equal(out.project.lanes?.length, 1)
  assert.equal(out.project.lanes?.[0]?.name, 'Bass')
  assert.equal(out.label, ' - Bass')
})

test('a section export becomes a project of the section length, with its overrides folded in', () => {
  const out = scopeProject(project as never, { kind: 'section', sectionId: 's1' })
  assert.equal(out.label, ' - Chorus')
  assert.equal(out.project.sections, undefined)
  const chords = out.project.lanes![0]!
  const bass = out.project.lanes![1]!
  // the clips start at zero of the section
  assert.equal(chords.clips![0]!.timelineStart, 0)
  assert.equal(chords.clips![0]!.trimStart, 4)
  assert.equal(chords.clips![0]!.trimEnd, 8)
  // the midi note at 0 s is before the section and is cut away
  assert.equal(chords.clips![0]!.notes!.length, 0)
  // overrides become the lane settings: Chords 1 * 0.5, Bass muted
  assert.equal(chords.settings!.volume, 0.5)
  assert.equal(bass.settings!.volume, 0.8)
  assert.equal(bass.settings!.muted, true)
  // automation shifted: the point at 5 s is now at 1 s, and a point at 0 holds the start value
  assert.deepEqual(chords.automation, [{ timeSec: 0, value: 1 }, { timeSec: 1, value: 0.5 }])
})

test('a loop-region export is the loop range as its own project', () => {
  const withLoop = { ...project, loopRegion: { start: 2, end: 6, enabled: true } }
  const out = scopeProject(withLoop as never, { kind: 'loop' })
  assert.equal(out.label, ' - loop')
  assert.equal(out.project.loopRegion, undefined)
  assert.equal(out.project.sections, undefined)
  assert.equal(out.project.lanes![0]!.clips![0]!.trimStart, 2)
  assert.equal(out.project.lanes![0]!.clips![0]!.trimEnd, 6)
  // no section was named, so its overrides are not folded in
  assert.equal(out.project.lanes![0]!.settings!.volume, 1)
})

test('a selection export cuts to the selected range and keeps no overrides', () => {
  const out = scopeProject(project as never, { kind: 'selection', startSec: 1, endSec: 5 })
  assert.equal(out.label, ' - selection')
  assert.equal(out.project.sections, undefined)
  const chords = out.project.lanes![0]!
  assert.equal(chords.clips![0]!.trimStart, 1)
  assert.equal(chords.clips![0]!.trimEnd, 5)
  assert.equal(chords.clips![0]!.timelineStart, 0)
  assert.equal(chords.settings!.volume, 1)
})
