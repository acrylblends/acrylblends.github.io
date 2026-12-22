/**
 * A tempo map at bar boundaries (4/4): the project's BPM from the start, then a new BPM from a bar on. A change is
 * either a step (the new tempo starts at its bar) or a ramp (`ramp: true`: the tempo glides linearly in time from
 * the tempo before to the new one across the bars between, reaching it at its bar). Positions of notes, clips and
 * sections stay in seconds (the studio has always stored them so); the map moves the bars — where a bar starts, how
 * long it is, where its beats fall — and it is what the MIDI export writes as tempo events. Import-free.
 */
export interface TempoChange {
  /** 0-based bar index where the new tempo starts (1 or more: bar 0 is the project's BPM). */
  bar: number
  bpm: number
  /** Ramp from the previous tempo to this one across the bars between (default: a step at the bar). */
  ramp?: boolean
}

export const TEMPO_BEATS_PER_BAR = 4
export const TEMPO_MIN = 20
export const TEMPO_MAX = 999

const finiteBpm = (bpm: number): number => (Number.isFinite(bpm) && bpm > 0 ? bpm : 120)

/** Clean changes: whole bars from 1, tempos in range, sorted, one per bar, no change that restates the tempo before. */
export function normalizeTempoMap(baseBpm: number, changes: readonly TempoChange[] | undefined): TempoChange[] {
  const base = finiteBpm(baseBpm)
  const seen = new Map<number, { bpm: number; ramp: boolean }>()
  for (const change of changes ?? []) {
    const bar = Math.floor(Number(change.bar))
    const bpm = Number(change.bpm)
    if (!Number.isFinite(bar) || bar < 1 || !Number.isFinite(bpm) || bpm < TEMPO_MIN || bpm > TEMPO_MAX) continue
    seen.set(bar, { bpm, ramp: change.ramp === true })
  }
  const out: TempoChange[] = []
  let previous = base
  for (const bar of [...seen.keys()].sort((a, b) => a - b)) {
    const { bpm, ramp } = seen.get(bar)!
    if (bpm === previous) continue
    out.push({ bar, bpm: Math.round(bpm * 1000) / 1000, ...(ramp ? { ramp: true } : {}) })
    previous = bpm
  }
  return out
}

interface Segment {
  fromBar: number
  toBar: number
  bpm0: number
  bpm1: number
  ramp: boolean
}

/** The segments the map makes: a constant (or ramped) tempo from one change to the next, then the open-ended last. */
function segmentsOf(baseBpm: number, map: readonly TempoChange[]): Segment[] {
  const segments: Segment[] = []
  let fromBar = 0
  let fromBpm = finiteBpm(baseBpm)
  for (const change of map) {
    const ramp = change.ramp === true && change.bpm !== fromBpm
    segments.push({ fromBar, toBar: change.bar, bpm0: fromBpm, bpm1: ramp ? change.bpm : fromBpm, ramp })
    fromBar = change.bar
    fromBpm = change.bpm
  }
  segments.push({ fromBar, toBar: Infinity, bpm0: fromBpm, bpm1: fromBpm, ramp: false })
  return segments
}

const segmentBeats = (segment: Segment): number => (segment.toBar - segment.fromBar) * TEMPO_BEATS_PER_BAR

/** The seconds a segment lasts (the whole span from its bar to the next change's bar). */
function segmentSeconds(segment: Segment): number {
  if (!Number.isFinite(segment.toBar)) return Infinity
  const beats = segmentBeats(segment)
  if (!segment.ramp || segment.bpm0 === segment.bpm1) return (beats * 60) / segment.bpm0
  // Linear in time: the average tempo is (bpm0 + bpm1) / 2, so the span takes 2 * beats * 60 / (bpm0 + bpm1) seconds.
  return (2 * beats * 60) / (segment.bpm0 + segment.bpm1)
}

/** The beats elapsed inside a (ramped) segment after t seconds. */
function beatsInto(segment: Segment, t: number): number {
  if (!segment.ramp || segment.bpm0 === segment.bpm1) return (t * segment.bpm0) / 60
  const T = segmentSeconds(segment)
  return (segment.bpm0 * t + ((segment.bpm1 - segment.bpm0) * t * t) / (2 * T)) / 60
}

/** The seconds into a (ramped) segment at which `beats` have elapsed (0..segmentBeats). */
function timeInto(segment: Segment, beats: number): number {
  if (!segment.ramp || segment.bpm0 === segment.bpm1) return (beats * 60) / segment.bpm0
  const T = segmentSeconds(segment)
  const a = (segment.bpm1 - segment.bpm0) / (2 * T)
  if (Math.abs(a) < 1e-12) return (beats * 60) / segment.bpm0
  return (-segment.bpm0 + Math.sqrt(segment.bpm0 * segment.bpm0 + 4 * a * beats * 60)) / (2 * a)
}

/** The tempo at the start of a bar (interpolated inside a ramp). */
export function tempoAtBar(baseBpm: number, map: readonly TempoChange[], bar: number): number {
  const segments = segmentsOf(baseBpm, map)
  for (const segment of segments) {
    if (bar < segment.toBar) {
      if (!segment.ramp || segment.bpm0 === segment.bpm1) return segment.bpm0
      const T = segmentSeconds(segment)
      return segment.bpm0 + ((segment.bpm1 - segment.bpm0) * timeInto(segment, (bar - segment.fromBar) * TEMPO_BEATS_PER_BAR)) / T
    }
  }
  return finiteBpm(baseBpm)
}

/** The second where a bar starts (bar 0 starts at 0). */
export function barStartTime(baseBpm: number, map: readonly TempoChange[], bar: number): number {
  if (bar <= 0) return 0
  let t = 0
  for (const segment of segmentsOf(baseBpm, map)) {
    if (bar <= segment.toBar) return t + timeInto(segment, (bar - segment.fromBar) * TEMPO_BEATS_PER_BAR)
    t += segmentSeconds(segment)
  }
  return t
}

/** The length of a bar in seconds (4 beats; ramps vary within a bar, so this is the bar's own span). */
export function barLengthAt(baseBpm: number, map: readonly TempoChange[], bar: number): number {
  return barStartTime(baseBpm, map, bar + 1) - barStartTime(baseBpm, map, bar)
}

/** The bar a second falls in (0-based; a time exactly on a bar line is the bar it starts). */
export function barAtTime(baseBpm: number, map: readonly TempoChange[], timeSec: number): number {
  if (timeSec <= 0) return 0
  let t = 0
  for (const segment of segmentsOf(baseBpm, map)) {
    const span = segmentSeconds(segment)
    if (timeSec < t + span) {
      const into = Math.floor(beatsInto(segment, timeSec - t) / TEMPO_BEATS_PER_BAR + 1e-9)
      return Math.min(segment.toBar, segment.fromBar + into)
    }
    t += span
  }
  return Math.floor(timeSec / 1)
}

/** The tempo at an absolute quarter-note position (interpolated inside a ramp): how a MIDI tempo event is sampled. */
export function tempoAtBeats(baseBpm: number, map: readonly TempoChange[], beats: number): number {
  if (beats <= 0) return finiteBpm(baseBpm)
  let used = 0
  for (const segment of segmentsOf(baseBpm, map)) {
    const span = segmentBeats(segment)
    if (beats < used + span) {
      if (!segment.ramp || segment.bpm0 === segment.bpm1) return segment.bpm0
      const T = segmentSeconds(segment)
      return segment.bpm0 + ((segment.bpm1 - segment.bpm0) * timeInto(segment, beats - used)) / T
    }
    used += span
  }
  return finiteBpm(baseBpm)
}

/** The absolute quarter-note position of a time under the map: how a MIDI file writes it. */
export function secondsToBeats(baseBpm: number, map: readonly TempoChange[], timeSec: number): number {
  if (timeSec <= 0) return 0
  let t = 0
  let beats = 0
  for (const segment of segmentsOf(baseBpm, map)) {
    const span = segmentSeconds(segment)
    if (timeSec < t + span) return beats + beatsInto(segment, timeSec - t)
    t += span
    beats += segmentBeats(segment)
  }
  return beats
}

/** The seconds between two bars under the map. */
export function mapSpanSeconds(baseBpm: number, map: readonly TempoChange[], fromBar: number, toBar: number): number {
  return barStartTime(baseBpm, map, toBar) - barStartTime(baseBpm, map, fromBar)
}

/** The second where an absolute quarter-note position falls under the map (the inverse of secondsToBeats). */
export function beatsToSeconds(baseBpm: number, map: readonly TempoChange[], beats: number): number {
  if (beats <= 0) return 0
  let t = 0
  let used = 0
  for (const segment of segmentsOf(baseBpm, map)) {
    const span = segmentBeats(segment)
    if (beats < used + span) return t + timeInto(segment, beats - used)
    t += segmentSeconds(segment)
    used += span
  }
  return t
}
