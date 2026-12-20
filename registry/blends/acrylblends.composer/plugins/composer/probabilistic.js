/* Probabilistic steps: a grid where each step carries a probability, and every pass through it sounds a different
 * line — seeded, so a pass you like can be found again.
 */

import { randomFrom } from './hooks.js'

/** One pass: each step sounds when its probability beats the seeded roll. A threshold of 0 or 1 is deterministic. */
export function samplePass(probabilities, seed = 1) {
  const random = randomFrom(seed)
  return probabilities.map((probability) => {
    const value = Math.max(0, Math.min(1, Number(probability) || 0))
    if (value <= 0) return 0
    if (value >= 1) return 1
    return random() < value ? 1 : 0
  })
}

/** A base pattern with a keep-probability on its onsets: how likely an onset survives into a pass. */
export function withProbability(base, keep = 0.6) {
  return base.map((step) => (step ? Math.max(0, Math.min(1, Number(keep) || 0)) : 0))
}

/** The passes: the same grid, different rolls, reproducible from (seed, pass). */
export function passes(probabilities, count = 4, seed = 1) {
  return Array.from({ length: Math.max(1, Math.round(Number(count) || 4)) }, (_, pass) => samplePass(probabilities, seed + pass * 101))
}

/** Every pass differs from the last: how much of the grid survives on average. */
export function retention(probabilities) {
  if (!Array.isArray(probabilities) || probabilities.length === 0) return 0
  return Math.round(1000 * probabilities.reduce((sum, p) => sum + Math.max(0, Math.min(1, Number(p) || 0)), 0) / probabilities.length) / 1000
}
