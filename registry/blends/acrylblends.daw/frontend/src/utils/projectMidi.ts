/**
 * A timeline project as a Standard MIDI File (format 1, 480 PPQ): a tempo track, then one track per lane that holds
 * MIDI notes. Audio clips are left out — there is no audio in a MIDI file — so the result is the arrangement's notes:
 * what a DAW or a notation app can open.
 */
interface Note { note: number; startSec: number; durationSec: number; velocity?: number; channel?: number }
interface Clip { type?: string; timelineStart?: number; trimStart?: number; notes?: Note[] }
interface Lane { name?: string; clips?: Clip[]; instrument?: string }
interface Section { name?: string; startSec?: number }
interface Project { bpm?: number; lanes?: Lane[]; sections?: Section[]; tempoMap?: { bar: number; bpm: number; ramp?: boolean }[] }

import { normalizeTempoMap, secondsToBeats, tempoAtBar, tempoAtBeats } from './tempoMap.ts'

const PPQ = 480
const INSTRUMENT_PROGRAM: Record<string, number> = { piano: 0, triangle: 0, sine: 73, square: 80, sawtooth: 81 }

function vlq(value: number): number[] {
  const out = [value & 0x7f]
  let v = value >>> 7
  while (v > 0) {
    out.unshift((v & 0x7f) | 0x80)
    v >>>= 7
  }
  return out
}

interface Event { tick: number; order: number; bytes: number[] }

function buildTrack(events: Event[]): Uint8Array {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order)
  const out: number[] = []
  let last = 0
  for (const event of events) {
    out.push(...vlq(Math.max(0, event.tick - last)))
    out.push(...event.bytes)
    last = event.tick
  }
  out.push(0, 0xff, 0x2f, 0x00)
  return new Uint8Array(out)
}

function chunk(tag: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length)
  out.set(new TextEncoder().encode(tag), 0)
  const view = new DataView(out.buffer)
  view.setUint32(4, data.length)
  out.set(data, 8)
  return out
}

/** The project's MIDI notes as a .mid file. */
export function projectToMidi(project: Project): Uint8Array<ArrayBuffer> {
  const bpm = typeof project.bpm === 'number' && project.bpm > 0 ? project.bpm : 120
  const map = normalizeTempoMap(bpm, project.tempoMap)
  const toTick = (sec: number): number => Math.max(0, Math.round(secondsToBeats(bpm, map, sec) * PPQ))

  // Conductor track: the tempo from bar 0 (its bar-0 change if there is one), then one tempo event per change at the
  // tick of the bar it starts, then the time signature 4/4.
  const tempoBytes = (value: number): number[] => {
    const tempo = Math.round(60_000_000 / value)
    return [0xff, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff]
  }
  const conductorEvents: Event[] = [
    { tick: 0, order: 0, bytes: tempoBytes(tempoAtBar(bpm, map, 0)) },
    { tick: 0, order: 2, bytes: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08] },
  ]
  // A step change is one tempo event at its bar; a ramp is sampled with one tempo event per beat between the
  // previous point and the change (a MIDI file's tempo track is a step function).
  let previousBar = 0
  for (const change of map) {
    if (change.ramp && change.bpm !== tempoAtBar(bpm, map, previousBar)) {
      for (let beat = previousBar * 4 + 1; beat < change.bar * 4; beat += 1) {
        conductorEvents.push({ tick: Math.round(beat * PPQ), order: 1, bytes: tempoBytes(tempoAtBeats(bpm, map, beat)) })
      }
    }
    conductorEvents.push({ tick: Math.round(change.bar * 4 * PPQ), order: 1, bytes: tempoBytes(change.bpm) })
    previousBar = change.bar
  }
  // Section markers in the conductor track: a DAW that opens the file shows Intro, Verse, Chorus on its timeline.
  for (const section of project.sections ?? []) {
    const name = String(section.name ?? '').trim()
    if (name === '' || typeof section.startSec !== 'number') continue
    const bytes = [...new TextEncoder().encode(name)]
    conductorEvents.push({ tick: toTick(Math.max(0, section.startSec)), order: 3, bytes: [0xff, 0x06, ...vlq(bytes.length), ...bytes] })
  }
  const conductor = buildTrack(conductorEvents)

  const tracks: Uint8Array[] = [conductor]
  for (const lane of project.lanes ?? []) {
    const events: Event[] = []
    for (const clip of lane.clips ?? []) {
      if (clip.type !== 'midi' || !Array.isArray(clip.notes)) continue
      const baseSec = Number(clip.timelineStart ?? 0) - Number(clip.trimStart ?? 0)
      for (const note of clip.notes) {
        const pitch = Math.max(0, Math.min(127, Math.round(note.note)))
        const start = toTick(baseSec + Number(note.startSec ?? 0))
        const end = Math.max(start + 1, toTick(baseSec + Number(note.startSec ?? 0) + Number(note.durationSec ?? 0.1)))
        const velocity = Math.max(1, Math.min(127, Math.round((note.velocity ?? 80) * (note.velocity && note.velocity > 1 ? 1 : 127))))
        // A note's channel (1–16): drums keep channel 10, General MIDI's kit.
        const channel = Math.max(1, Math.min(16, Math.round(Number(note.channel) || 1)))
        events.push({ tick: start, order: 1, bytes: [0x90 | (channel - 1), pitch, velocity] })
        events.push({ tick: end, order: 0, bytes: [0x80 | (channel - 1), pitch, 0] })
      }
    }
    if (events.length === 0) continue
    const program = INSTRUMENT_PROGRAM[lane.instrument ?? 'triangle'] ?? 0
    events.push({ tick: 0, order: -1, bytes: [0xc0, program] })
    const name = new TextEncoder().encode(String(lane.name ?? 'Lane'))
    const meta: number[] = [0xff, 0x03, ...vlq(name.length), ...name]
    events.push({ tick: 0, order: -2, bytes: meta })
    tracks.push(buildTrack(events))
  }

  const header = new Uint8Array(6)
  const view = new DataView(header.buffer)
  view.setUint16(0, 1) // format 1
  view.setUint16(2, tracks.length)
  view.setUint16(4, PPQ)
  const parts = [chunk('MThd', header), ...tracks.map((t) => chunk('MTrk', t))]
  const total = parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(total)
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out as Uint8Array<ArrayBuffer>
}
