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
