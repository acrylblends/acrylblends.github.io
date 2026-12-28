/**
 * MusicXML → the score editor's Score: the parsed notes routed into two monophonic voices (MusicXML voice 1 into the
 * Vocal, anything else into the Instrument), overlapping notes moved to the other voice where it is free and dropped
 * otherwise (counted), chords and meters carried over. The bar count is the file's measures.
 */
import { parseMusicXml } from './musicxmlImport'
import type { ChordSlot, Note, Score } from '../audio/score/types'

export interface MusicXmlImport {
  score: Score
  title: string
  /** Notes that stayed in the score. */
  notes: number
  /** Notes left out because both voices were busy. */
  dropped: number
  parts: number
  warnings: string[]
}

const clampPitch = (pitch: number): number => Math.min(127, Math.max(0, Math.round(pitch)))

export function musicXmlToScore(source: string, fallbackTitle = 'MusicXML import'): MusicXmlImport {
  const parsed = parseMusicXml(source)
  const vocal: Note[] = []
  const ins: Note[] = []
  const buckets = { vocal, ins }
  let dropped = 0
  const fits = (list: Note[], start: number): boolean => {
    const last = list[list.length - 1]
    return last === undefined || last.start + last.dur <= start
  }
  const sorted = [...parsed.notes].sort((a, b) => a.startTicks - b.startTicks || b.pitch - a.pitch)
  for (const note of sorted) {
    let bucket: 'vocal' | 'ins' = note.voice === '1' ? 'vocal' : 'ins'
    if (!fits(buckets[bucket], note.startTicks)) {
      const other: 'vocal' | 'ins' = bucket === 'vocal' ? 'ins' : 'vocal'
      if (fits(buckets[other], note.startTicks)) bucket = other
      else { dropped += 1; continue }
    }
    buckets[bucket].push({ id: crypto.randomUUID(), pitch: clampPitch(note.pitch), start: note.startTicks, dur: Math.max(1, note.durTicks) })
  }
  const chords: ChordSlot[] = parsed.chords.map((chord) => ({ bar: chord.bar, beat: Math.round(chord.beat * 4) / 4, name: chord.name }))
  // Rehearsal marks become sections (the score's line breaks follow them); an unknown name keeps its label.
  const sectionTypes = ['intro', 'verse', 'pre-chorus', 'chorus', 'bridge', 'interlude', 'outro'] as const
  const sections = (parsed.sections ?? []).map((mark, index, marks) => {
    const type = sectionTypes.find((known) => known === mark.name.toLowerCase().replace(/\s+/g, '-')) ?? 'verse'
    const next = marks.slice(index + 1).find((m) => m.bar > mark.bar)?.bar ?? parsed.bars
    return { id: crypto.randomUUID(), type, label: mark.name, startBar: mark.bar, bars: Math.max(1, next - mark.bar) }
  })
  const title = parsed.title ?? fallbackTitle
  const score: Score = {
    key: parsed.key,
    tempo: parsed.tempo,
    meter: parsed.meter,
    ...(parsed.meters.length > 0 ? { meters: parsed.meters } : {}),
    unit: 16,
    bars: parsed.bars,
    sections,
    chords,
    voices: { vocal, ins },
    title,
  }
  return { score, title, notes: vocal.length + ins.length, dropped, parts: parsed.partCount, warnings: parsed.warnings }
}
