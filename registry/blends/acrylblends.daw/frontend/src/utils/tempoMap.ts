/**
 * A tempo map at bar boundaries (4/4): the project's BPM from the start, then a new BPM from a bar on. Positions of
 * notes, clips and sections stay in seconds (the studio has always stored them so); the map moves the bars — where
 * a bar starts, how long it is, where its beats fall — and it is what the MIDI export writes as tempo events.
 * Import-free, so a test and the editor ask the same arithmetic.
 */
export interface TempoChange {
  /** 0-based bar index where the new tempo starts (1 or more: bar 0 is the project's BPM). */
  bar: number
  bpm: number
}

export const TEMPO_BEATS_PER_BAR = 4
export const TEMPO_MIN = 20
export const TEMPO_MAX = 999

/** Clean changes: whole bars from 1, tempos in range, sorted, one per bar, no change that restates the tempo before. */
export function normalizeTempoMap(baseBpm: number, changes: readonly TempoChange[] | undefined): TempoChange[] {
  const base = finiteBpm(baseBpm)
  const seen = new Map<number, number>()
  for (const change of changes ?? []) {
    const bar = Math.floor(Number(change.bar))
    const bpm = Number(change.bpm)
    if (!Number.isFinite(bar) || bar < 1 || !Number.isFinite(bpm) || bpm < TEMPO_MIN || bpm > TEMPO_MAX) continue
    seen.set(bar, bpm)
  }
  const out: TempoChange[] = []
  let previous = base
  for (const bar of [...seen.keys()].sort((a, b) => a - b)) {
    const bpm = seen.get(bar)!
    if (bpm === previous) continue
    out.push({ bar, bpm: Math.round(bpm * 1000) / 1000 })
    previous = bpm
  }
  return out
}

const finiteBpm = (bpm: number): number => (Number.isFinite(bpm) && bpm > 0 ? bpm : 120)

/** The tempo of a bar (the last change at or before it). */
export function tempoAtBar(baseBpm: number, map: readonly TempoChange[], bar: number): number {
  let bpm = finiteBpm(baseBpm)
  for (const change of map) {
    if (change.bar > bar) break
    bpm = change.bpm
  }
  return bpm
}

/** The length of a bar in seconds (4 beats of that bar's tempo). */
export function barLengthAt(baseBpm: number, map: readonly TempoChange[], bar: number): number {
  return (60 / tempoAtBar(baseBpm, map, bar)) * TEMPO_BEATS_PER_BAR
}

/** The second where a bar starts (bar 0 starts at 0). */
export function barStartTime(baseBpm: number, map: readonly TempoChange[], bar: number): number {
  if (bar <= 0) return 0
  let t = 0
  let from = 0
  let bpm = finiteBpm(baseBpm)
  for (const change of map) {
    if (change.bar >= bar) break
    t += (change.bar - from) * (60 / bpm) * TEMPO_BEATS_PER_BAR
    from = change.bar
    bpm = change.bpm
  }
  return t + (bar - from) * (60 / bpm) * TEMPO_BEATS_PER_BAR
}

/** The bar a second falls in (0-based; a time exactly on a bar line is the bar it starts). */
export function barAtTime(baseBpm: number, map: readonly TempoChange[], timeSec: number): number {
  if (timeSec <= 0) return 0
  let elapsed = timeSec
  let from = 0
  let bpm = finiteBpm(baseBpm)
  for (const change of map) {
    const barSec = (60 / bpm) * TEMPO_BEATS_PER_BAR
    const segment = (change.bar - from) * barSec
    if (elapsed < segment) return from + Math.floor(elapsed / barSec + 1e-9)
    elapsed -= segment
    from = change.bar
    bpm = change.bpm
  }
  const barSec = (60 / bpm) * TEMPO_BEATS_PER_BAR
  return from + Math.floor(elapsed / barSec + 1e-9)
}

/** The absolute quarter-note position of a time under the map: how a MIDI file writes it. */
export function secondsToBeats(baseBpm: number, map: readonly TempoChange[], timeSec: number): number {
  if (timeSec <= 0) return 0
  let elapsed = timeSec
  let from = 0
  let bpm = finiteBpm(baseBpm)
  for (const change of map) {
    const barSec = (60 / bpm) * TEMPO_BEATS_PER_BAR
    const segment = (change.bar - from) * barSec
    if (elapsed < segment) return from * TEMPO_BEATS_PER_BAR + elapsed * (bpm / 60)
    elapsed -= segment
    from = change.bar
    bpm = change.bpm
  }
  return from * TEMPO_BEATS_PER_BAR + elapsed * (bpm / 60)
}

/** The seconds between two bars under the map. */
export function mapSpanSeconds(baseBpm: number, map: readonly TempoChange[], fromBar: number, toBar: number): number {
  return barStartTime(baseBpm, map, toBar) - barStartTime(baseBpm, map, fromBar)
}

/** The second where an absolute quarter-note position falls under the map (the inverse of secondsToBeats). */
export function beatsToSeconds(baseBpm: number, map: readonly TempoChange[], beats: number): number {
  if (beats <= 0) return 0
  let remaining = beats
  let t = 0
  let from = 0
  let bpm = finiteBpm(baseBpm)
  for (const change of map) {
    const segmentBeats = (change.bar - from) * TEMPO_BEATS_PER_BAR
    if (remaining < segmentBeats) return t + remaining * (60 / bpm)
    t += (60 / bpm) * segmentBeats
    remaining -= segmentBeats
    from = change.bar
    bpm = change.bpm
  }
  return t + remaining * (60 / bpm)
}
