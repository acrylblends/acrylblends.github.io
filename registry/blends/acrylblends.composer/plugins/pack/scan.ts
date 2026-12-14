/**
 * Reading the Unison MIDI chord pack into an index in the 1–12 number system.
 *
 * The pack is 2,176 `.mid` files in twelve key folders, each with the same Roman-numeral structure, so it is not
 * 2,176 chords: it is ~180 shapes written out twelve times. This module reads what is actually in each file (its
 * pitch classes), reads the key from the folder, and stores both the absolute numbers and the numbers relative to
 * the key, so a shape can be moved to any key by addition alone.
 *
 * The file names are only hints: the pack writes `G;B` for an inversion, `All Triads (C Major)` for a 28-note
 * collection, and `Major Prog 7 (IV-I-iii-IVsus)` for a sequence. Nothing here trusts a name for pitches.
 */
import { readFile, readdir, rename, stat, writeFile } from 'node:fs/promises'
import { basename, join, relative, sep } from 'node:path'
import { createRequire } from 'node:module'
// `@tonejs/midi` is CommonJS: read it through require so the named class is there under Node's ESM interop.
const { Midi } = createRequire(import.meta.url)('@tonejs/midi') as typeof import('@tonejs/midi')
import type { Harmony } from '../harmony/index.ts'
import type { N } from '../harmony/engine.ts'

export type PackCategory = 'triads' | 'extended' | 'borrowed' | 'progressions' | 'other'
export type PackKind = 'chord' | 'progression' | 'collection'

export interface PackEntry {
  /** Stable id: the path inside the pack root, with forward slashes. */
  readonly id: string
  /** The major tonic of the key folder this file sits in, as a number. */
  readonly key: N
  readonly mode: 'major' | 'minor'
  readonly category: PackCategory
  readonly kind: PackKind
  /** The Roman numeral the file name gives, when it gives one. */
  readonly degree: string | null
  /** The chord (or progression) as the file names it. */
  readonly symbol: string
  /** The chord as this app reads its pitches, when it reads one. */
  readonly name: string | null
  readonly root: N | null
  /** The lowest note, as a number. */
  readonly bass: N
  /** The pitch classes in the file, ascending, 1–12. */
  readonly numbers: N[]
  /** The same set relative to `root`: `1 5 8 11` for a dominant seventh in any key. */
  readonly relative: N[]
  /** The same set relative to the key tonic, so the twelve copies coincide. */
  readonly relKey: N[]
  readonly intervals: number[]
  readonly notes: number
}

export interface PackIndex {
  readonly root: string
  readonly builtAt: string
  readonly count: number
  readonly entries: PackEntry[]
  readonly keys: { key: N; mode: 'major' | 'minor'; files: number }[]
  readonly categories: { category: PackCategory; files: number }[]
}

const CATEGORY_BY_FOLDER: Record<string, PackCategory> = {
  '1 triads': 'triads',
  '2 extended chords': 'extended',
  '3 borrowed & modal chords': 'borrowed',
  '4 progressions': 'progressions',
}

const ROMAN = /^(i{1,3}|iv|v|vi{1,2}|vii|I{1,3}|IV|V|VI{1,2}|VII)\b/

/** The key a file belongs to, from the deepest folder that names one (`04 - Eb Major - C Minor`, `02 - A Minor`). */
export function keyOf(segments: readonly string[]): { key: N; mode: 'major' | 'minor' } | null {
  for (let i = segments.length - 1; i >= 0; i--) {
    const m = /^(\d+)\s*-\s*([A-G][#b]?)\s+(major|minor)\b/i.exec(segments[i] ?? '')
    if (!m) continue
    const letter = m[2] ?? ''
    const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter[0]?.toUpperCase() ?? 'C'] ?? 0
    const accidental = letter[1] === '#' ? 1 : letter[1] === 'b' ? -1 : 0
    return { key: (((pc + accidental) % 12) + 12) % 12 + 1, mode: m[3].toLowerCase() === 'minor' ? 'minor' : 'major' }
  }
  return null
}

/** `1 Triads` → `triads`; a folder the pack adds later stays `other` rather than breaking the scan. */
export function categoryOf(segments: readonly string[]): PackCategory {
  for (const segment of segments) {
    const found = CATEGORY_BY_FOLDER[segment.trim().toLowerCase()]
    if (found) return found
  }
  return 'other'
}

/** `V - Bb7` → `{ degree: 'V', symbol: 'Bb7' }`; a progression keeps its whole name. */
export function splitName(file: string): { degree: string | null; symbol: string } {
  const base = basename(file).replace(/\.(mid|midi)$/i, '').trim()
  const m = /^([^-\s]+)\s*-\s*(.+)$/.exec(base)
  if (m && ROMAN.test(m[1] ?? '') && (m[2] ?? '').length > 0) {
    return { degree: m[1] ?? null, symbol: (m[2] ?? '').trim() }
  }
  return { degree: null, symbol: base }
}

/** A name with `All`, `Prog` or a sequence in it is not one chord. */
export function kindOf(symbol: string, category: PackCategory): PackKind {
  if (/^all\b/i.test(symbol) || /\(.*\b(i{1,3}|iv|v|vi{1,2}|vii)\b.*\)/i.test(symbol)) {
    return /^all\b/i.test(symbol) ? 'collection' : 'progression'
  }
  if (category === 'progressions' || /\bprog\b/i.test(symbol)) return 'progression'
  return 'chord'
}

/** The pitch classes of a MIDI file, in the order they sound, and the lowest note. */
export function readMidi(buffer: Uint8Array): { pcs: number[]; bass: number; notes: number } {
  const midi = new Midi(buffer)
  const notes: { midi: number; time: number }[] = []
  for (const track of midi.tracks) for (const note of track.notes) notes.push({ midi: note.midi, time: note.time })
  if (notes.length === 0) return { pcs: [], bass: 0, notes: 0 }
  notes.sort((a, b) => a.time - b.time || a.midi - b.midi)
  const seen = new Set<number>()
  const pcs: number[] = []
  for (const note of notes) {
    const pc = ((note.midi % 12) + 12) % 12
    if (seen.has(pc)) continue
    seen.add(pc)
    pcs.push(pc + 1)
  }
  const bass = notes.reduce((low, note) => Math.min(low, note.midi), 127) % 12 + 1
  return { pcs, bass, notes: notes.length }
}

/** Turn one file into an entry in numbers. */
export function entryOf(
  harmony: Harmony,
  path: string,
  root: string,
  midi: { pcs: number[]; bass: number; notes: number },
): PackEntry {
  const id = relative(root, path).split(sep).join('/')
  const segments = id.split('/')
  const where = keyOf(segments) ?? { key: 1, mode: 'major' as const }
  const category = categoryOf(segments)
  const { degree, symbol } = splitName(path)
  const kind = kindOf(symbol, category)
  const numbers = [...midi.pcs].sort((a, b) => a - b) as N[]

  // The root comes from the name when the name is readable, so an inversion keeps its chord name; otherwise the bass.
  const parsed = harmony.chord(symbol)
  const pitchSet = (xs: readonly number[]): string =>
    [...new Set(xs.map((x) => (((x - 1) % 12) + 12) % 12))].sort((a, b) => a - b).join(',')
  // The name is trusted for the root only when it describes the same pitches the file contains.
  const samePitches = parsed !== null && pitchSet(parsed.numbers) === pitchSet(numbers)
  const candidateRoot = parsed !== null && samePitches ? parsed.root : midi.bass
  const name = numbers.length > 0 && numbers.length <= 6 ? harmony.chordName(numbers, candidateRoot) : null
  const rootNumber = name !== null ? candidateRoot : (numbers.length > 0 ? midi.bass : null)
  const intervals = rootNumber === null ? [] : [...new Set(numbers.map((n) => harmony.toPc(n) - harmony.toPc(rootNumber)).map((i) => ((i % 12) + 12) % 12))].sort((a, b) => a - b)
  const relativeNumbers = rootNumber === null ? [] : intervals.map((i) => i + 1) as N[]
  const relKey = numbers.map((n) => ((((n - where.key) % 12) + 12) % 12) + 1) as N[]

  return {
    id,
    key: where.key,
    mode: where.mode,
    category,
    kind,
    degree,
    symbol,
    name,
    root: rootNumber,
    bass: midi.bass,
    numbers,
    relative: relativeNumbers,
    relKey,
    intervals,
    notes: midi.notes,
  }
}

/** Walk a pack folder and read every `.mid` file. */
export async function scanPack(root: string, harmony: Harmony): Promise<PackIndex> {
  const done = await stat(root).catch(() => null)
  if (done === null || !done.isDirectory()) throw new Error(`not a folder: ${root}`)
  const files: string[] = []
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) await walk(path)
      else if (/\.(mid|midi)$/i.test(entry.name)) files.push(path)
    }
  }
  await walk(root)
  files.sort()

  const entries: PackEntry[] = []
  for (const file of files) {
    try {
      const buffer = await readFile(file)
      entries.push(entryOf(harmony, file, root, readMidi(buffer)))
    } catch {
      // A file the pack wrote badly is left out of the index, not fatal to the scan.
    }
  }

  const keys = new Map<string, { key: N; mode: 'major' | 'minor'; files: number }>()
  const categories = new Map<PackCategory, number>()
  for (const entry of entries) {
    const id = `${entry.key} ${entry.mode}`
    const seen = keys.get(id)
    if (seen) seen.files += 1
    else keys.set(id, { key: entry.key, mode: entry.mode, files: 1 })
    categories.set(entry.category, (categories.get(entry.category) ?? 0) + 1)
  }

  return {
    root,
    builtAt: new Date().toISOString(),
    count: entries.length,
    entries,
    keys: [...keys.values()].sort((a, b) => a.key - b.key),
    categories: [...categories.entries()].map(([category, count]) => ({ category, files: count })),
  }
}

/** Write the index whole, through a temporary file and a rename, so a crash never leaves half a JSON. */
export async function writeIndex(path: string, index: PackIndex): Promise<void> {
  const temporary = `${path}.${process.pid}.tmp`
  await writeFile(temporary, JSON.stringify(index))
  await rename(temporary, path)
}
