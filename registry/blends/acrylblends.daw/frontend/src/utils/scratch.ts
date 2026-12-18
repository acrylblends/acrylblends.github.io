/**
 * The melody scratchpad's arithmetic: the eight keys are C major from middle C (one per scale degree), and a note
 * recorded with them starts on the 1/8-note grid cell the playhead is in and lasts at least one cell. Import-free.
 */
export const SCRATCH_KEYS: Record<string, number> = { a: 60, s: 62, d: 64, f: 65, g: 67, h: 69, j: 71, k: 72 }

/** The 1/8-note grid step in seconds at a tempo. */
export function scratchStep(bpm: number): number {
  return 60 / (Number.isFinite(bpm) && bpm > 0 ? bpm : 120) / 2
}

/** The start of the grid cell a time falls in. */
export function scratchStart(timeSec: number, step: number): number {
  return Math.max(0, Math.floor(timeSec / step + 1e-9) * step)
}

/** The end of the grid cell a time falls in (so a held key lasts at least one cell). */
export function scratchEnd(timeSec: number, step: number): number {
  return Math.ceil(timeSec / step - 1e-9) * step
}

/** A recorded note: quantised start, at least one grid step long. */
export function scratchNote(note: number, downSec: number, upSec: number, step: number): { note: number; startSec: number; durationSec: number; velocity: number; channel: number } {
  const startSec = scratchStart(downSec, step)
  const endSec = Math.max(startSec + step, scratchEnd(upSec, step))
  return { note, startSec, durationSec: endSec - startSec, velocity: 90, channel: 1 }
}
