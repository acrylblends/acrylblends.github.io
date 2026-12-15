/* Harmonise a melody: each note becomes the root of a chord stacked in thirds from the scale, so the line is always
 * inside the key. Numbers in, numbers out.
 */

const mod = (n) => ((((n - 1) % 12) + 12) % 12) + 1

/** The index of a pitch class in a scale, or -1. */
export function degreeIndex(scale, note) {
  return scale.findIndex((step) => mod(step) === mod(note))
}

/**
 * One chord per melody note, each stacked in the scale.
 * `voices` is 3 for a triad, 4 for a seventh, 5 for a ninth; a scale shorter than that wraps with an octave.
 */
export function harmonize(melody, scale, voices = 4) {
  if (!Array.isArray(melody) || !Array.isArray(scale) || scale.length < 3) return []
  const size = Math.max(3, Math.min(5, Math.round(Number(voices) || 4)))
  return melody.map((note) => {
    const index = degreeIndex(scale, note)
    const start = index < 0 ? 0 : index
    const chord = []
    for (let voice = 0; voice < size; voice++) {
      const step = start + voice * 2
      const octave = Math.floor(step / scale.length)
      chord.push(mod(scale[step % scale.length] + octave * 12))
    }
    return { note: mod(note), chord, inScale: index >= 0 }
  })
}
