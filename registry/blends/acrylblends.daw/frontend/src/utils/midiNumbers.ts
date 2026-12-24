/**
 * A dropped MIDI file becomes numbers: the pitch classes it uses (1 = C … 12 = B), how often each sounds, which
 * numbers together, the turnaround, the range. Pure arithmetic on the parser's notes.
 */
export interface NumberCount {
  /** 1–12 (C … B). */
  number: number
  name: string
  count: number
}

export interface MidiNumbers {
  /** The pitch classes in use, most used first (ties by number). */
  numbers: NumberCount[]
  /** The distinct pitch classes in number order (what the scales and chords are found from). */
  set: number[]
  noteCount: number
  durationSec: number
  low: number | null
  high: number | null
  distinct: number
}

const NAMES = 'C C# D D# E F F# G G# A A# B'.split(' ')

export function midiNumbersFromNotes(notes: readonly { note: number; startSec: number; durationSec: number }[]): MidiNumbers {
  const counts = new Map<number, number>()
  let durationSec = 0
  let low: number | null = null
  let high: number | null = null
  for (const note of notes) {
    const number = (((Math.round(note.note) % 12) + 12) % 12) + 1
    counts.set(number, (counts.get(number) ?? 0) + 1)
    durationSec = Math.max(durationSec, (Number(note.startSec) || 0) + (Number(note.durationSec) || 0))
    low = low === null ? note.note : Math.min(low, note.note)
    high = high === null ? note.note : Math.max(high, note.note)
  }
  const numbers: NumberCount[] = [...counts.entries()]
    .map(([number, count]) => ({ number, name: NAMES[number - 1] ?? String(number), count }))
    .sort((a, b) => b.count - a.count || a.number - b.number)
  return {
    numbers,
    set: [...counts.keys()].sort((a, b) => a - b),
    noteCount: notes.length,
    durationSec,
    low,
    high,
    distinct: counts.size,
  }
}
