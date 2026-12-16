/**
 * Small note edits for the editor's piano roll: add, move, resize and remove notes of a MIDI clip. Every function
 * returns a fresh array (the clip's notes are replaced, the old array is left alone), snaps to the grid step and keeps
 * pitches in 0..127 and starts at or after zero. Pure: unit tested without a browser.
 */
export interface EditableNote {
  note: number
  startSec: number
  durationSec: number
  velocity?: number
  channel?: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const snap = (v: number, step: number): number => (step > 0 ? Math.round(v / step) * step : v)

export function addNote<T extends EditableNote>(notes: readonly T[], pitch: number, atSec: number, stepSec: number, velocity = 80): T[] {
  const next: T = {
    ...(notes[0] ?? {}),
    note: clamp(Math.round(pitch), 0, 127),
    startSec: Math.max(0, snap(atSec, stepSec)),
    durationSec: Math.max(stepSec, stepSec),
    velocity,
    channel: 1,
  } as T
  return [...notes, next].sort((a, b) => a.startSec - b.startSec || a.note - b.note)
}

export function moveNote<T extends EditableNote>(notes: readonly T[], index: number, toStartSec: number, toPitch: number, stepSec: number): T[] {
  if (index < 0 || index >= notes.length) return notes.map((n) => ({ ...n }))
  return notes.map((note, i) =>
    i === index
      ? { ...note, startSec: Math.max(0, snap(toStartSec, stepSec)), note: clamp(Math.round(toPitch), 0, 127) }
      : { ...note },
  )
}

export function resizeNote<T extends EditableNote>(notes: readonly T[], index: number, toDurationSec: number, stepSec: number): T[] {
  if (index < 0 || index >= notes.length) return notes.map((n) => ({ ...n }))
  return notes.map((note, i) =>
    i === index ? { ...note, durationSec: Math.max(stepSec > 0 ? stepSec : 0.01, snap(Math.max(stepSec, toDurationSec), stepSec)) } : { ...note },
  )
}

export function removeNote<T extends EditableNote>(notes: readonly T[], index: number): T[] {
  return notes.filter((_, i) => i !== index)
}

/** The note under a point (pitch row and time), for a click on the roll: the last one that covers it. */
export function noteAtPoint<T extends EditableNote>(notes: readonly T[], pitch: number, atSec: number): number {
  for (let i = notes.length - 1; i >= 0; i -= 1) {
    const n = notes[i]!
    if (n.note === pitch && atSec >= n.startSec && atSec < n.startSec + n.durationSec) return i
  }
  return -1
}
