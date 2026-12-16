/** The MIDI projection: a header, tracks per MIDI lane, and section markers in the conductor. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectToMidi } from '../frontend/src/utils/projectMidi.ts'

test('MIDI export writes the project tempo, lanes and section markers', () => {
  const bytes = projectToMidi({
    bpm: 120,
    sections: [{ name: 'Intro', startSec: 0 }, { name: 'Chorus', startSec: 8 }],
    lanes: [
      { name: 'Pad', instrument: 'triangle', clips: [{ type: 'midi', timelineStart: 0, trimStart: 0, notes: [{ note: 60, startSec: 0, durationSec: 1, velocity: 80 }] }] },
      { name: 'Audio only', clips: [{ type: 'audio', timelineStart: 0 }] },
    ],
  })
  const view = new DataView(bytes.buffer)
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), 'MThd')
  assert.equal(view.getUint16(8), 1) // format 1
  assert.equal(view.getUint16(10), 2) // conductor + one MIDI lane (the audio-only lane is left out)
  assert.equal(view.getUint16(12), 480)
  const text = new TextDecoder('latin1').decode(bytes)
  assert.ok(text.includes('Intro') && text.includes('Chorus'), 'section markers are present')
  assert.ok(text.includes('Pad'))
  // the marker meta event: FF 06 <len> Chorus
  assert.ok([...bytes].join(',').includes([0xff, 0x06, 6, ...new TextEncoder().encode('Chorus')].join(',')))
})
