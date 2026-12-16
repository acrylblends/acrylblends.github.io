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

/** The consonant families of an interval, in semitones. */
export const CONSONANCE = {
  perfect: [0, 5, 7],
  imperfect: [3, 4, 8, 9],
  dissonant: [1, 2, 6, 10, 11],
}

export function consonanceOf(semitones) {
  const s = ((Math.round(semitones) % 12) + 12) % 12
  if (CONSONANCE.perfect.includes(s)) return 1
  if (CONSONANCE.imperfect.includes(s)) return 0.75
  return 0.25
}

const STEPS = { third: 2, sixth: 5, tenth: 2 }

/**
 * A harmony line under a melody: each note gains a voice a diatonic third, sixth or tenth above it, built from the
 * scale. A tenth is a third an octave up, so it shares the step count and adds 12 to the interval.
 */
export function intervalHarmony(melody, scale, kind = 'third', voices = 1) {
  if (!Array.isArray(melody) || !Array.isArray(scale) || scale.length < 3) return []
  const step = STEPS[kind] ?? 2
  const extra = kind === 'tenth' ? 12 : 0
  const count = Math.max(1, Math.min(3, Math.round(Number(voices) || 1)))
  return melody.map((note) => {
    const index = degreeIndex(scale, note)
    const base = index < 0 ? 0 : index
    const added = []
    const intervals = []
    for (let voice = 1; voice <= count; voice++) {
      const at = base + step * voice
      const octave = Math.floor(at / scale.length)
      const pitch = mod(scale[at % scale.length] + octave * 12 + extra)
      added.push(pitch)
      intervals.push(mod(pitch - note))
    }
    const score = intervals.length === 0 ? 0 : intervals.reduce((sum, distance) => sum + consonanceOf(distance), 0) / intervals.length
    return { note: mod(note), added, intervals, consonance: score, inScale: index >= 0 }
  })
}
