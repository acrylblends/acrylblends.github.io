/* A song as a roadmap: which key it is in bar by bar, where it modulates, the chords two neighbouring keys share,
 * each chord's numeral in its own key, and the progressions it uses by name. Numbers 1-12.
 */

const mod = (n) => ((((n - 1) % 12) + 12) % 12) + 1
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const NOMEN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

const scalePcs = (root, mode) => (mode === 'minor' ? MINOR : MAJOR).map((i) => mod(root + i))
const chordPcs = (numbers) => [...new Set(numbers.map((n) => (mod(n) - 1)))]

/** How well a bar sits in a key: notes in the scale, plus the tonic and the dominant. */
function fit(numbers, root, mode) {
  const pcs = chordPcs(numbers)
  const scale = new Set(scalePcs(root, mode).map((n) => n - 1))
  const inside = pcs.filter((p) => scale.has(p)).length
  const third = (((numbers[1] ?? numbers[0]) - (numbers[0] ?? 0)) % 12 + 12) % 12
  const minorThird = third === 3
  // The tonic counts as much as the dominant: a ii–V–I in C should not be pulled to A minor by the vi chord.
  const tonic = mod(numbers[0]) === root ? (mode === 'minor' ? (minorThird ? 1 : 0) : minorThird ? 0 : 1) : 0
  const dominant = pcs.some((p) => p === (mod(root + 7) - 1)) ? 1 : 0
  return inside * 2 + tonic + dominant
}

/** The best key for one bar among the 24 keys. */
export function bestKey(numbers) {
  let best = { root: 1, mode: 'major', score: -1 }
  for (const mode of ['major', 'minor']) {
    for (let root = 1; root <= 12; root++) {
      const score = fit(numbers, root, mode)
      if (score > best.score) best = { root, mode, score }
    }
  }
  return { root: best.root, mode: best.mode }
}

/** The numeral of a chord in a key, or '?' when it is outside the scale. */
export function numeralIn(numbers, root, mode) {
  const scale = mode === 'minor' ? MINOR : MAJOR
  const rel = (((numbers[0] - root) % 12) + 12) % 12
  const degree = scale.indexOf(rel)
  if (degree < 0) return '?'
  const third = (((numbers[1] ?? numbers[0]) - numbers[0]) % 12 + 12) % 12
  const lower = third === 3
  return lower ? NOMEN[degree].toLowerCase() : NOMEN[degree]
}

/** One entry per bar, with the area it belongs to, then the areas compressed into runs. */
export function keyAreas(bars) {
  if (bars.length === 0) return []
  // Score each key over a sliding three-bar window: a lone bar's colour cannot flip the key, a real modulation
  // wins the window on both sides of the change.
  const keys = []
  for (const mode of ['major', 'minor']) for (let root = 1; root <= 12; root++) keys.push({ root, mode })
  const chosen = bars.map((_, index) => {
    let best = keys[0]
    let bestScore = -Infinity
    for (const key of keys) {
      let score = 0
      for (let i = Math.max(0, index - 1); i <= Math.min(bars.length - 1, index + 1); i++) score += fit(bars[i].numbers, key.root, key.mode)
      if (score > bestScore) {
        bestScore = score
        best = key
      }
    }
    return best
  })
  const areas = []
  chosen.forEach((key, index) => {
    const bar = bars[index].bar
    const last = areas[areas.length - 1]
    if (last && last.root === key.root && last.mode === key.mode) last.to = bar
    else areas.push({ root: key.root, mode: key.mode, from: bar, to: bar })
  })
  return areas
}

/** The chords two neighbouring key areas share — how the modulation can be turned. */
export function pivotsBetween(from, to) {
  const a = new Set(scalePcs(from.root, from.mode))
  const b = new Set(scalePcs(to.root, to.mode))
  return [...a].filter((pc) => b.has(pc)).sort((x, y) => x - y)
}

/** The named progressions present in a run of numerals: ii–V–I, ii–V, the I–vi–ii–V turnaround. */
export function namedProgressions(numerals) {
  const found = new Set()
  const text = numerals.join(' ')
  if (/\bii\s+V\s+I\b/i.test(text)) found.add('ii–V–I')
  else if (/\bii\s+V\b/i.test(text)) found.add('ii–V')
  if (/\bI\s+vi\s+ii\s+V\b/i.test(text)) found.add('I–vi–ii–V turnaround')
  return [...found]
}

/** The whole roadmap for a list of bars: areas, pivots between them, numerals and names. */
export function roadmap(bars) {
  const areas = keyAreas(bars)
  const perBar = bars.map((bar) => {
    const area = areas.find((candidate) => bar.bar >= candidate.from && bar.bar <= candidate.to)
    return { bar: bar.bar, numbers: bar.numbers, key: area, numeral: numeralIn(bar.numbers, area.root, area.mode) }
  })
  const transitions = []
  for (let i = 1; i < areas.length; i++) transitions.push({ from: areas[i - 1], to: areas[i], pivots: pivotsBetween(areas[i - 1], areas[i]) })
  const names = []
  for (const area of areas) {
    const run = perBar.filter((row) => row.key === area).map((row) => row.numeral)
    names.push({ area, names: namedProgressions(run) })
  }
  return { areas, perBar, transitions, names }
}
