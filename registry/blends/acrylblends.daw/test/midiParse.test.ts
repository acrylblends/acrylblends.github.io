/** The MIDI reader: notes in seconds with the tempo, and one entry per track with notes (named when the file says so). */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseMidiBytes } from '../frontend/src/audio/midiParse.ts'

function vlq(n: number): number[] {
  const out = [n & 0x7f]
  let v = n >>> 7
  while (v > 0) { out.unshift((v & 0x7f) | 0x80); v >>>= 7 }
  return out
}
function track(name: string, notes: [number, number][]): number[] {
  const bytes = new TextEncoder().encode(name)
  const out: number[] = [0, 0xff, 0x03, ...vlq(bytes.length), ...bytes, 0, 0xc0, 0]
  let tick = 0
  for (const [note, dur] of notes) {
    out.push(...vlq(tick), 0x90, note, 100)
    out.push(...vlq(dur), 0x80, note, 0)
    tick = 0
  }
  out.push(0, 0xff, 0x2f, 0x00)
  return out
}
function chunk(id: string, data: number[]): number[] {
  return [...new TextEncoder().encode(id), (data.length >>> 24) & 0xff, (data.length >>> 16) & 0xff, (data.length >>> 8) & 0xff, data.length & 0xff, ...data]
}

test('tracks keep their names and notes; the merged list has them all', () => {
  const header = chunk('MThd', [0, 1, 0, 2, 0x01, 0xe0]) // format 1, 2 tracks, 480 ppq
  const piano = chunk('MTrk', track('Piano', [[60, 480]]))
  const bass = chunk('MTrk', track('Bass', [[36, 960]]))
  const parsed = parseMidiBytes(new Uint8Array([...header, ...piano, ...bass]).buffer)
  assert.equal(parsed.notes.length, 2)
  assert.equal(parsed.tracks?.length, 2)
  assert.deepEqual(parsed.tracks?.map((t) => t.name), ['Piano', 'Bass'])
  assert.deepEqual(parsed.tracks?.map((t) => t.notes[0]!.note), [60, 36])
  // 480 ppq, 120 bpm: 480 ticks is one beat, half a second
  assert.equal(parsed.tempoBpm, 120)
  assert.ok(Math.abs(parsed.tracks![0]!.notes[0]!.durationSec - 0.5) < 1e-9)
})
