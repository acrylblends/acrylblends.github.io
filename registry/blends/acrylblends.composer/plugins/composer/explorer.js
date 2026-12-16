/* Key explorer: what else lives in a key — the secondary dominants and their ii, their substitute dominants, and
 * the scale each chord takes. Numbers 1-12 throughout.
 */

const mod = (n) => ((((n - 1) % 12) + 12) % 12) + 1
const Q = {
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  min7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
}
const chord = (root, quality) => ({ root: mod(root), quality, numbers: Q[quality].map((i) => mod(root + i)) })

/** The seven diatonic sevenths of a key, with their roman numerals, for the four key types we offer. */
export function diatonic(root, keyType = 'major') {
  const spec = {
    major: [[0, 'maj7', 'I'], [2, 'min7', 'ii'], [4, 'min7', 'iii'], [5, 'maj7', 'IV'], [7, 'dom7', 'V'], [9, 'min7', 'vi'], [11, 'min7b5', 'vii°']],
    naturalMinor: [[0, 'min7', 'i'], [2, 'min7b5', 'ii°'], [3, 'maj7', 'III'], [5, 'min7', 'iv'], [7, 'min7', 'v'], [8, 'maj7', 'VI'], [10, 'dom7', 'VII']],
    harmonicMinor: [[0, 'min7', 'i'], [2, 'min7b5', 'ii°'], [3, 'maj7', 'III+'], [5, 'min7', 'iv'], [7, 'dom7', 'V'], [8, 'maj7', 'VI'], [11, 'dim7', 'vii°']],
    melodicMinor: [[0, 'min7', 'i'], [2, 'min7', 'ii'], [3, 'maj7', 'III+'], [5, 'dom7', 'IV'], [7, 'dom7', 'V'], [9, 'min7b5', 'vi°'], [11, 'min7b5', 'vii°']],
  }[keyType] ?? []
  return spec.map(([offset, quality, roman]) => ({ roman, ...chord(mod(root + offset), quality) }))
}

/**
 * The secondary dominants of a major key: the V of every degree but I, each with the ii that leads into it, and
 * the tritone substitute of that dominant.
 */
export function secondaryDominants(root) {
  const targets = [[2, 'ii'], [4, 'iii'], [5, 'IV'], [7, 'V'], [9, 'vi']]
  return targets.map(([offset, roman]) => {
    const target = mod(root + offset)
    const dominantRoot = mod(target + 7)
    const iiRoot = mod(dominantRoot - 5)
    return {
      of: roman,
      target,
      dominant: { label: `V/${roman}`, ...chord(dominantRoot, 'dom7') },
      ii: { label: `ii/${roman}`, ...chord(iiRoot, 'min7') },
      substitute: { label: `subV/${roman}`, ...chord(mod(dominantRoot + 6), 'dom7') },
    }
  })
}

/** The scale each degree of a key takes, by our catalogue ids. */
export function chordScales(root, keyType = 'major') {
  const ids = {
    major: ['major:0', 'major:1', 'major:2', 'major:3', 'major:4', 'major:5', 'major:6'],
    naturalMinor: ['major:5', 'major:6', 'major:0', 'major:1', 'major:2', 'major:3', 'major:4'],
    harmonicMinor: ['harmonicMinor:0', 'harmonicMinor:1', 'harmonicMinor:2', 'harmonicMinor:3', 'harmonicMinor:4', 'harmonicMinor:5', 'harmonicMinor:6'],
    melodicMinor: ['melodicMinor:0', 'melodicMinor:1', 'melodicMinor:2', 'melodicMinor:3', 'melodicMinor:4', 'melodicMinor:5', 'melodicMinor:6'],
  }[keyType] ?? []
  return diatonic(root, keyType).map((row, index) => ({ ...row, scaleId: ids[index] }))
}

/** Everything the explorer shows for a key, in one object. */
export function explore(root, keyType = 'major') {
  return {
    root: mod(root),
    keyType,
    diatonic: diatonic(root, keyType),
    secondary: keyType === 'major' ? secondaryDominants(root) : [],
    chordScales: chordScales(root, keyType),
  }
}
