/* Euclidean rhythms: distribute k pulses over n steps as evenly as possible (Bjorklund / Toussaint). A pattern is an
 * array of 0/1; the metrics tell you how even it sounds before you play it.
 */

export function euclidean(steps, pulses) {
  const n = Math.max(1, Math.min(32, Math.round(Number(steps) || 16)))
  const k = Math.max(1, Math.min(n, Math.round(Number(pulses) || 1)))
  const pattern = []
  for (let i = 0; i < n; i++) pattern.push((i * k) % n < k ? 1 : 0)
  return pattern
}

/** Rotate a pattern by a number of steps. */
export function rotate(pattern, by) {
  const shift = ((Math.round(Number(by) || 0) % pattern.length) + pattern.length) % pattern.length
  return pattern.slice(shift).concat(pattern.slice(0, shift))
}

/** The gaps between onsets, in steps, wrapping around the end. */
export function gaps(pattern) {
  const onsets = pattern.map((value, index) => (value ? index : -1)).filter((index) => index >= 0)
  if (onsets.length === 0) return []
  return onsets.map((onset, index) => {
    const next = onsets[index + 1] ?? onsets[0] + pattern.length
    return next - onset
  })
}

/** 0..1: 1 when every gap is the same, 0 when the onsets are piled up. */
export function evenness(pattern) {
  const list = gaps(pattern)
  if (list.length < 2) return list.length === 1 ? 1 : 0
  const mean = list.reduce((sum, gap) => sum + gap, 0) / list.length
  if (mean === 0) return 0
  const deviation = list.reduce((sum, gap) => sum + Math.abs(gap - mean), 0) / list.length
  return Math.max(0, Math.min(1, 1 - deviation / mean))
}

export function density(pattern) {
  if (pattern.length === 0) return 0
  return pattern.filter(Boolean).length / pattern.length
}

export function patternString(pattern) {
  return pattern.join('')
}

/** Named patterns worth knowing, written as 16 steps. */
export const CLAVES = {
  'son clave (3-2)': '1001001000101000',
  'rumba clave (3-2)': '1001001000100010',
  'tresillo': '1001001001001000',
  'bossa': '1000100010001000',
  'sixteen': '1000000010000000',
}

/** A named pattern as 0/1 steps. */
export function clave(name) {
  return (CLAVES[name] ?? '').split('').map(Number)
}

/** The share of gaps that are a single step — how "stuttered" a rhythm is. */
export function oddness(pattern) {
  const list = gaps(pattern)
  if (list.length === 0) return 0
  return list.filter((gap) => gap === 1).length / list.length
}

/** The longest gap over the average one: 1 for a metronome, high for a rhythm full of space. */
export function depth(pattern) {
  const list = gaps(pattern)
  if (list.length === 0) return 0
  const mean = list.reduce((sum, gap) => sum + gap, 0) / list.length
  return mean === 0 ? 0 : Math.max(...list) / mean
}

/** Layer patterns over a common grid: a step sounds if any layer sounds it. */
export function layer(...patterns) {
  const length = Math.max(1, ...patterns.map((pattern) => pattern.length))
  return Array.from({ length }, (_, step) => (patterns.some((pattern) => pattern[step] === 1) ? 1 : 0))
}

/** A pattern stretched or squeezed to a meter: 16 steps over 4/4, 12 over 3/4, 24 over 6/8. */
export function inMeter(pattern, meter = '4/4') {
  const steps = meter === '3/4' ? 12 : meter === '6/8' ? 24 : 16
  const out = Array.from({ length: steps }, () => 0)
  for (const step of pattern.map((value, index) => (value ? index : -1)).filter((i) => i >= 0)) {
    const at = Math.round((step * steps) / pattern.length) % steps
    out[at] = 1
  }
  return out
}
