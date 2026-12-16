/** The MusicXML projection: bars, pitches, rests and the notes of every MIDI lane. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectToMusicXml } from '../frontend/src/utils/projectMusicXml.ts'

const project = {
  bpm: 120,
  lanes: [
    { name: 'Pad', clips: [{ type: 'midi', timelineStart: 0, trimStart: 0, notes: [{ note: 60, startSec: 0, durationSec: 2 }, { note: 64, startSec: 2, durationSec: 2 }] }] },
    { name: 'Bass', clips: [{ type: 'midi', timelineStart: 0, trimStart: 0, notes: [{ note: 36, startSec: 0, durationSec: 1.5 }] }] },
    { name: 'Audio', clips: [{ type: 'audio', timelineStart: 0 }] },
  ],
}

test('the score has a part per MIDI lane, with its name and notes', () => {
  const xml = projectToMusicXml(project, 'Night train')
  assert.ok(xml.startsWith('<?xml'))
  assert.ok(xml.includes('<score-partwise version="4.0">'))
  assert.ok(xml.includes('<work-title>Night train</work-title>'))
  assert.ok(xml.includes('<score-part id="P1"><part-name>Pad</part-name></score-part>'))
  assert.ok(xml.includes('<score-part id="P2"><part-name>Bass</part-name></score-part>'))
  assert.ok(!xml.includes('Audio'), 'audio-only lanes are left out')
  assert.ok(xml.includes('<step>C</step><octave>4</octave>'), 'MIDI 60 is C4')
  assert.ok(xml.includes('<step>E</step><octave>4</octave>'), 'MIDI 64 is E4')
  assert.ok(xml.includes('<step>C</step><octave>2</octave>'), 'MIDI 36 is C2 (bass)')
  // 4 seconds at 120 bpm = 2 bars
  assert.equal((xml.match(/<measure number=/g) ?? []).length, 4, 'two bars per part')
  // Bass's 1.5 s note plus rests fills the bar: a rest follows
  assert.ok(xml.includes('<note><rest/><duration>'))
})

test('a note across a bar line is split and tied', () => {
  const xml = projectToMusicXml({ bpm: 120, lanes: [{ name: 'Long', clips: [{ type: 'midi', timelineStart: 0, trimStart: 0, notes: [{ note: 60, startSec: 0, durationSec: 3 }] }] }] })
  assert.ok(xml.includes('<tie type="start"/>') && xml.includes('<tie type="stop"/>'))
})

test('an empty project still makes a score (with a title and no parts)', () => {
  const xml = projectToMusicXml({ bpm: 120, lanes: [] }, 'Blank')
  assert.ok(xml.includes('<work-title>Blank</work-title>'))
  assert.ok(xml.includes('</score-partwise>'))
})
