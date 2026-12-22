/* Markov melody: learn which scale degree follows which from a line you already like, then walk that table.
 *
 * The model is a first-order Markov chain: a matrix M where M[a][b] is the probability that degree b follows
 * degree a. It is counted from the take (each adjacent pair adds one), rows are normalised, and generation is a
 * walk — start at the first degree, then draw the next from the current row with a seeded random. Staying in the
 * scale is automatic because the states are scale degrees, not pitches.
 */

import { randomFrom } from './hooks.js'

/** Count adjacent degree pairs and normalise each row. */
export function transitionMatrix(notes) {
  const matrix = {}
  for (const note of notes) if (matrix[note.degree] === undefined) matrix[note.degree] = {}
  for (let i = 1; i < notes.length; i++) {
    const from = notes[i - 1].degree
    const to = notes[i].degree
    if (from === undefined || to === undefined) continue
    matrix[from][to] = (matrix[from][to] ?? 0) + 1
  }
  for (const row of Object.values(matrix)) {
    const total = Object.values(row).reduce((sum, count) => sum + count, 0)
    for (const key of Object.keys(row)) row[key] = row[key] / total
  }
  return matrix
}

/** A row of the matrix as sorted [degree, probability] pairs. */
export function row(matrix, degree) {
  return Object.entries(matrix[degree] ?? {}).map(([to, probability]) => [Number(to), probability]).sort((a, b) => a[0] - b[0])
}

/** Walk the chain: `length` degrees, starting at the line's first degree unless told otherwise. */
export function markovLine(notes, { length = 16, seed = 1, scaleSize = 7, start = null } = {}) {
  if (!Array.isArray(notes) || notes.length === 0) return []
  const matrix = transitionMatrix(notes)
  const random = randomFrom(seed)
  const order = [...new Set(notes.map((note) => note.degree))].sort((a, b) => a - b)
  let current = start ?? notes[0].degree
  const out = [{ degree: current, start: 0, duration: 1 }]
  for (let index = 1; index < Math.max(1, Math.round(Number(length) || 16)); index++) {
    const options = row(matrix, current)
    if (options.length === 0) {
      // A dead end (the last degree of the take): step to a neighbouring degree in the scale instead of stopping.
      current = Math.max(0, Math.min(scaleSize - 1, current + (random() < 0.5 ? 1 : -1)))
    } else {
      let roll = random()
      let next = options[options.length - 1][0]
      for (const [degree, probability] of options) {
        roll -= probability
        if (roll <= 0) {
          next = degree
          break
        }
      }
      current = next
    }
    out.push({ degree: current, start: index, duration: 1 })
  }
  return out
}

/** How surprising a generated line is: the mean of 1 - p(transition the take made likely) — low is idiomatic. */
export function surprise(notes, matrix) {
  if (notes.length < 2) return 0
  let sum = 0
  for (let i = 1; i < notes.length; i++) sum += 1 - (matrix[notes[i - 1].degree]?.[notes[i].degree] ?? 0)
  return Math.round((1000 * sum) / (notes.length - 1)) / 1000
}
