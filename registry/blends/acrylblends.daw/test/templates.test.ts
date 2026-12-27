/** The starter templates: piano by default, with the classic synth twins beside them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TEMPLATES } from '../frontend/src/views/home/templates.ts'

test('the starters are piano templates: every lane of Lo-fi, Cinematic and Club is the sampled piano', () => {
  const starters = TEMPLATES.filter((template) => template.sound === 'piano')
  assert.deepEqual(starters.map((template) => template.name), ['Lo-fi', 'Cinematic', 'Club'])
  for (const template of starters) {
    const project = template.build() as { lanes: { clips: { instrument?: string; notes: { note: number }[] }[] }[] }
    assert.equal(project.lanes.length, 3)
    for (const lane of project.lanes) {
      assert.equal(lane.clips[0]!.instrument, 'piano', `${template.name}: lane is piano`)
      // every note is inside the Salamander bank (A0 21 … C8 108)
      assert.ok(lane.clips[0]!.notes.every((note) => note.note >= 21 && note.note <= 108), `${template.name}: notes in range`)
    }
  }
  // the piano is the first thing on the home page and the tour's template
  assert.equal(TEMPLATES[0]!.sound, 'piano')
  assert.equal(TEMPLATES[0]!.id, 'lofi')
})

test('the classic synth versions are the same music on the old oscillator voices', () => {
  const piano = TEMPLATES.find((template) => template.id === 'lofi')!
  const synth = TEMPLATES.find((template) => template.id === 'lofi-synth')!
  assert.equal(synth.sound, 'synth')
  const p = piano.build() as { lanes: { clips: { notes: unknown[]; instrument?: string }[] }[] }
  const s = synth.build() as { lanes: { clips: { notes: unknown[]; instrument?: string }[] }[] }
  assert.deepEqual(s.lanes.map((lane) => lane.clips[0]!.notes), p.lanes.map((lane) => lane.clips[0]!.notes))
  assert.deepEqual(s.lanes.map((lane) => lane.clips[0]!.instrument), ['triangle', 'sine', 'square'])
  assert.equal(TEMPLATES.length, 6)
  assert.ok(TEMPLATES.filter((template) => template.sound === 'synth').every((template) => template.name.includes('synth')))
})
