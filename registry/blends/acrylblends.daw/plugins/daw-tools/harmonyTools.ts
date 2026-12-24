/**
 * The harmony tools' logic: read a chord, identify pitch classes, find a chord's scales, find the keys a progression
 * fits, a mood's recipe, and our own chord & progression pack. Pure wrappers around the shared harmony engine and
 * the pages' pack/identify/mood helpers, so a test can ask them without an engine or a browser.
 */
import { nameOf, parseChord, scaleById, toNumber } from '../harmony/engine.ts'
import { KEY_NAMES, PACK_MODES, chordPack, progressionPack } from '../../frontend/src/utils/harmonyPack.ts'
import { MOODS, moodBpmPct, moodChords, surpriseChoice, type Mood } from '../../frontend/src/utils/harmonyMoods.ts'
import { identifyNumbers, parseProgression, scalesForNumbers } from '../../frontend/src/utils/harmonyIdentify.ts'

const clampInt = (value: unknown, low: number, high: number, fallback: number): number => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : fallback
}
const keyLabel = (root: number, scale: string): string => `${KEY_NAMES[root - 1] ?? 'C'} ${scale}`

export function chordInfo(symbol: string): {
  symbol: string; name: string; root: number; rootName: string; numbers: number[]; intervals: number[]; relative: number[]
} {
  const spec = parseChord(String(symbol))
  if (spec === null) throw new Error(`cannot read "${String(symbol)}" as a chord symbol (try Am7, F#maj7, Bb)`)
  return { symbol: String(symbol).trim(), name: spec.symbol, root: spec.root, rootName: nameOf(spec.root), numbers: spec.numbers, intervals: spec.intervals, relative: spec.relative }
}

const cleanNumbers = (numbers: readonly unknown[]): number[] =>
  [...new Set(numbers.map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 1 && n <= 12))].sort((a, b) => a - b)

/** The keys and scales a chord symbol or a set of pitch-class numbers fits. */
export function scalesForInfo(args: { chord?: string; numbers?: readonly number[] }): {
  numbers: number[]; chord?: string; scales: { label: string; root: number; name: string; parent: string | null }[]
} {
  let numbers: number[]
  let chord: string | undefined
  if (args.chord !== undefined && String(args.chord).trim() !== '') {
    const spec = parseChord(String(args.chord))
    if (spec === null) throw new Error(`cannot read "${String(args.chord)}" as a chord symbol`)
    numbers = cleanNumbers(spec.numbers)
    chord = spec.symbol
  } else {
    numbers = cleanNumbers(args.numbers ?? [])
  }
  if (numbers.length === 0) throw new Error('give a chord symbol (chord) or at least one number 1–12 (numbers)')
  return {
    numbers,
    ...(chord !== undefined ? { chord } : {}),
    scales: scalesForNumbers(numbers, 24).map((scale) => ({ label: scale.label, root: scale.root, name: scale.name, parent: scale.parent })),
  }
}

/** Pitch-class numbers → the chords they spell, the keys and the scales they fit. */
export function identifyNumbersInfo(numbers: readonly number[]): {
  numbers: number[]
  chords: { name: string; root: number; relative: number[] }[]
  keys: { key: string; root: number; mode: string; score: number; romans: (string | null)[] }[]
  scales: { label: string; root: number; name: string; parent: string | null }[]
} {
  const set = cleanNumbers(numbers)
  if (set.length === 0) throw new Error('give at least one pitch-class number 1–12 (1 = C … 12 = B)')
  const result = identifyNumbers(set)
  return {
    numbers: set,
    chords: result.chords.map((chord) => ({ name: chord.name, root: chord.root, relative: chord.relative })),
    keys: result.keys.map((key) => ({ key: keyLabel(key.root, key.scale), root: key.root, mode: key.mode, score: Math.round(key.score * 100) / 100, romans: key.romans })),
    scales: scalesForNumbers(set, 12),
  }
}

/** A pasted chord progression (or an array of symbols) → the keys it fits with each chord's Roman numeral. */
export function keysOfProgression(text: string | readonly string[]): {
  chords: { symbol: string; name: string; numbers: number[] }[]
  unreadable: string[]
  keys: { key: string; root: number; mode: string; score: number; romans: (string | null)[] }[]
} {
  const joined = Array.isArray(text) ? text.join(' ') : String(text ?? '')
  const result = identifyProgressionText(joined)
  return {
    chords: result.parsed.chords.map((chord) => ({ symbol: chord.symbol, name: chord.name, numbers: chord.numbers })),
    unreadable: result.parsed.unreadable,
    keys: result.keys.map((key) => ({ key: keyLabel(key.root, key.scale), root: key.root, mode: key.mode, score: Math.round(key.score * 100) / 100, romans: key.romans })),
  }
}

function identifyProgressionText(text: string) {
  // identifyProgression is the page's; imported lazily to keep the import list short at the top
  return identifyProgressionImpl(text)
}
import { identifyProgression as identifyProgressionImpl } from '../../frontend/src/utils/harmonyIdentify.ts'

/** The chord rows of a pasted progression (for daw_progression): names and pitch-class numbers. */
export function progressionChords(text: string): { chords: { name: string; numbers: number[] }[]; unreadable: string[] } {
  const parsed = parseProgression(String(text ?? ''))
  return { chords: parsed.chords.map((chord) => ({ name: chord.name, numbers: chord.numbers })), unreadable: parsed.unreadable }
}

export interface MoodRecipe {
  id: string
  label: string
  mode: string
  scaleId: string
  bpm: number
  bpmPct: number
  key: string
  root: number
  progression: { romans: string[]; names: string[]; numbers: number[][] }
  hint: string
  tip: string
}

function recipe(mood: Mood, root: number): MoodRecipe {
  const chords = moodChords(root, mood)
  return {
    id: mood.id, label: mood.label, mode: scaleName(mood.scaleId), scaleId: mood.scaleId,
    bpm: mood.bpm, bpmPct: moodBpmPct(mood), key: KEY_NAMES[root - 1] ?? 'C', root,
    progression: { romans: chords.map((chord) => chord.roman), names: chords.map((chord) => chord.name), numbers: chords.map((chord) => chord.numbers) },
    hint: mood.hint,
    tip: 'daw_progression writes these chords into a project (with a style for drums and bass); daw_sketch can write a whole arrangement in this mood.',
  }
}

const scaleName = (id: string): string => PACK_MODES.find((mode) => mode.id === id)?.name ?? scaleById(id)?.name ?? id

export function resolveRoot(value: unknown): number {
  if (value === undefined || value === null || value === '') return 1
  if (typeof value === 'number') return clampInt(value, 1, 12, 1)
  const number = toNumber(String(value))
  if (number === null) throw new Error(`unknown key "${String(value)}" (use C … B or 1–12)`)
  return number
}

export function resolveModeId(value: unknown): string {
  if (value === undefined || value === null || String(value).trim() === '') return 'major:0'
  const raw = String(value).trim()
  const mode = PACK_MODES.find((item) => item.id === raw.toLowerCase() || item.name.toLowerCase() === raw.toLowerCase())
  if (mode) return mode.id
  const scale = scaleById(raw)
  if (scale) return scale.id
  throw new Error(`unknown mode "${raw}" (use Ionian … Locrian or a scale id like major:1)`)
}

/** A mood's recipe, the list of moods (when none is given), or a random key and mood with `surprise`. */
export function moodInfo(args: { mood?: string; root?: unknown; surprise?: boolean }): MoodRecipe | { moods: { id: string; label: string; mode: string; bpm: number; hint: string }[]; tip: string } {
  if (args.surprise === true) {
    const pick = surpriseChoice()
    return recipe(pick.mood, pick.root)
  }
  if (args.mood === undefined || String(args.mood).trim() === '') {
    return {
      moods: MOODS.map((mood) => ({ id: mood.id, label: mood.label, mode: scaleName(mood.scaleId), bpm: mood.bpm, hint: mood.hint })),
      tip: 'Ask again with a mood id (happy, sad, dark, epic, dreamy) or surprise: true for a random key and mood.',
    }
  }
  const wanted = String(args.mood).trim().toLowerCase()
  const mood = MOODS.find((item) => item.id === wanted || item.label.toLowerCase() === wanted)
  if (!mood) throw new Error(`no mood "${String(args.mood)}"; the moods are ${MOODS.map((item) => item.id).join(', ')}`)
  return recipe(mood, resolveRoot(args.root))
}

export interface PackArgs {
  kind?: string
  root?: unknown
  mode?: unknown
  bars?: unknown
  tonic?: boolean
  query?: string
  limit?: unknown
}

export interface PackInfo {
  pack: { keys: number; modes: string[]; chords: number; progressionsPerMode: { fromTonic: { 3: number; 4: number }; all: { 3: number; 4: number } } }
  kind: 'chords' | 'progressions'
  total: number
  showing: number
  items: Record<string, unknown>[]
  [key: string]: unknown
}

/** Our own chord & progression pack (daw_pack): search chords, or the progressions of a key and mode. */
export function packInfo(args: PackArgs): PackInfo {
  const kind: 'chords' | 'progressions' = String(args.kind ?? 'progressions').toLowerCase() === 'chords' ? 'chords' : 'progressions'
  const limit = clampInt(args.limit ?? 12, 1, 50, 12)
  const pack = { keys: 12, modes: PACK_MODES.map((mode) => mode.name), chords: 12 * 22, progressionsPerMode: { fromTonic: { 3: 49, 4: 343 }, all: { 3: 343, 4: 2401 } } }
  if (kind === 'chords') {
    const all = chordPack(undefined, String(args.query ?? ''))
    const root = args.root === undefined || args.root === null || args.root === '' ? undefined : resolveRoot(args.root)
    const rows = root === undefined ? all : all.filter((chord) => chord.root === root)
    return {
      pack, kind, total: rows.length, showing: Math.min(limit, rows.length),
      items: rows.slice(0, limit).map((chord) => ({ name: chord.name, root: chord.root, numbers: chord.numbers, relative: chord.relative, quality: chord.quality })),
    }
  }
  const root = resolveRoot(args.root)
  const modeId = resolveModeId(args.mode)
  const bars: 3 | 4 = Number(args.bars) === 3 ? 3 : 4
  const result = progressionPack(root, modeId, {
    bars, startOnTonic: args.tonic !== false, query: String(args.query ?? ''), limit,
  })
  const mode = PACK_MODES.find((item) => item.id === modeId)
  return {
    pack, kind, key: KEY_NAMES[root - 1] ?? 'C', mode: mode?.name ?? scaleById(modeId)?.name ?? modeId, bars,
    total: result.total, showing: result.items.length,
    items: result.items.map((item) => ({ romans: item.romans.join(' '), chords: item.names.join(' '), numbers: item.numbers, cadence: item.cadence })),
  }
}
