/* Substitutions: other chords that could stand where this one stands. Everything is numbers, so a suggestion is
 * either transposition or a fixed shape, and nothing depends on a spelling.
 */

const mod = (n) => ((((n - 1) % 12) + 12) % 12) + 1

const chordOf = (root, intervals) => ({ root: mod(root), numbers: intervals.map((i) => mod(root + i)) })

const isMinor = (numbers) => numbers.length >= 3 && mod(numbers[1] - numbers[0] + 1) === 4
const isDominant = (numbers) => numbers.length >= 4 && mod(numbers[3] - numbers[0] + 1) === 11

/** A named suggestion: the numbers to play, and why it works. */
export function substitutions(numbers) {
  const out = []
  if (!Array.isArray(numbers) || numbers.length < 3) return out
  const root = numbers[0]

  if (isDominant(numbers)) {
    // Tritone substitution: the dominant a tritone away, same guide tones.
    out.push({ id: 'tritone', label: 'tritone', numbers: chordOf(root + 6, [0, 4, 7, 10]).numbers, why: 'shares the guide tones with this dominant' })
    // ii–V into the same target, when this chord is the V.
    out.push({ id: 'ii-v', label: 'ii–V', numbers: [...chordOf(root - 5, [0, 3, 7, 10]).numbers, ...numbers], why: 'a ii chord in front of it, the same cadence' })
    // Altered colour on the same root.
    out.push({ id: 'altered', label: 'altered', numbers: chordOf(root, [0, 4, 8, 10]).numbers, why: 'same root, the fifth flattened' })
  }

  if (isMinor(numbers)) {
    // Relative major of a minor chord sits a minor third up.
    out.push({ id: 'relative', label: 'relative major', numbers: chordOf(root + 3, [0, 4, 7, 11]).numbers, why: 'the relative major shares three notes' })
    // Minor seventh as a sus-like colour.
    out.push({ id: 'min9', label: 'minor 9', numbers: chordOf(root, [0, 3, 7, 10, 14]).numbers, why: 'the same chord with the ninth on top' })
  }

  if (!isMinor(numbers) && !isDominant(numbers)) {
    out.push({ id: 'relative', label: 'relative minor', numbers: chordOf(root - 3, [0, 3, 7, 10]).numbers, why: 'the relative minor shares three notes' })
    out.push({ id: 'maj7sharp11', label: 'major 7 #11', numbers: chordOf(root, [0, 4, 11, 18]).numbers, why: 'a lydian colour on the same root' })
  }

  // A tritone is never far away: the dominant of the key a semitone above.
  out.push({ id: 'flat-two', label: 'bII7', numbers: chordOf(root + 1, [0, 4, 7, 10]).numbers, why: 'a dominant a semitone up, the classic pivot' })

  // Deduplicate by the numbers, keeping the first reason.
  const seen = new Set()
  return out.filter((suggestion) => {
    const key = suggestion.numbers.join(',')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
