/**
 * What a project's notes say: the key it is in, and the chord of each bar.
 *
 * The studio's notes are MIDI numbers on timeline clips; the harmony engine speaks pitch-class numbers (1 = C …
 * 12 = B). This walks the MIDI clips, weighs each pitch class by how long it sounds, and asks the engine for the key
 * that fits and the chord of each bar. Pure: no IO, used by the API and the agent's tool alike.
 */
import { chordSymbol, chordsOf, keysForNotes, nameOf, type N } from './engine.ts'

export interface HarmonyBar {
  bar: number
  startSec: number
  endSec: number
  /** The pitch classes sounding in the bar, as numbers (1 = C … 12 = B). */
  numbers: N[]
  /** The chord's symbol, e.g. "Am7", when the pitch classes make one. */
  symbol: string | null
  /** Its Roman numeral in the detected key, when it is diatonic. */
  roman: string | null
}

export interface ProjectHarmony {
  key: { root: N; name: string; mode: 'major' | 'minor'; score: number } | null
  bars: HarmonyBar[]
  /** How many notes the analysis read; 0 means nothing to analyse. */
  notes: number
  bpm: number
}

interface AnyNote { note: number; startSec: number; durationSec: number }
interface AnyClip { type?: string; timelineStart?: number; trimStart?: number; notes?: AnyNote[] }
interface AnyLane { clips?: AnyClip[] }

/** The pitch-class number of a MIDI note: 60 = C = 1, 61 = C# = 2 … */
const toNumber = (midi: number): N => (((Math.round(midi) % 12) + 12) % 12) + 1

export function analyzeProject(project: unknown): ProjectHarmony {
  const p = (project ?? {}) as { bpm?: number; lanes?: AnyLane[] }
  const bpm = typeof p.bpm === 'number' && p.bpm > 0 ? p.bpm : 120
  const barSec = (60 / bpm) * 4
  const events: { at: number; number: N; duration: number }[] = []
  for (const lane of p.lanes ?? []) {
    for (const clip of lane.clips ?? []) {
      if (clip.type !== 'midi' || !Array.isArray(clip.notes)) continue
      const base = Number(clip.timelineStart ?? 0) - Number(clip.trimStart ?? 0)
      for (const note of clip.notes) {
        if (typeof note.note !== 'number') continue
        events.push({ at: base + Number(note.startSec ?? 0), number: toNumber(note.note), duration: Math.max(0.01, Number(note.durationSec ?? 0.1)) })
      }
    }
  }
  if (events.length === 0) return { key: null, bars: [], notes: 0, bpm }

  const lastEnd = events.reduce((max, e) => Math.max(max, e.at + e.duration), 0)
  const barsCount = Math.max(1, Math.ceil(lastEnd / barSec))

  // Weighted pitch classes over the whole piece: a long note says more about the key than a passing one.
  const weights = new Map<N, number>()
  for (const e of events) weights.set(e.number, (weights.get(e.number) ?? 0) + e.duration)
  const ordered = [...weights.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)
  const keyMatches = keysForNotes(ordered)
  const bestKey = keyMatches[0] ?? null
  const key = bestKey
    ? { root: bestKey.root, name: nameOf(bestKey.root), mode: bestKey.mode, score: Math.round(bestKey.score * 100) / 100 }
    : null

  const scaleId = bestKey ? (bestKey.mode === 'major' ? 'major:0' : 'major:5') : null
  const diatonic = bestKey && scaleId ? chordsOf(bestKey.root, scaleId, { sevenths: false }) : []

  const bars: HarmonyBar[] = []
  for (let bar = 0; bar < barsCount; bar += 1) {
    const start = bar * barSec
    const end = start + barSec
    const inBar = new Map<N, number>()
    for (const e of events) {
      if (e.at >= end || e.at + e.duration <= start) continue
      const overlap = Math.min(end, e.at + e.duration) - Math.max(start, e.at)
      if (overlap > 0) inBar.set(e.number, (inBar.get(e.number) ?? 0) + overlap)
    }
    let numbers = [...inBar.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)
    // Four is as much as a chord symbol should guess from: the pad's top notes and passing tones stay out.
    if (numbers.length > 4) numbers = numbers.slice(0, 4)
    let symbol: string | null = null
    let root: N | null = null
    for (const candidate of numbers) {
      const found = chordSymbol(candidate, numbers)
      if (found) { symbol = found; root = candidate; break }
    }
    const shown = root ?? numbers[0] ?? null
    const roman = shown !== null && bestKey && diatonic.length > 0
      ? (diatonic.find((c) => c.root === shown)?.roman ?? null)
      : null
    bars.push({ bar: bar + 1, startSec: Math.round(start * 100) / 100, endSec: Math.round(end * 100) / 100, numbers, symbol, roman })
  }

  return { key, bars, notes: events.length, bpm }
}
