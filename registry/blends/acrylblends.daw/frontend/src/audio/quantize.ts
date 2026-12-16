/**
 * Quantize MIDI notes to a grid: the start goes to the nearest step, the length to a whole number of steps.
 *
 * `strength` (0..1) moves a note only part of the way, so a slightly human take can be tightened without losing its
 * feel: 0 leaves every note where it was, 1 puts it exactly on the grid. Pure — the editor's "Q" key calls it.
 */
export interface QuantizableNote {
  note: number
  startSec: number
  durationSec: number
  velocity?: number
  channel?: number
}

export function quantizeNotes<T extends QuantizableNote>(notes: readonly T[], stepSec: number, strength = 1): T[] {
  if (!(stepSec > 0)) return notes.map((n) => ({ ...n }))
  const amount = Math.min(1, Math.max(0, strength))
  return notes.map((note) => {
    const nearestStart = Math.round(note.startSec / stepSec) * stepSec
    const startSec = Math.max(0, note.startSec + (nearestStart - note.startSec) * amount)
    const snappedSteps = Math.max(1, Math.round(note.durationSec / stepSec))
    const snappedDuration = snappedSteps * stepSec
    const durationSec = Math.max(stepSec / 2, note.durationSec + (snappedDuration - note.durationSec) * amount)
    return { ...note, startSec, durationSec }
  })
}

/** The number of notes that would move at all; a quick summary for a tool or a toast. */
export function notesOffGrid(notes: readonly QuantizableNote[], stepSec: number): number {
  if (!(stepSec > 0)) return 0
  return notes.reduce((count, note) => {
    const nearest = Math.round(note.startSec / stepSec) * stepSec
    return count + (Math.abs(nearest - note.startSec) > stepSec / 1000 ? 1 : 0)
  }, 0)
}
