/* Motif development: take a kept line and grow it — repeat, transpose, invert, retrograde, sequence. A note is
 * { degree, start, duration } in scale degrees (0 = the tonic); the transforms stay in numbers, so a developed motif
 * transposes with its key and survives export.
 */

export const TRANSFORMS = ['repeat', 'transpose', 'invert', 'retrograde', 'sequence']

const span = (notes) => notes.reduce((end, note) => Math.max(end, note.start + note.duration), 0)

const shiftTime = (notes, by) => notes.map((note) => ({ ...note, start: note.start + by }))

/**
 * One transform of a line:
 * - repeat: the line again, after itself
 * - transpose: every degree moved by `steps` in the scale, wrapping at the top
 * - invert: mirrored around the middle of the scale (degree d becomes size-1-d)
 * - retrograde: the same notes in reverse order, the shape read backwards
 * - sequence: `repeats` copies, each `steps` higher and starting where the last ended
 */
export function develop(notes, kind, { scaleSize = 7, steps = 1, repeats = 2 } = {}) {
  if (!Array.isArray(notes) || notes.length === 0) return []
  const size = Math.max(3, Math.round(Number(scaleSize) || 7))
  const move = Math.round(Number(steps) || 0)
  const count = Math.max(1, Math.round(Number(repeats) || 2))
  const top = size - 1
  const wrap = (degree) => ((degree % size) + size) % size
  const end = span(notes)

  if (kind === 'repeat') return [...notes, ...shiftTime(notes, end)]
  if (kind === 'transpose') return notes.map((note) => ({ ...note, degree: wrap(note.degree + move) }))
  if (kind === 'invert') return notes.map((note) => ({ ...note, degree: top - note.degree }))
  if (kind === 'retrograde') {
    // Mirror the timing as well as the order: the first note of the new line is the last one of the old.
    return [...notes].sort((a, b) => a.start - b.start).map((note) => ({ ...note, start: end - note.start - note.duration })).sort((a, b) => a.start - b.start)
  }
  if (kind === 'sequence') {
    const out = []
    for (let copy = 0; copy < count; copy++) {
      out.push(...shiftTime(notes.map((note) => ({ ...note, degree: wrap(note.degree + move * copy) })), copy * end))
    }
    return out
  }
  return notes
}

/** A motif plan: the same line, its inversion, its retrograde, a sequence — one after another, with labels. */
export function plan(notes, kinds = ['repeat', 'transpose', 'invert', 'retrograde', 'sequence'], options = {}) {
  const out = []
  let end = 0
  for (const kind of kinds) {
    const line = develop(notes, kind, options)
    if (line.length === 0) continue
    out.push({ kind, notes: shiftTime(line, end) })
    end = Math.max(end, span(line))
  }
  return out
}
