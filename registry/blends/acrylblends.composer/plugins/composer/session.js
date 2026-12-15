/* The session: what a transport needs and nothing more — beats per bar, bar length, count-in, tap tempo,
 * the loop range and the mixer curve. Pure, so the scheduler can be tested without an audio context.
 */

/** Signatures we support, with the beats in a bar and the note value that gets the beat. */
export const SIGNATURES = [
  { id: '4/4', beats: 4, unit: 4, label: '4/4' },
  { id: '3/4', beats: 3, unit: 4, label: '3/4' },
  { id: '6/8', beats: 6, unit: 8, label: '6/8' },
]

export function signatureOf(id) {
  return SIGNATURES.find((signature) => signature.id === id) ?? SIGNATURES[0]
}

/** How long one beat lasts at this tempo, in seconds. The denominator scales it: a 6/8 eighth is half a quarter. */
export function beatSeconds(bpm, id = '4/4') {
  const signature = signatureOf(id)
  const quarter = 60 / clampBpm(bpm)
  return quarter * (4 / signature.unit)
}

/** One bar, in seconds. */
export function barLength(bpm, id = '4/4') {
  const signature = signatureOf(id)
  return beatSeconds(bpm, id) * signature.beats
}

/** Count-in length in seconds, for one or two bars. */
export function countInSeconds(bpm, id = '4/4', bars = 1) {
  return barLength(bpm, id) * Math.max(0, Math.min(2, bars))
}

export function clampBpm(bpm) {
  const value = Math.round(Number(bpm))
  if (!Number.isFinite(value)) return 100
  return Math.max(40, Math.min(200, value))
}

/**
 * A tempo from tap times (milliseconds, in order). The average of the intervals, ignoring a pause longer than
 * two seconds — a person stopping to think is not a tempo.
 */
export function tapTempo(times) {
  const taps = (times ?? []).map(Number).filter((time) => Number.isFinite(time))
  if (taps.length < 2) return null
  const intervals = []
  for (let i = 1; i < taps.length; i++) {
    const gap = taps[i] - taps[i - 1]
    if (gap > 30 && gap < 2000) intervals.push(gap)
  }
  if (intervals.length === 0) return null
  const average = intervals.reduce((sum, gap) => sum + gap, 0) / intervals.length
  return clampBpm(60000 / average)
}

/** The loop range, clamped to the bars that exist and ordered so `from` is never after `to`. */
export function loopRange(from, to, bars) {
  const total = Math.max(1, Math.round(Number(bars) || 1))
  let start = Math.max(1, Math.min(total, Math.round(Number(from) || 1)))
  let end = Math.max(1, Math.min(total, Math.round(Number(to) || total)))
  if (start > end) [start, end] = [end, start]
  return { from: start, to: end, bars: end - start + 1 }
}

/** A mixer fader (0–1) as a gain, with a curve that feels linear to the ear rather than to the slider. */
export function faderGain(value) {
  const fader = Math.max(0, Math.min(1, Number(value)))
  if (!Number.isFinite(fader)) return 1
  return Math.round(1000 * Math.pow(fader, 1.6)) / 1000
}

/** The bar a moment falls in, counting from 1, for the prompter and the loop. */
export function barAt(seconds, bpm, id = '4/4') {
  const length = barLength(bpm, id)
  return Math.floor(Math.max(0, seconds) / length) + 1
}
