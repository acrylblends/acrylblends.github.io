/**
 * The bridge between the editor's MIDI clip notes (seconds) and the score editor's model (ticks, 24 a quarter).
 *
 * A clip becomes a one-voice score (`ins`) in C major, 4/4, at the project's tempo; the score's two voices come back
 * merged as clip notes. Pure, and only type-imports, so the conversion has a test without a browser.
 */
/**
 * The parts of the score the bridge touches (audio/score/types.ts), written here so this module has no imports and a
 * node test can load it directly.
 */
export interface ScoreNoteLike {
  id: string
  pitch: number
  start: number
  dur: number
}

export interface ScoreLike {
  key: string
  tempo: number
  meter: [number, number]
  unit: 16 | 32
  bars: number
  sections: unknown[]
  chords: unknown[]
  voices: { vocal: ScoreNoteLike[]; ins: ScoreNoteLike[] }
  title?: string
}

/** Ticks in a quarter note (audio/score/types.ts TPQ). */
const TPQ = 24
const TICKS_PER_BAR = TPQ * 4

export interface BridgeNote {
  note: number
  startSec: number
  durationSec: number
  velocity?: number
  channel?: number
}

/** A clip's notes as a score to open in the staff editor. */
export function scoreFromClipNotes(notes: readonly BridgeNote[], bpm: number, title = ''): ScoreLike {
  const tempo = bpm > 0 ? bpm : 120
  const ticksPerSec = (TPQ * tempo) / 60
  const converted: ScoreNoteLike[] = notes.map((n, i) => {
    const start = Math.max(0, Math.round(n.startSec * ticksPerSec))
    const end = Math.max(start + 1, Math.round((n.startSec + Math.max(0.001, n.durationSec)) * ticksPerSec))
    return { id: `clip-note-${i}`, pitch: Math.max(0, Math.min(127, Math.round(n.note))), start, dur: end - start }
  }).sort((a, b) => a.start - b.start)
  const lastTick = converted.reduce((max, n) => Math.max(max, n.start + n.dur), 0)
  return {
    key: 'C',
    tempo,
    meter: [4, 4],
    unit: 16,
    bars: Math.max(1, Math.ceil(lastTick / TICKS_PER_BAR)),
    sections: [],
    chords: [],
    voices: { vocal: [], ins: converted },
    ...(title.trim() ? { title: title.trim() } : {}),
  }
}

/** The score's notes (both voices, merged and time-ordered) as clip notes in seconds. */
export function clipNotesFromScore(score: ScoreLike): BridgeNote[] {
  const tempo = score.tempo > 0 ? score.tempo : 120
  const secPerTick = 60 / tempo / TPQ
  return [...score.voices.ins, ...score.voices.vocal]
    .map((n) => ({ note: n.pitch, startSec: n.start * secPerTick, durationSec: Math.max(0.001, n.dur * secPerTick), velocity: 80, channel: 1 }))
    .sort((a, b) => a.startSec - b.startSec || a.note - b.note)
}
