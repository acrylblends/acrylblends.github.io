/**
 * A lead-sheet chart (parsed by the harmony engine's chart reader: sections of bars, chords by their 1–12 numbers)
 * as the editor's timeline: sections in seconds and a chord pad's MIDI notes. A bar with no chords of its own (a `%`,
 * or an empty bar) plays the bar before it. Import-free, so a node test checks the arithmetic.
 */
export interface ChartChord {
  symbol: string
  /** Pitch-class numbers, 1 = C … 12 = B. */
  numbers: number[]
}

export interface ChartBarInput {
  text?: string
  repeat?: boolean
  chords?: ChartChord[]
}

export interface ChartInput {
  bars?: number
  sections?: { label?: string; bars?: ChartBarInput[] }[]
}

export interface ChartSectionPlan {
  name: string
  startSec: number
  endSec: number
}

export interface ChartNote {
  note: number
  startSec: number
  durationSec: number
  velocity: number
  channel: number
}

export interface ChartTimeline {
  sections: ChartSectionPlan[]
  notes: ChartNote[]
  bars: number
  barSec: number
  endSec: number
  /** How many chord slots were written into the chord pad. */
  chords: number
}

/** A chart longer than this is not one paste; the editor asks for a smaller one. */
export const CHART_MAX_BARS = 512

/** The chord pad's octave: 48 is C3, so the numbers 1–12 sit in the C3–B3 octave. */
const CHORD_BASE = 48

export function chartToTimeline(chart: ChartInput, bpm: number, beatsPerBar = 4): ChartTimeline {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120
  const barSec = (60 / safeBpm) * beatsPerBar
  const sections: ChartSectionPlan[] = []
  const notes: ChartNote[] = []
  let barIndex = 0
  let previous: ChartChord[] = []
  let chordsCount = 0
  for (const [sectionIndex, section] of (chart.sections ?? []).entries()) {
    const startBar = barIndex
    for (const bar of section.bars ?? []) {
      const own = (bar.chords ?? []).filter((chord) => (chord.numbers ?? []).length > 0)
      const chords = own.length > 0 ? own : previous
      if (chords.length > 0) {
        // One bar split evenly between its chords; a `.` bar (repeat) was already filled by the parser, and an empty
        // one takes the bar before it here too.
        const slot = barSec / chords.length
        chords.forEach((chord, chordIndex) => {
          const start = barIndex * barSec + chordIndex * slot
          for (const number of chord.numbers) {
            const pc = ((((number - 1) % 12) + 12) % 12)
            notes.push({
              note: CHORD_BASE + pc,
              startSec: start,
              durationSec: slot * 0.95,
              velocity: 70,
              channel: 1,
            })
          }
          chordsCount += 1
        })
        previous = chords
      }
      barIndex += 1
    }
    if (barIndex > startBar) {
      const name = (section.label ?? '').trim()
      sections.push({
        name: name || `Section ${sectionIndex + 1}`,
        startSec: startBar * barSec,
        endSec: barIndex * barSec,
      })
    }
  }
  return { sections, notes, bars: barIndex, barSec, endSec: barIndex * barSec, chords: chordsCount }
}
