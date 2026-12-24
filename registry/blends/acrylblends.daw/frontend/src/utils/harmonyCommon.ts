/**
 * The two "what comes next" helpers: ACRYL Composer's five named progressions played in the current key's own
 * chords, and the next-chord ideas (the mode's seven triads plus the borrowed five) for a progression being built.
 * Pure, on the shared harmony engine.
 */
import { chordsOf } from '../../../plugins/harmony/engine.ts'
import { borrowedChord, BORROWED_CHORDS, type BorrowedChord } from './harmonyPack.ts'

export interface NamedProgression {
  id: string
  /** `I–IV–V–I` (the numerals the match is made in). */
  label: string
  /** Upper-case numerals to match the mode's chords by (the numeral's real case is shown on the chip). */
  match: string[]
}

/** The Composer's list, in its order. */
export const COMMON_PROGRESSIONS: readonly NamedProgression[] = [
  { id: 'I-IV-V-I', label: 'I–IV–V–I', match: ['I', 'IV', 'V', 'I'] },
  { id: 'I-vi-IV-V', label: 'I–vi–IV–V', match: ['I', 'VI', 'IV', 'V'] },
  { id: 'ii-V-I', label: 'ii–V–I', match: ['II', 'V', 'I'] },
  { id: 'I-V-vi-IV', label: 'I–V–vi–IV', match: ['I', 'V', 'VI', 'IV'] },
  { id: 'vi-IV-I-V', label: 'vi–IV–I–V', match: ['VI', 'IV', 'I', 'V'] },
]

export interface CommonChord {
  roman: string
  name: string
  numbers: number[]
}

/** A named progression in a key: its mode's triads on the matching numerals (roman numerals shown as the mode writes them). */
export function commonProgression(root: number, scaleId: string, id: string): CommonChord[] {
  const entry = COMMON_PROGRESSIONS.find((item) => item.id === id)
  if (entry === undefined) return []
  const chords = chordsOf(Math.max(1, Math.min(12, Math.round(root))), scaleId, { sevenths: false })
  const byRoman = new Map(chords.map((chord) => [chord.roman.toUpperCase(), chord]))
  return entry.match
    .map((roman) => byRoman.get(roman))
    .filter((chord): chord is NonNullable<typeof chord> => chord !== undefined)
    .map((chord) => ({ roman: chord.roman, name: chord.symbol, numbers: chord.numbers }))
}

export interface ChordIdea {
  name: string
  roman: string
  numbers: number[]
  /** `I C` or `bVI G#` — the numeral and the chord name. */
  label: string
  borrowed: boolean
}

/** Ideas for the next chord: the mode's seven triads, then the five borrowed chords, without the chord just used. */
export function nextChordIdeas(root: number, scaleId: string, lastChordName = ''): ChordIdea[] {
  const key = Math.max(1, Math.min(12, Math.round(root)))
  const seen = new Set<string>()
  if (lastChordName !== '') seen.add(lastChordName.replace(/\s+/g, '').toLowerCase())
  const out: ChordIdea[] = []
  for (const chord of chordsOf(key, scaleId, { sevenths: false })) {
    const name = chord.symbol
    const keyName = name.replace(/\s+/g, '').toLowerCase()
    if (seen.has(keyName)) continue
    seen.add(keyName)
    out.push({ name, roman: chord.roman, numbers: chord.numbers, label: `${chord.roman} ${name}`, borrowed: false })
  }
  for (const entry of BORROWED_CHORDS) {
    const chord: BorrowedChord | null = borrowedChord(key, entry.id)
    if (chord === null) continue
    const keyName = chord.name.replace(/\s+/g, '').toLowerCase()
    if (seen.has(keyName)) continue
    seen.add(keyName)
    out.push({ name: chord.name, roman: chord.roman, numbers: chord.numbers, label: `${chord.roman} ${chord.name}`, borrowed: true })
  }
  return out
}
