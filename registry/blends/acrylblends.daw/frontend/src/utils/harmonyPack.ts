/**
 * Our own chord and progression pack — original and generated, not a copy of any licensed pack: the harmony
 * engine's chord qualities on every one of the 12 roots, and the progressions the seven modes of the major family
 * (Ionian … Locrian) build from their own seven triads. Nothing is stored: the pack is computed from the same
 * engine the Theory drawer uses, so it is always in step. Import-free (the engine is pure).
 */
import { NAMES, QUALITIES, chordFromIntervals, chordsOf, familyModes, nameOf, transpose, type ChordSpec } from '../../../plugins/harmony/engine.ts'

export interface PackChord {
  /** 1–12 (C … B). */
  root: number
  /** `C#m7`, `F#maj7`, `A#`. */
  name: string
  numbers: number[]
  /** Numbers relative to the root (1 = the root). */
  relative: number[]
  intervals: number[]
  /** The quality suffix: '' = major triad, 'm7', 'sus4', … */
  quality: string
}

export interface PackMode {
  id: string
  name: string
}

/** The seven modes of the major family, in order: Ionian, Dorian, Phrygian, Lydian, Mixolydian, Aeolian, Locrian. */
export const PACK_MODES: readonly PackMode[] = familyModes('major').map((scale) => ({ id: scale.id, name: scale.name }))

const PC_NAME = 'C C# D D# E F F# G G# A A# B'.split(' ')

/** The chord pack: every quality on every root, or on one root; `query` filters by name or by numbers. */
export function chordPack(root?: number, query = ''): PackChord[] {
  const roots = root === undefined ? Array.from({ length: 12 }, (_, i) => i + 1) : [Math.max(1, Math.min(12, Math.round(root)))]
  const needle = query.trim().toLowerCase()
  const out: PackChord[] = []
  for (const r of roots) {
    for (const quality of QUALITIES) {
      const name = `${nameOf(r)}${quality.symbol}`
      const chord: ChordSpec = chordFromIntervals(r, quality.intervals, name)
      if (needle !== '') {
        const numbers = chord.numbers.join(' ')
        const relative = chord.relative.join(' ')
        if (!name.toLowerCase().includes(needle) && !numbers.includes(needle) && !relative.includes(needle)) continue
      }
      out.push({ root: r, name, numbers: chord.numbers, relative: chord.relative, intervals: chord.intervals, quality: quality.symbol })
    }
  }
  return out
}

export interface PackProgression {
  /** Stable id: key root, mode and the degree path. */
  id: string
  root: number
  scaleId: string
  /** The mode's name (Ionian … Locrian). */
  mode: string
  /** The Roman numeral of each chord (as the engine writes them: I, vi, vii°, …). */
  romans: string[]
  /** The chord symbol of each chord (C, Am, F, G, …). */
  names: string[]
  /** The pitch-class numbers of each chord. */
  numbers: number[][]
  bars: number
  /** True when the last chord is the tonic or the dominant. */
  cadence: boolean
  /** How many different degrees the progression uses. */
  variety: number
}

export interface ProgressionPackOptions {
  bars?: 3 | 4
  /** Only progressions that start on the tonic (the default true). */
  startOnTonic?: boolean
  /** Filter by roman numerals or chord names (case-insensitive, spaces/pipes/dashes ignored). */
  query?: string
  /** At most this many items returned (the total is still reported). */
  limit?: number
}

const MODE_NAME = new Map(familyModes('major').map((scale) => [scale.id, scale.name]))

/** How many progressions the pack has for a mode and a length (before any query): 7^bars, or 7^(bars−1) from the tonic. */
export function progressionCount(bars: 3 | 4 = 4, startOnTonic = true): number {
  return Math.pow(7, bars - (startOnTonic ? 1 : 0))
}

function digits(length: number): number[][] {
  const out: number[][] = []
  const total = Math.pow(7, length)
  for (let n = 0; n < total; n += 1) {
    const row: number[] = []
    let x = n
    for (let i = 0; i < length; i += 1) {
      row.unshift(x % 7)
      x = Math.floor(x / 7)
    }
    out.push(row)
  }
  return out
}

const normalizeText = (text: string): string => text.toLowerCase().replace(/[\s|,·/\\-]+/g, '')

/**
 * The progression pack for a key (root + mode): every path of `bars` diatonic triads (default seven^three from the
 * tonic). The default order is curated: the progressions that end on the tonic or the dominant come first, then
 * those that use more different degrees; the rest follow.
 */
export function progressionPack(root: number, scaleId: string, options: ProgressionPackOptions = {}): { total: number; items: PackProgression[] } {
  const bars: 3 | 4 = options.bars === 3 ? 3 : 4
  const startOnTonic = options.startOnTonic !== false
  const key = Math.max(1, Math.min(12, Math.round(root)))
  const chords = chordsOf(key, scaleId, { sevenths: false })
  if (chords.length !== 7) return { total: 0, items: [] }
  const mode = MODE_NAME.get(scaleId) ?? scaleId
  const needle = normalizeText(options.query ?? '')
  const limit = Math.max(1, options.limit ?? 60)
  const rows: { in: number[]; cadence: boolean; variety: number }[] = []
  for (const row of digits(bars)) {
    if (startOnTonic && row[0] !== 0) continue
    rows.push({ in: row, cadence: row[row.length - 1] === 0 || row[row.length - 1] === 4, variety: new Set(row).size })
  }
  rows.sort((a, b) => Number(b.cadence) - Number(a.cadence) || b.variety - a.variety || a.in.join('').localeCompare(b.in.join('')))
  const items: PackProgression[] = []
  for (const row of rows) {
    const picked = row.in.map((degree) => chords[degree]!)
    const romans = picked.map((chord) => chord.roman)
    const names = picked.map((chord) => chord.symbol)
    if (needle !== '' && !normalizeText(`${romans.join(' ')} ${names.join(' ')}`).includes(needle)) continue
    items.push({
      id: `${key}:${scaleId}:${row.in.join(',')}`,
      root: key, scaleId, mode,
      romans, names,
      numbers: picked.map((chord) => chord.numbers),
      bars, cadence: row.cadence, variety: row.variety,
    })
    if (items.length >= limit) break
  }
  return { total: rows.length, items }
}

/** The pitch-class numbers of a chord symbol (for auditioning / building MIDI notes), or null when unreadable. */
export function chordNotes(chord: PackChord): number[] {
  return chord.numbers.map((n) => 60 + ((n - 1) % 12) + 12 * 0) // numbers as MIDI notes in the C4 octave: 60 = C
}

/** The 12 key names. */
export const KEY_NAMES = PC_NAME as readonly string[]

/** The borrowed chords (from outside the mode): minor iv and the major chords on the lowered 6th, 7th, 3rd and 2nd. */
export interface BorrowedChord extends PackChord {
  id: string
  roman: string
}

export const BORROWED_CHORDS: readonly { id: string; roman: string; semitones: number; intervals: number[]; quality: string }[] = [
  { id: 'iv', roman: 'iv', semitones: 5, intervals: [0, 3, 7], quality: 'm' },
  { id: 'bVI', roman: 'bVI', semitones: 8, intervals: [0, 4, 7], quality: '' },
  { id: 'bVII', roman: 'bVII', semitones: 10, intervals: [0, 4, 7], quality: '' },
  { id: 'bIII', roman: 'bIII', semitones: 3, intervals: [0, 4, 7], quality: '' },
  { id: 'bII', roman: 'bII', semitones: 1, intervals: [0, 4, 7], quality: '' },
]

/** The borrowed chord `id` relative to a key's tonic (C → iv = Fm, bVI = Ab, bVII = Bb, bIII = Eb, bII = Db). */
export function borrowedChord(keyRoot: number, id: string): BorrowedChord | null {
  const entry = BORROWED_CHORDS.find((item) => item.id === id)
  if (entry === undefined) return null
  const root = transpose(Math.max(1, Math.min(12, Math.round(keyRoot))), entry.semitones)
  const name = `${nameOf(root)}${entry.quality}`
  const chord = chordFromIntervals(root, entry.intervals, name)
  return { id: entry.id, roman: entry.roman, root, name, numbers: chord.numbers, relative: chord.relative, intervals: chord.intervals, quality: entry.quality }
}

/** One voicing (inversion) of a chord: the close voicing from its bass note up. */
export interface PackVoicing {
  /** `Cmaj7` for the root position, `Cmaj7/E` for an inversion. */
  name: string
  /** The base chord's name. */
  chord: string
  root: number
  quality: string
  /** 0 = root position, 1 = first inversion, … */
  inversion: number
  /** The lowest note's pitch class (1–12). */
  bass: number
  /** Semitone offsets above the bass, starting at 0. */
  intervals: number[]
  /** The pitch classes sounding from the bass up. */
  numbers: number[]
}

/** The inversions of a chord (root position first), as close voicings from each note up. */
export function chordVoicings(chord: Pick<PackChord, 'root' | 'name' | 'intervals' | 'quality'>): PackVoicing[] {
  const intervals = [...chord.intervals].sort((a, b) => a - b)
  const out: PackVoicing[] = []
  intervals.forEach((bassOffset, index) => {
    const rel = intervals.map((i) => (((i - bassOffset) % 12) + 12) % 12).sort((a, b) => a - b)
    const bass = (((chord.root - 1 + bassOffset) % 12) + 12) % 12 + 1
    const name = index === 0 ? chord.name : `${chord.name}/${NAMES[bass - 1]}`
    out.push({
      name, chord: chord.name, root: chord.root, quality: chord.quality, inversion: index, bass, intervals: rel,
      numbers: rel.map((offset) => (((bass - 1 + offset) % 12) + 12) % 12 + 1),
    })
  })
  return out
}

/** The voicing pack: every inversion of every chord (root, 1st, 2nd, …), searchable by name or by numbers. */
export function voicingPack(root?: number, query = ''): PackVoicing[] {
  const needle = query.trim().toLowerCase()
  const out: PackVoicing[] = []
  for (const chord of chordPack(root)) {
    for (const voicing of chordVoicings(chord)) {
      if (needle !== '') {
        const numbers = voicing.numbers.join(' ')
        if (!voicing.name.toLowerCase().includes(needle) && !numbers.includes(needle)) continue
      }
      out.push(voicing)
    }
  }
  return out
}
