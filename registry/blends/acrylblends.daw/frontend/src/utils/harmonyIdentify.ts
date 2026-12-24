/**
 * Identify: a pasted progression → the keys it fits (and each chord's Roman numeral there); a set of notes → its
 * chords. Wraps the shared harmony engine; pure (the engine is pure) so the page and a test agree.
 */
import { identifyChords, keysForChords, keysForNotes, parseChord, scalesContaining, type ChordSpec, type IdentifiedChord, type KeyMatch } from '../../../plugins/harmony/engine.ts'
import { nameOf } from '../../../plugins/harmony/engine.ts'

export interface ParsedChord {
  /** What was typed (trimmed). */
  symbol: string
  name: string
  root: number
  numbers: number[]
}

export interface ParsedProgression {
  chords: ParsedChord[]
  unreadable: string[]
}

/** Split a pasted progression on spaces, commas, pipes, dots or slashes and read every chord symbol. */
export function parseProgression(text: string): ParsedProgression {
  const chords: ParsedChord[] = []
  const unreadable: string[] = []
  for (const token of text.split(/[\s,|·/]+/)) {
    const cleaned = token.trim()
    if (cleaned === '' || cleaned === '-' || cleaned === '–') continue
    const spec = parseChord(cleaned)
    if (spec === null) {
      unreadable.push(cleaned)
      continue
    }
    chords.push({ symbol: cleaned, name: spec.symbol, root: spec.root, numbers: spec.numbers })
  }
  return { chords, unreadable }
}

export interface IdentifiedProgression {
  parsed: ParsedProgression
  /** The keys the chords fit, best first (at most four). */
  keys: KeyMatch[]
}

/** The keys a pasted progression fits: its chords parsed and handed to the engine's chord-key finder. */
export function identifyProgression(text: string): IdentifiedProgression {
  const parsed = parseProgression(text)
  if (parsed.chords.length === 0) return { parsed, keys: [] }
  const specs: ChordSpec[] = parsed.chords.map((chord) => parseChord(chord.symbol)).filter((spec): spec is ChordSpec => spec !== null)
  return { parsed, keys: keysForChords(specs).slice(0, 4) }
}

export interface NumberIdentify {
  /** Every chord the pitch-class numbers can spell (one per possible root). */
  chords: IdentifiedChord[]
  /** The keys the numbers fit, best first (at most four). */
  keys: KeyMatch[]
}

/** What a set of pitch-class numbers (1–12) is: the chords they spell and the keys they fit. */
export function identifyNumbers(numbers: readonly number[]): NumberIdentify {
  const unique = [...new Set(numbers.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 1 && n <= 12))]
  if (unique.length === 0) return { chords: [], keys: [] }
  return { chords: identifyChords(unique), keys: keysForNotes(unique).slice(0, 4) }
}

export interface ScaleFit {
  root: number
  name: string
  label: string
  parent: string | null
}

/** The scales containing all these numbers, at most `limit`, written out as `D Dorian` / `parent: C major`. */
export function scalesForNumbers(numbers: readonly number[], limit = 6): ScaleFit[] {
  const unique = [...new Set(numbers.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 1 && n <= 12))]
  if (unique.length === 0) return []
  return scalesContaining(unique).slice(0, limit).map((match) => ({
    root: match.root,
    name: match.scale.name,
    label: `${nameOf(match.root)} ${match.scale.name}`,
    parent: match.parent ? `${nameOf(match.parent.root)} ${match.parent.label}` : null,
  }))
}
