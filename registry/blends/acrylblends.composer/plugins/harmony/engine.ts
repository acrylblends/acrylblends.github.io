/**
 * Harmony in the 1–12 chromatic number system (C = 1, sharps only, direction-free).
 *
 * A pitch is an integer: `1` is C, `2` is C#, … `12` is B. An interval is a subtraction, a chord is a set of
 * numbers relative to its root, a mode is a rotation of a parent scale. Letter names exist only for display, and
 * they are always the sharp spelling, so there are no enharmonic aliases to reconcile.
 *
 * Everything here is pure: no Cordis, no IO. `plugins/harmony/index.ts` exposes it as `ctx.harmony`, and the
 * routes in `plugins/harmony/routes.ts` serve it.
 */

/** A pitch class as this app writes it: 1 = C … 12 = B. */
export type N = number

export const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export const mod = (x: number, m: number): number => ((x % m) + m) % m
/** The pitch class number of a number (1–12, octave-free). */
export const toPc = (n: N): number => mod(n - 1, 12)
/** The display name of a number, always sharp. */
export const nameOf = (n: N): string => NAMES[toPc(n)]
/** Semitones from `a` up to `b`, 0–11. Direction-free identification is `intervalClass`. */
export const interval = (a: N, b: N): number => mod(b - a, 12)
/** The interval class of two numbers: 0–6, the same whichever way you go. */
export const intervalClass = (a: N, b: N): number => Math.min(interval(a, b), 12 - interval(a, b))
/** A number moved by `k` semitones, still 1–12. */
export const transpose = (n: N, k: number): N => mod(n - 1 + k, 12) + 1
/** The mirror of a number about C: 1↔1, 2↔12, 3↔11. */
export const invert = (n: N): N => mod(13 - n, 12) + 1

const NAME_TO_PC: Record<string, number> = {
  C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
  Db: 1, Eb: 3, Gb: 6, Ab: 8, Bb: 10,
}

/** Read a letter name (sharp or flat) as a number; `null` when it is not a note. */
export function toNumber(name: string): N | null {
  const m = /^([A-Ga-g])([#b]?)/.exec(name.trim())
  if (!m) return null
  const pc = NAME_TO_PC[m[1].toUpperCase() + (m[2] ?? '')]
  if (pc === undefined) return null
  return pc + 1
}

/** Read any pitch class the engine knows (MIDI, tonal) as a number. */
export function numberFromChroma(chroma: number): N {
  return mod(chroma, 12) + 1
}

// ---------------------------------------------------------------------------------------------------------------
// Scales
// ---------------------------------------------------------------------------------------------------------------

export type Family =
  | 'major' | 'melodicMinor' | 'harmonicMinor' | 'harmonicMajor'
  | 'doubleHarmonic' | 'hungarianMinor' | 'neapolitanMinor' | 'melodicMajor' | 'persian'
  | 'symmetric' | 'pentatonic' | 'exotic'

export interface ScaleDef {
  /** Stable id: `<family>:<rotation>`, e.g. `major:1` is Dorian. */
  readonly id: string
  readonly name: string
  readonly family: Family
  /** Rotation within the family, 0-based. */
  readonly rotation: number
  /** Semitone offsets from the tonic, ascending, starting at 0. */
  readonly intervals: readonly number[]
}

interface FamilyDef {
  readonly family: Family
  readonly label: string
  readonly intervals: readonly number[]
  readonly modes: readonly string[]
}

const FAMILIES: readonly FamilyDef[] = [
  {
    family: 'major',
    label: 'Major',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    modes: ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'],
  },
  {
    family: 'melodicMinor',
    label: 'Melodic minor',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    modes: ['Melodic minor', 'Dorian b2', 'Lydian augmented', 'Lydian dominant', 'Mixolydian b6', 'Locrian natural 2', 'Altered'],
  },
  {
    family: 'harmonicMinor',
    label: 'Harmonic minor',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    modes: ['Harmonic minor', 'Locrian natural 6', 'Ionian #5', 'Dorian #4', 'Phrygian dominant', 'Lydian #2', 'Ultralocrian'],
  },
  {
    family: 'harmonicMajor',
    label: 'Harmonic major',
    intervals: [0, 2, 4, 5, 7, 8, 11],
    modes: ['Harmonic major', 'Dorian b5', 'Phrygian b4', 'Lydian b3', 'Mixolydian b2', 'Lydian augmented #2', 'Locrian bb7'],
  },
  {
    family: 'doubleHarmonic',
    label: 'Double harmonic',
    intervals: [0, 1, 4, 5, 7, 8, 11],
    modes: ['Double harmonic', 'Lydian #2 #6', 'Ultraphrygian', 'Hungarian minor (double)', 'Oriental', 'Ionian #2 #5', 'Locrian bb3 bb7'],
  },
  {
    family: 'hungarianMinor',
    label: 'Hungarian minor',
    intervals: [0, 2, 3, 6, 7, 8, 11],
    modes: ['Hungarian minor', 'Hungarian minor mode 2', 'Hungarian minor mode 3', 'Hungarian minor mode 4', 'Hungarian minor mode 5', 'Hungarian minor mode 6', 'Hungarian minor mode 7'],
  },
  {
    family: 'neapolitanMinor',
    label: 'Neapolitan minor',
    intervals: [0, 1, 3, 5, 7, 8, 11],
    modes: ['Neapolitan minor', 'Neapolitan minor mode 2', 'Neapolitan minor mode 3', 'Neapolitan minor mode 4', 'Neapolitan minor mode 5', 'Neapolitan minor mode 6', 'Neapolitan minor mode 7'],
  },
  {
    family: 'melodicMajor',
    label: 'Melodic major',
    intervals: [0, 2, 4, 5, 7, 8, 10],
    modes: ['Melodic major', 'Melodic major mode 2', 'Melodic major mode 3', 'Melodic major mode 4', 'Melodic major mode 5', 'Melodic major mode 6', 'Melodic major mode 7'],
  },
  {
    family: 'persian',
    label: 'Persian',
    intervals: [0, 1, 4, 5, 6, 8, 11],
    modes: ['Persian', 'Persian mode 2', 'Persian mode 3', 'Persian mode 4', 'Persian mode 5', 'Persian mode 6', 'Persian mode 7'],
  },
]

const SYMMETRIC: readonly ScaleDef[] = [
  { id: 'symmetric:wholeTone', name: 'Whole tone', family: 'symmetric', rotation: 0, intervals: [0, 2, 4, 6, 8, 10] },
  { id: 'symmetric:diminishedWH', name: 'Diminished (W-H)', family: 'symmetric', rotation: 0, intervals: [0, 2, 3, 5, 6, 8, 9, 11] },
  { id: 'symmetric:diminishedHW', name: 'Diminished (H-W)', family: 'symmetric', rotation: 0, intervals: [0, 1, 3, 4, 6, 7, 9, 10] },
  { id: 'symmetric:augmented', name: 'Augmented', family: 'symmetric', rotation: 0, intervals: [0, 3, 4, 7, 8, 11] },
]

const EXOTIC: readonly ScaleDef[] = [
  { id: 'exotic:majorBlues', name: 'Major blues', family: 'exotic', rotation: 0, intervals: [0, 2, 3, 4, 7, 9] },
  { id: 'exotic:minorHexatonic', name: 'Minor hexatonic', family: 'exotic', rotation: 0, intervals: [0, 2, 3, 5, 7, 10] },
  { id: 'exotic:lydianDominant', name: 'Lydian dominant', family: 'exotic', rotation: 0, intervals: [0, 2, 4, 6, 7, 9, 10] },
  { id: 'exotic:altered', name: 'Altered', family: 'exotic', rotation: 0, intervals: [0, 1, 3, 4, 6, 8, 10] },
  { id: 'exotic:lydianAugmented', name: 'Lydian augmented', family: 'exotic', rotation: 0, intervals: [0, 2, 4, 6, 8, 9, 11] },
  { id: 'exotic:locrianNatural2', name: 'Locrian natural 2', family: 'exotic', rotation: 0, intervals: [0, 2, 3, 5, 6, 8, 10] },
  { id: 'exotic:phrygianDominant', name: 'Phrygian dominant', family: 'exotic', rotation: 0, intervals: [0, 1, 4, 5, 7, 8, 10] },
  { id: 'exotic:harmonicMajor', name: 'Harmonic major', family: 'exotic', rotation: 0, intervals: [0, 2, 4, 5, 7, 8, 11] },
  { id: 'exotic:hungarianMinor', name: 'Hungarian minor', family: 'exotic', rotation: 0, intervals: [0, 2, 3, 6, 7, 8, 11] },
  { id: 'exotic:hungarianMajor', name: 'Hungarian major', family: 'exotic', rotation: 0, intervals: [0, 2, 4, 6, 7, 8, 11] },
  { id: 'exotic:neapolitanMinor', name: 'Neapolitan minor', family: 'exotic', rotation: 0, intervals: [0, 1, 3, 5, 7, 8, 11] },
  { id: 'exotic:neapolitanMajor', name: 'Neapolitan major', family: 'exotic', rotation: 0, intervals: [0, 1, 3, 5, 7, 9, 11] },
  { id: 'exotic:persian', name: 'Persian', family: 'exotic', rotation: 0, intervals: [0, 1, 4, 5, 6, 8, 11] },
  { id: 'exotic:byzantine', name: 'Byzantine', family: 'exotic', rotation: 0, intervals: [0, 1, 4, 5, 7, 8, 11] },
  { id: 'exotic:arabian', name: 'Arabian', family: 'exotic', rotation: 0, intervals: [0, 2, 4, 5, 6, 8, 10] },
  { id: 'exotic:enigmatic', name: 'Enigmatic', family: 'exotic', rotation: 0, intervals: [0, 1, 4, 6, 8, 10, 11] },
  { id: 'exotic:hirajoshi', name: 'Hirajoshi', family: 'exotic', rotation: 0, intervals: [0, 2, 3, 7, 8] },
  { id: 'exotic:in', name: 'In', family: 'exotic', rotation: 0, intervals: [0, 1, 5, 7, 8] },
  { id: 'exotic:yo', name: 'Yo', family: 'exotic', rotation: 0, intervals: [0, 2, 5, 7, 9] },
  { id: 'exotic:dorianSharp4', name: 'Dorian #4', family: 'exotic', rotation: 0, intervals: [0, 2, 3, 6, 7, 9, 10] },
  { id: 'exotic:lydianSharp2', name: 'Lydian #2', family: 'exotic', rotation: 0, intervals: [0, 3, 4, 6, 7, 9, 11] },
  { id: 'exotic:majorLocrian', name: 'Major locrian', family: 'exotic', rotation: 0, intervals: [0, 2, 4, 5, 6, 8, 10] },
]

const PENTATONIC: readonly ScaleDef[] = [
  { id: 'pentatonic:major', name: 'Major pentatonic', family: 'pentatonic', rotation: 0, intervals: [0, 2, 4, 7, 9] },
  { id: 'pentatonic:minor', name: 'Minor pentatonic', family: 'pentatonic', rotation: 0, intervals: [0, 3, 5, 7, 10] },
  { id: 'pentatonic:blues', name: 'Blues', family: 'pentatonic', rotation: 0, intervals: [0, 3, 5, 6, 7, 10] },
]

/** Every scale the app knows, in display order: the four modal families, then the symmetric ones, then pentatonics. */
export const SCALES: readonly ScaleDef[] = [
  ...FAMILIES.flatMap((f) =>
    f.modes.map((name, rotation): ScaleDef => ({
      id: `${f.family}:${rotation}`,
      name,
      family: f.family,
      rotation,
      intervals: f.intervals.map((_, i) => mod(f.intervals[(i + rotation) % 7] - f.intervals[rotation], 12)),
    })),
  ),
  ...SYMMETRIC,
  ...PENTATONIC,
  ...EXOTIC,
]

const BY_ID = new Map(SCALES.map((s) => [s.id, s]))

/** The modal families, each with its modes in rotation order — the Scale families view reads this. */
export function scaleFamilies(): { family: string; label: string; modes: { id: string; name: string; rotation: number; intervals: number[] }[] }[] {
  return FAMILIES.map((f) => ({
    family: f.family,
    label: f.label,
    modes: f.modes.map((name, rotation) => ({
      id: `${f.family}:${rotation}`,
      name,
      rotation,
      intervals: f.intervals.map((_, i) => mod(f.intervals[(i + rotation) % 7] - f.intervals[rotation], 12)),
    })),
  }))
}

export function scaleById(id: string): ScaleDef | undefined {
  return BY_ID.get(id)
}

/** The modes of one family, in order. */
export function familyModes(family: Family): readonly ScaleDef[] {
  return SCALES.filter((s) => s.family === family)
}

/** The parent scale of a mode, as a number and a scale id: C Dorian belongs to 11 (A#) major. */
export interface Parent {
  /** Tonic of the parent, as a number. */
  readonly root: N
  readonly scale: ScaleDef
  /** The name the parent is usually called by (major for the modal families). */
  readonly label: string
}

export function parentOf(root: N, id: string): Parent | null {
  const scale = BY_ID.get(id)
  if (!scale) return null
  const family = FAMILIES.find((f) => f.family === scale.family)
  if (!family) return null
  const offset = family.intervals[scale.rotation] ?? 0
  const parentRoot = transpose(root, -offset)
  const parentScale = SCALES.find((s) => s.family === family.family && s.rotation === 0)
  if (!parentScale) return null
  return { root: parentRoot, scale: parentScale, label: `${family.label} ${nameOf(parentRoot)}` }
}

/** The relative minor of a major key, and the relative major of a minor key: both three semitones apart. */
export const relativeMinor = (root: N): N => transpose(root, 9)
export const relativeMajor = (root: N): N => transpose(root, 3)

/** The pitches of a scale as numbers, octave-free, starting at the tonic. */
export function scaleNumbers(root: N, id: string): N[] {
  const scale = BY_ID.get(id)
  if (!scale) throw new Error(`unknown scale ${id}`)
  return scale.intervals.map((i) => root + i)
}

/** The step pattern of a scale as semitone sizes: `T T S T T T S`. */
export function pattern(id: string): string[] {
  const scale = BY_ID.get(id)
  if (!scale) throw new Error(`unknown scale ${id}`)
  const iv = scale.intervals
  return iv.map((v, i) => {
    const d = (i + 1 < iv.length ? iv[i + 1] : 12) - v
    return d === 1 ? 'S' : d === 2 ? 'T' : d === 3 ? 'A' : String(d)
  })
}

/** A scale in the notes' own notation: shape normalised to 1–13, and absolute positions. */
export interface ScaleView {
  readonly root: N
  readonly scale: ScaleDef
  readonly numbers: N[]
  /** `1 3 4 6 8 10 11 13` — the shape every root shares. */
  readonly shape: string
  /** `3 5 6 8 10 12 13 15` — the same scale written out from `root`. */
  readonly positions: string
  readonly pattern: string
  readonly degrees: string
  readonly parent: Parent | null
}

export function scaleView(root: N, id: string): ScaleView {
  const scale = BY_ID.get(id)
  if (!scale) throw new Error(`unknown scale ${id}`)
  const numbers = scaleNumbers(root, id)
  const shape = [...scale.intervals.map((i) => i + 1), 13].join(' ')
  const positions = [...numbers, root + 12].join(' ')
  return {
    root,
    scale,
    numbers,
    shape,
    positions,
    pattern: pattern(id).join(' '),
    degrees: scale.intervals.map((_, i) => String(i + 1)).join(' '),
    parent: parentOf(root, id),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Chords
// ---------------------------------------------------------------------------------------------------------------

export interface ChordQuality {
  readonly symbol: string
  readonly intervals: readonly number[]
}

/** Root-relative interval sets, longest first so `m7` is not read as `m`. */
export const QUALITIES: readonly ChordQuality[] = [
  { symbol: 'maj13', intervals: [0, 4, 7, 11, 2, 5, 9] },
  { symbol: 'maj9', intervals: [0, 4, 7, 11, 2] },
  { symbol: 'maj7', intervals: [0, 4, 7, 11] },
  { symbol: 'mMaj7', intervals: [0, 3, 7, 11] },
  { symbol: 'm11', intervals: [0, 3, 7, 10, 2, 5] },
  { symbol: 'm9', intervals: [0, 3, 7, 10, 2] },
  { symbol: 'm7', intervals: [0, 3, 7, 10] },
  { symbol: 'm6', intervals: [0, 3, 7, 9] },
  { symbol: 'm', intervals: [0, 3, 7] },
  { symbol: '13', intervals: [0, 4, 7, 10, 2, 5, 9] },
  { symbol: '11', intervals: [0, 4, 7, 10, 2, 5] },
  { symbol: '9', intervals: [0, 4, 7, 10, 2] },
  { symbol: '7', intervals: [0, 4, 7, 10] },
  { symbol: '6', intervals: [0, 4, 7, 9] },
  { symbol: 'm7b5', intervals: [0, 3, 6, 10] },
  { symbol: 'dim7', intervals: [0, 3, 6, 9] },
  { symbol: 'dim', intervals: [0, 3, 6] },
  { symbol: 'aug', intervals: [0, 4, 8] },
  { symbol: 'sus4', intervals: [0, 5, 7] },
  { symbol: 'sus2', intervals: [0, 2, 7] },
  { symbol: '5', intervals: [0, 7] },
  { symbol: '', intervals: [0, 4, 7] },
]

const QUALITY_BY_KEY = new Map(
  QUALITIES.map((q) => [[...new Set(q.intervals)].sort((a, b) => a - b).join(','), q.symbol]),
)
const QUALITY_BY_SYMBOL = new Map(QUALITIES.map((q) => [q.symbol, q]))

/** Normalise the interval set of a chord: root-relative, sorted, deduplicated. */
export function normalizeIntervals(root: N, numbers: readonly N[]): number[] {
  return [...new Set(numbers.map((n) => interval(root, n)))].sort((a, b) => a - b)
}

/** Name a chord from its root and notes, or `null` when the set is not one the app knows. */
export function chordSymbol(root: N, numbers: readonly N[]): string | null {
  const ivs = normalizeIntervals(root, numbers)
  const known = QUALITY_BY_KEY.get(ivs.join(','))
  // A major triad's suffix is the empty string, so test for presence, not truthiness.
  if (known !== undefined) return nameOf(root) + known
  return null
}

export interface ChordSpec {
  readonly root: N
  readonly symbol: string
  readonly numbers: N[]
  /** Absolute numbers with the root's octave reset, e.g. `11 3 6 9` for A#7. */
  readonly relative: number[]
  readonly intervals: number[]
}

/** Build a chord from a root and a root-relative interval set. */
export function chordFromIntervals(root: N, intervals: readonly number[], symbol?: string): ChordSpec {
  const ivs = [...new Set(intervals.map((i) => mod(i, 12)))].sort((a, b) => a - b)
  const numbers = ivs.map((i) => transpose(root, i))
  return {
    root,
    symbol: symbol ?? chordSymbol(root, numbers) ?? `${nameOf(root)}?`,
    numbers,
    relative: numbers.map((n) => interval(root, n) + 1),
    intervals: ivs,
  }
}

/** Parse a chord symbol, tolerating the spellings a chord pack uses (`Cmaj6Add9`, `Bm7Add11(b5)`, `G;B`). */
export function parseChord(symbol: string): ChordSpec | null {
  const raw = symbol.trim()
  if (raw === '') return null
  // A `;` in a pack name marks a voicing variant (`G;B` = G major with B on top); the chord is the part before it.
  const body = raw.split(';')[0] ?? raw
  const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(body.replace(/\s+/g, ''))
  if (!m) return null
  const root = toNumber(m[1] + (m[2] ?? ''))
  if (root === null) return null
  const rest = m[3] ?? ''

  // A pack spelling Tonal does not know: maj6, majAdd9, minMaj9, m7Add11 …
  if (/^(maj6|6\/9)/.test(rest)) return chordFromIntervals(root, [0, 4, 7, 9, 2], '6/9')
  if (/^(majadd9|maj\(add9\)|add9maj)/.test(rest)) return chordFromIntervals(root, [0, 4, 7, 2], 'majAdd9')
  if (/^(minmaj9|mmin9|mmaj9)/.test(rest)) return chordFromIntervals(root, [0, 3, 7, 11, 2], 'mMaj9')
  if (/^(madd9|add9m)/.test(rest)) return chordFromIntervals(root, [0, 3, 7, 2], 'mAdd9')

  const ivs = intervalsFromTokens(rest)
  if (!ivs) return null
  return chordFromIntervals(root, ivs)
}

/** Read the quality and extensions of a chord symbol into root-relative semitones. */
function intervalsFromTokens(rest: string): number[] | null {
  if (rest === '') return [0, 4, 7]
  const lower = rest.toLowerCase().replace(/[()]/g, '')
  let third = 4
  let fifth = 7
  const extra: number[] = []
  let seventh: number | null = null

  if (/^m(?!aj)/.test(lower) || /^min/.test(lower)) third = 3
  if (/^(dim|o|°)/.test(lower)) { third = 3; fifth = 6 }
  if (/^(aug|\+)/.test(lower)) { fifth = 8 }
  if (/^sus2/.test(lower)) { third = 2; fifth = 7 }
  if (/^sus(4)?/.test(lower)) { third = 5; fifth = 7 }

  if (/maj7|m7$|^m7/.test(lower) === false && /7/.test(lower)) {
    // plain 7 is a dominant seventh; maj7 and m7 keep their quality
    seventh = /maj7/.test(lower) ? 11 : /^m7|m7/.test(lower) ? 10 : 10
  }
  if (/maj7|m7|dim7|dim7|m7b5|ø/.test(lower)) {
    if (/maj7/.test(lower)) seventh = 11
    else if (/m7b5|ø/.test(lower)) { third = 3; fifth = 6; seventh = 10 }
    else if (/dim7/.test(lower)) { third = 3; fifth = 6; seventh = 9 }
    else if (/m7/.test(lower)) { third = 3; seventh = 10 }
    else if (/mmaj7|mmaj7|m\(maj7\)/.test(lower)) { third = 3; seventh = 11 }
  }
  if (/maj7/.test(lower) && /^m(?!aj)/.test(lower)) seventh = 11

  // extensions beyond the seventh
  const add = (semi: number) => extra.push(semi)
  if (/add9|\(9\)|9/.test(lower) && !/b9|#9/.test(lower)) add(2)
  if (/add11|11/.test(lower)) add(5)
  if (/add13|13/.test(lower)) add(9)
  if (/add6|6/.test(lower) && !/13/.test(lower)) add(9)
  for (const mm of lower.matchAll(/([b#])(5|9|11|13)/g)) {
    const target = { 5: 7, 9: 2, 11: 5, 13: 9 }[Number(mm[2]) as 5 | 9 | 11 | 13]
    if (target === undefined) continue
    const shift = mm[1] === 'b' ? -1 : 1
    const idx = extra.indexOf(target)
    if (idx >= 0) extra.splice(idx, 1)
    if (target === 7) fifth = 7 + shift
    else if (target === 2) extra.push(2 + shift)
    else if (target === 5) extra.push(5 + shift)
    else extra.push(9 + shift)
  }

  const set = [0, third, fifth]
  if (seventh !== null) set.push(seventh)
  set.push(...extra)
  return set.map((i) => mod(i, 12))
}

// ---------------------------------------------------------------------------------------------------------------
// Keys: the chords of a scale, and the scales of a chord
// ---------------------------------------------------------------------------------------------------------------

const NOMEN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const

export interface DiatonicChord {
  readonly degree: number
  readonly roman: string
  readonly root: N
  readonly numbers: N[]
  readonly relative: number[]
  readonly symbol: string
  readonly intervals: number[]
  /** Tonic, subdominant or dominant, the way the degree usually behaves. */
  readonly function: string
}

const FUNCTION_BY_DEGREE = ['tonic', 'subdominant', 'tonic', 'subdominant', 'dominant', 'tonic', 'dominant']

function romanFor(degree: number, quality: string): string {
  const base = ROMAN[degree] ?? '?'
  if (quality.startsWith('dim') || quality === 'm7b5') return base.toLowerCase() + (quality === 'm7b5' ? 'ø' : '°')
  if (quality.startsWith('maj')) return base
  if (quality === 'aug') return base + '+'
  if (quality.startsWith('m')) return base.toLowerCase()
  return base
}

/** The chords a scale builds on its own degrees: triads and sevenths, with roman numerals. */
export interface StackOptions {
  sevenths?: boolean
  /** How the chord is stacked: in thirds (default), fourths or seconds. */
  stack?: 'thirds' | 'fourths' | 'seconds'
  /** How many notes the stack holds: 3 a triad, 4 a seventh, 5 a ninth. */
  size?: number
}

export function chordsOf(root: N, id: string, options: StackOptions = {}): DiatonicChord[] {
  const scale = BY_ID.get(id)
  if (!scale || scale.intervals.length < 3) return []
  const skip = options.stack === 'fourths' ? 3 : options.stack === 'seconds' ? 1 : 2
  const size = Math.max(3, Math.min(5, options.size ?? (options.sevenths === false ? 3 : 4)))
  // Any scale length: a pentatonic gets five chords, a diminished scale eight. The extension is long enough that
  // the highest stack still reaches its top note without wrapping past the last octave we built.
  const degrees = scale.intervals.length
  const octaves = Math.max(3, Math.ceil((degrees + (size - 1) * skip) / degrees))
  const ext = Array.from({ length: octaves }, (_, octave) => scale.intervals.map((i) => i + 12 * octave)).flat()
  const rows: DiatonicChord[] = []
  for (let degree = 0; degree < degrees; degree++) {
    const rel = Array.from({ length: size }, (_, k) => ext[degree + k * skip])
    const ivs = [...new Set(rel.map((v) => mod(v - ext[degree], 12)))].sort((a, b) => a - b)
    const numbers = ivs.map((i) => transpose(root, ext[degree] + i))
    const tertian = chordSymbol(transpose(root, ext[degree]), numbers)
    // A quartal or second stack has no tertian name; mark it with q / s rather than a question mark.
    const alias = options.stack === 'fourths' ? 'q' : options.stack === 'seconds' ? 's' : ''
    const symbol = alias !== '' ? `${nameOf(transpose(root, ext[degree]))}${alias}` : (tertian ?? `${nameOf(transpose(root, ext[degree]))}?`)
    const quality = symbol.slice(nameOf(transpose(root, ext[degree])).length)
    rows.push({
      degree,
      roman: romanFor(degree, quality),
      root: transpose(root, ext[degree]),
      numbers,
      relative: numbers.map((n) => interval(numbers[0] ?? root, n) + 1),
      symbol,
      intervals: ivs,
      function: FUNCTION_BY_DEGREE[degree % 7] ?? 'tonic',
    })
  }
  return rows
}

/** What a chord symbol is, in a key: its notes, its family, its complexity and its roman numeral. */
export interface Analysis {
  readonly symbol: string
  readonly root: N
  readonly numbers: N[]
  readonly family: string
  readonly complexity: number
  readonly roman: string
  readonly inKey: boolean
}

const FAMILY_OF: Record<string, string> = {
  '0,4,7,11': 'major seventh', '0,4,7': 'major', '0,4,7,10': 'dominant seventh', '0,3,7,11': 'minor major seventh',
  '0,3,7,10': 'minor seventh', '0,3,7': 'minor', '0,3,6,10': 'half-diminished', '0,3,6,9': 'diminished seventh',
  '0,3,6': 'diminished', '0,4,8': 'augmented', '0,5,7': 'sus4', '0,2,7': 'sus2', '0,4,8,10': 'augmented seventh',
  '0,3,7,10,14': 'minor ninth', '0,4,7,11,14': 'major ninth', '0,4,7,10,14': 'dominant ninth',
  '0,1,3,4,6,8,10': 'altered', '0,4,6,10': 'dominant flat five',
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

export function analyze(symbol: string, keyRoot: N = 1, keyMode: 'major' | 'minor' = 'major'): Analysis | null {
  const chord = parseChord(symbol)
  if (!chord) return null
  const rel = chord.intervals.join(',')
  const family = FAMILY_OF[rel] ?? (chord.intervals.length >= 5 ? 'extended' : `${chord.intervals.length}-note`)
  const scale = keyMode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
  const offset = mod(chord.root - keyRoot, 12)
  const degree = scale.indexOf(offset)
  const minorish = (chord.intervals[1] ?? 4) === 3
  return {
    symbol,
    root: chord.root,
    numbers: chord.numbers,
    family,
    complexity: chord.intervals.length,
    roman: degree >= 0 ? (minorish ? NOMEN[degree].toLowerCase() : NOMEN[degree]) : 'non-diatonic',
    inKey: degree >= 0,
  }
}

export interface ScaleMatch {
  readonly root: N
  readonly scale: ScaleDef
  readonly parent: Parent | null
  /** How many of the chord's numbers the scale contains; the scale is only listed when it contains all of them. */
  readonly covers: number
}

/** Every scale that contains all of these numbers. Ordered by the fewest notes added, then by root. */
export function scalesContaining(numbers: readonly N[], options: { sameRoot?: N; includeExotic?: boolean } = {}): ScaleMatch[] {
  const wanted = new Set(numbers.map(toPc))
  const matches: ScaleMatch[] = []
  for (const scale of SCALES) {
    // The exotic catalogue is for the scale picker and chord building, not for 'which scales fit this chord':
    // hundreds of options would drown the answer. Pass includeExotic to see them.
    if (scale.family === 'exotic' && options.includeExotic !== true) continue
    for (let root = 1; root <= 12; root++) {
      const pcs = new Set(scaleNumbers(root, scale.id).map(toPc))
      let ok = true
      for (const w of wanted) if (!pcs.has(w)) { ok = false; break }
      if (!ok) continue
      matches.push({
        root,
        scale,
        parent: parentOf(root, scale.id),
        covers: pcs.size,
      })
    }
  }
  const sameRoot = options.sameRoot
  return matches
    .sort((a, b) => {
      if (sameRoot !== undefined) {
        const aSame = a.root === sameRoot ? 0 : 1
        const bSame = b.root === sameRoot ? 0 : 1
        if (aSame !== bSame) return aSame - bSame
      }
      if (a.covers !== b.covers) return a.covers - b.covers
      if (a.root !== b.root) return a.root - b.root
      return a.scale.name.localeCompare(b.scale.name)
    })
    .slice(0, 200)
}

/** The circle of fifths as numbers, from `root` (default C = 1). */
export function circleOfFifths(root: N = 1): N[] {
  return Array.from({ length: 12 }, (_, i) => transpose(root, i * 7))
}

/** The keys around `root` in the circle: its dominant, subdominant and relative minor. */
export interface Neighbours {
  readonly dominant: N
  readonly subdominant: N
  readonly relativeMinor: N
  readonly parallelMinor: N
}

export function neighbours(root: N): Neighbours {
  return {
    dominant: transpose(root, 7),
    subdominant: transpose(root, 5),
    relativeMinor: relativeMinor(root),
    parallelMinor: transpose(root, 9),
  }
}

/** A mode's tonic for each degree of a parent, in the parent's numbers: the "range package" of a key. */
export function modeRootsOf(parentRoot: N): { roman: string; root: N; scale: ScaleDef }[] {
  const major = SCALES.find((s) => s.family === 'major' && s.rotation === 0)
  if (!major) return []
  return major.intervals.map((offset, degree) => ({
    roman: ROMAN[degree] ?? '?',
    root: transpose(parentRoot, offset),
    scale: SCALES.find((s) => s.family === 'major' && s.rotation === degree) as ScaleDef,
  }))
}

// ---------------------------------------------------------------------------------------------------------------
// Recognition: what is this chord, and what key is this in?
// ---------------------------------------------------------------------------------------------------------------

export interface IdentifiedChord {
  readonly root: N
  readonly name: string
  /** The numbers relative to the root, `1 5 8 11` for a dominant seventh. */
  readonly relative: N[]
}

/** Every chord these numbers can spell, one per possible root. */
export function identifyChords(numbers: readonly N[]): IdentifiedChord[] {
  const out: IdentifiedChord[] = []
  for (const root of numbers) {
    const name = chordSymbol(root, numbers)
    if (name === null) continue
    out.push({ root, name, relative: normalizeIntervals(root, numbers).map((i) => i + 1) as N[] })
  }
  return out
}

/** A key a set of notes or chords fits, with the Roman numeral of each input in it. */
export interface KeyMatch {
  readonly root: N
  readonly mode: 'major' | 'minor'
  readonly scale: string
  /** 1 when everything fits, lower when notes fall outside. */
  readonly score: number
  /** The Roman numeral of each input in this key, `null` when it is outside the scale. */
  readonly romans: (string | null)[]
  readonly outside: number
}

function diatonicRomans(root: N, id: string): string[] {
  return chordsOf(root, id, { sevenths: false }).map((row) => row.roman)
}

/** The keys these notes fit, best first. */
export function keysForNotes(numbers: readonly N[]): KeyMatch[] {
  const matches: KeyMatch[] = []
  for (let root = 1; root <= 12; root++) {
    for (const [mode, id] of [['major', 'major:0'], ['minor', 'major:5']] as const) {
      const scale = scaleNumbers(root, id).map(toPc)
      const romans = diatonicRomans(root, id)
      let outside = 0
      const numerals = numbers.map((n) => {
        const degree = scale.indexOf(toPc(n))
        if (degree < 0) {
          outside += 1
          return null
        }
        return romans[degree] ?? null
      })
      matches.push({
        root,
        mode,
        scale: scaleById(id)?.name ?? id,
        score: numbers.length === 0 ? 0 : 1 - outside / numbers.length,
        romans: numerals,
        outside,
      })
    }
  }
  return matches.sort((a, b) => b.score - a.score || a.outside - b.outside || a.root - b.root).slice(0, 24)
}

/** The keys a set of chords fits, best first, with each chord's Roman numeral in that key. */
export function keysForChords(chords: readonly ChordSpec[]): KeyMatch[] {
  const matches: KeyMatch[] = []
  for (let root = 1; root <= 12; root++) {
    for (const [mode, id] of [['major', 'major:0'], ['minor', 'major:5']] as const) {
      const scale = scaleNumbers(root, id).map(toPc)
      const seventh = chordsOf(root, id)
      const romans = diatonicRomans(root, id)
      let outside = 0
      const numerals = chords.map((chord) => {
        const pcs = chord.numbers.map(toPc)
        const missing = pcs.filter((pc) => !scale.includes(pc)).length
        if (missing > 0) {
          outside += missing
          return null
        }
        const exact = seventh.find(
          (row) => row.numbers.length === chord.numbers.length && row.numbers.map(toPc).sort((a, b) => a - b).join() === pcs.slice().sort((a, b) => a - b).join(),
        )
        if (exact) return exact.roman
        const degree = scale.indexOf(toPc(chord.root))
        return degree < 0 ? null : (romans[degree] ?? null)
      })
      const total = chords.reduce((sum, chord) => sum + chord.numbers.length, 0) || 1
      matches.push({
        root,
        mode,
        scale: scaleById(id)?.name ?? id,
        score: 1 - outside / total,
        romans: numerals,
        outside,
      })
    }
  }
  return matches.sort((a, b) => b.score - a.score || a.outside - b.outside || a.root - b.root).slice(0, 24)
}
