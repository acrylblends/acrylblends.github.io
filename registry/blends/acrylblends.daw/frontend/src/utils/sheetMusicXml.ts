/**
 * The MusicXML viewer's own arithmetic: a parsed score's notes as the piano player schedules them (seconds at a
 * tempo scale), how long the piece runs, and the sections the sheet labels. Pure — the page and a test ask the
 * same functions.
 */
import { QUARTER_TICKS, type ParsedMusicXml } from './musicxmlImport.ts'

export interface SheetNote {
  note: number
  startSec: number
  durationSec: number
  velocity: number
  channel: number
}

/** The parsed notes in seconds at `tempoScale` (1 = the file's tempo; 0.7 = 70 % for practice). */
export function sheetNotes(parsed: ParsedMusicXml, tempoScale = 1): SheetNote[] {
  const tempo = Math.max(1, (parsed.tempo || 120) * (tempoScale > 0 ? tempoScale : 1))
  const secPerQuarter = 60 / tempo
  const out: SheetNote[] = []
  for (const note of parsed.notes) {
    out.push({
      note: note.pitch,
      startSec: (note.startTicks / QUARTER_TICKS) * secPerQuarter,
      durationSec: Math.max(0.04, (note.durTicks / QUARTER_TICKS) * secPerQuarter * 0.96),
      velocity: 82,
      channel: 1,
    })
  }
  return out.sort((a, b) => a.startSec - b.startSec || a.note - b.note)
}

/** The length of the piece in seconds (to the last note's notated end), at `tempoScale`. */
export function sheetTotalSec(parsed: ParsedMusicXml, tempoScale = 1): number {
  const tempo = Math.max(1, (parsed.tempo || 120) * (tempoScale > 0 ? tempoScale : 1))
  let end = 0
  for (const note of parsed.notes) end = Math.max(end, note.startTicks + note.durTicks)
  return (end / QUARTER_TICKS) * (60 / tempo)
}

/** The rehearsal marks as the list the viewer shows (`Intro · bar 1`, …); a bar is 1-based for people. */
export function sectionLabels(parsed: ParsedMusicXml): { bar: number; name: string }[] {
  return (parsed.sections ?? []).map((mark) => ({ bar: mark.bar + 1, name: mark.name }))
}
