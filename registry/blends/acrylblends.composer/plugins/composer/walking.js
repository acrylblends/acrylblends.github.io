/* A walking line: four quarter notes per bar — the root, the third, the fifth, and a note that leads into the next
 * root. Everything in pitch classes (1-12), so a bar can be transposed by addition like any other material.
 */

const mod = (n) => ((((n - 1) % 12) + 12) % 12) + 1

/** Chord tones of the chord a bar holds, in the order root, third, fifth. */
function tonesOf(chord) {
  const numbers = [...new Set((chord.numbers ?? []).map(mod))].sort((a, b) => a - b)
  const root = mod(chord.root ?? numbers[0] ?? 1)
  const third = numbers.find((n) => mod(n - root) === 3 || mod(n - root) === 4) ?? mod(root + 4)
  const fifth = numbers.find((n) => mod(n - root) === 7) ?? mod(root + 7)
  return { root, third, fifth }
}

/**
 * The line through a progression. On the last bar the fourth note is the root again; when the next chord has the
 * same root the approach is the third, because a chromatic step into the same note goes nowhere.
 */
export function walkingBass(progression) {
  if (!Array.isArray(progression) || progression.length === 0) return []
  return progression.map((chord, index) => {
    const { root, third, fifth } = tonesOf(chord)
    const next = progression[index + 1]
    let approach
    if (next === undefined) {
      approach = root
    } else {
      const nextRoot = mod(next.root ?? next.numbers?.[0] ?? 1)
      approach = nextRoot === root ? third : mod(nextRoot - 1)
      if (approach === root || approach === fifth) approach = mod(nextRoot + 1) === root ? mod(nextRoot - 2) : mod(nextRoot + 1)
    }
    return { root, notes: [root, third, fifth, approach], approach: next === undefined ? 'root' : next.root === root ? 'third' : 'chromatic' }
  })
}
