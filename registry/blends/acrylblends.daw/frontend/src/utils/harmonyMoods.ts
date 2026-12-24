/**
 * The five moods (from ACRYL Composer's set, re-declared here as data): each is a mode, a tempo and a progression
 * written as degrees of the mode, so the chord names follow whichever key is chosen. Pure.
 */
import { chordsOf } from '../../../plugins/harmony/engine.ts'

export interface Mood {
  id: string
  label: string
  /** A mode of the major family (major:0 = Ionian … major:6 = Locrian). */
  scaleId: string
  /** The mood's tempo in BPM. */
  bpm: number
  /** The progression as scale degrees (0 = the tonic). */
  degrees: number[]
  hint: string
}

export const MOODS: readonly Mood[] = [
  { id: 'happy', label: 'Happy', scaleId: 'major:0', bpm: 108, degrees: [0, 4, 5, 3], hint: 'Ionian, bright and resolved' },
  { id: 'sad', label: 'Sad', scaleId: 'major:5', bpm: 72, degrees: [0, 5, 3, 4], hint: 'Aeolian, the natural minor' },
  { id: 'dark', label: 'Dark', scaleId: 'major:2', bpm: 84, degrees: [0, 3, 6, 4], hint: 'Phrygian, the flat second' },
  { id: 'epic', label: 'Epic', scaleId: 'major:3', bpm: 96, degrees: [0, 4, 5, 3], hint: 'Lydian, the sharp fourth' },
  { id: 'dreamy', label: 'Dreamy', scaleId: 'major:1', bpm: 88, degrees: [0, 3, 0, 6], hint: 'Dorian, minor with a natural sixth' },
]

export interface MoodChord {
  roman: string
  name: string
  numbers: number[]
}

/** A mood's progression in a key: the mode's own triads on the mood's degrees. */
export function moodChords(root: number, mood: Mood): MoodChord[] {
  const chords = chordsOf(Math.max(1, Math.min(12, Math.round(root))), mood.scaleId, { sevenths: false })
  return mood.degrees
    .map((degree) => chords[degree])
    .filter((chord): chord is NonNullable<typeof chord> => chord !== undefined)
    .map((chord) => ({ roman: chord.roman, name: chord.symbol, numbers: chord.numbers }))
}

/** The mood's tempo as the percentage of 120 BPM that the Harmony page's slider uses (108 BPM → 90 %). */
export function moodBpmPct(mood: Mood): number {
  return Math.max(50, Math.min(150, Math.round((mood.bpm / 120) * 100)))
}

/** A random key (1–12) and a random mood from a 0–1 `random` (injectable, so a test is exact). */
export function surpriseChoice(random: () => number = Math.random): { root: number; mood: Mood } {
  const root = Math.floor(random() * 12) + 1
  const mood = MOODS[Math.min(MOODS.length - 1, Math.floor(random() * MOODS.length))] ?? MOODS[0]!
  return { root, mood }
}
