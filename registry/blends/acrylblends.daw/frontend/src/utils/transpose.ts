/**
 * Transposing MIDI notes by whole semitones, clamped to the MIDI range (0–127) so a note pushed past the top or the
 * bottom lands on the edge instead of vanishing. Import-free, so a test and the piano roll ask the same function.
 */
export interface TransposableNote {
  note: number
}

export function transposePitch(note: number, semitones: number): number {
  return Math.max(0, Math.min(127, Math.round(note) + Math.round(semitones)))
}

export function transposeNotes<T extends TransposableNote>(notes: readonly T[], semitones: number): T[] {
  return notes.map((note) => ({ ...note, note: transposePitch(note.note, semitones) }))
}
