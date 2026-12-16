/* Pivot chords: the chords two keys share, which is how a modulation lands without a bump. Everything in numbers. */

const mod = (n) => ((((n - 1) % 12) + 12) % 12) + 1

const QUALITY = {
  maj7: { intervals: [0, 4, 7, 11], label: 'maj7' },
  min7: { intervals: [0, 3, 7, 10], label: 'm7' },
  dom7: { intervals: [0, 4, 7, 10], label: '7' },
  min7b5: { intervals: [0, 3, 6, 10], label: 'm7b5' },
}

const MAJOR = [
  [0, 'maj7'], [2, 'min7'], [4, 'min7'], [5, 'maj7'], [7, 'dom7'], [9, 'min7'], [11, 'min7b5'],
]
const NATURAL_MINOR = [
  [0, 'min7'], [2, 'min7b5'], [3, 'maj7'], [5, 'min7'], [7, 'min7'], [8, 'maj7'], [10, 'dom7'],
]

/** Every diatonic seventh of a key, with its numbers in the twelve-number system. */
export function keyChords(root, mode = 'major') {
  const spec = mode === 'minor' ? NATURAL_MINOR : MAJOR
  return spec.map(([offset, quality]) => {
    const chordRoot = mod(root + offset)
    const intervals = QUALITY[quality].intervals
    return {
      root: chordRoot,
      quality,
      numbers: intervals.map((interval) => mod(chordRoot + interval)),
      label: `${chordRoot}${QUALITY[quality].label}`,
    }
  })
}

/** The chords that belong to both keys — the pivots a modulation can turn on. */
export function pivotChords(fromRoot, toRoot, fromMode = 'major', toMode = 'major') {
  const from = keyChords(fromRoot, fromMode)
  const to = keyChords(toRoot, toMode)
  const seen = new Set()
  const out = []
  for (const chord of from) {
    const key = `${chord.root}:${chord.quality}`
    if (seen.has(key)) continue
    const match = to.find((other) => other.root === chord.root && other.quality === chord.quality)
    if (match) {
      seen.add(key)
      out.push({ ...chord, inTo: match.label })
    }
  }
  return out
}
