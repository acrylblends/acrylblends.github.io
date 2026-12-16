/**
 * A timeline project as a MusicXML score (score-partwise, 4/4): one part per lane that holds MIDI notes, notes
 * placed on bars, rests where a lane is silent, notes split across a bar line with ties. Pure string in, string out,
 * so a test and the editor's Export button ask the same function.
 */
interface Note { note: number; startSec: number; durationSec: number; velocity?: number }
interface Clip { type?: string; timelineStart?: number; trimStart?: number; notes?: Note[] }
interface Lane { name?: string; instrument?: string; clips?: Clip[] }
interface Project { bpm?: number; lanes?: Lane[] }

const DIVISIONS = 4 // per quarter note
const BEATS_PER_BAR = 4

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const PITCH: readonly [string, number][] = [
  ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
]

function pitchXml(midi: number): string {
  const [step, alter] = PITCH[((midi % 12) + 12) % 12]!
  const octave = Math.floor(midi / 12) - 1
  return alter ? `<pitch><step>${step}</step><alter>${alter}</alter><octave>${octave}</octave></pitch>` : `<pitch><step>${step}</step><octave>${octave}</octave></pitch>`
}

interface Timed { start: number; end: number; midi: number }

/** The notes of every lane, in seconds from the project start. */
function laneNotes(lane: Lane): Timed[] {
  const out: Timed[] = []
  for (const clip of lane.clips ?? []) {
    if (clip.type !== 'midi' || !Array.isArray(clip.notes)) continue
    const base = Number(clip.timelineStart ?? 0) - Number(clip.trimStart ?? 0)
    for (const note of clip.notes) {
      const start = Math.max(0, base + Number(note.startSec ?? 0))
      const end = start + Math.max(0.01, Number(note.durationSec ?? 0.1))
      out.push({ start, end, midi: Math.max(0, Math.min(127, Math.round(note.note))) })
    }
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end)
}

/** The project as a MusicXML 4.0 document. */
export function projectToMusicXml(project: Project, title = 'Untitled'): string {
  const bpm = typeof project.bpm === 'number' && project.bpm > 0 ? project.bpm : 120
  const barSec = (60 / bpm) * BEATS_PER_BAR
  const notesPerSecond = (DIVISIONS * bpm) / 60
  const parts = (project.lanes ?? []).map((lane) => ({ lane, notes: laneNotes(lane) })).filter((p) => p.notes.length > 0)
  const lastEnd = Math.max(1, ...parts.flatMap((p) => p.notes.map((n) => n.end)))
  const measures = Math.max(1, Math.ceil(lastEnd / barSec))
  const barDiv = DIVISIONS * BEATS_PER_BAR

  const out: string[] = []
  out.push('<?xml version="1.0" encoding="UTF-8"?>')
  out.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">')
  out.push('<score-partwise version="4.0">')
  out.push(`  <work><work-title>${escapeXml(title)}</work-title></work>`)
  out.push('  <identification><encoding><software>ACRYLDAW</software></encoding></identification>')
  out.push('  <part-list>')
  parts.forEach((p, i) => {
    out.push(`    <score-part id="P${i + 1}"><part-name>${escapeXml(p.lane.name ?? `Lane ${i + 1}`)}</part-name></score-part>`)
  })
  out.push('  </part-list>')

  parts.forEach((part, index) => {
    const partId = `P${index + 1}`
    out.push(`  <part id="${partId}">`)
    for (let bar = 0; bar < measures; bar += 1) {
      const barStart = bar * barDiv
      const barEnd = barStart + barDiv
      out.push(`    <measure number="${bar + 1}">`)
      if (bar === 0) {
        out.push('      <attributes>')
        out.push(`        <divisions>${DIVISIONS}</divisions>`)
        out.push('        <key><fifths>0</fifths></key>')
        out.push(`        <time><beats>${BEATS_PER_BAR}</beats><beat-type>4</beat-type></time>`)
        out.push('        <clef><sign>G</sign><line>2</line></clef>')
        out.push('      </attributes>')
        out.push('      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + bpm + '</per-minute></metronome></direction-type><sound tempo="' + bpm + '"/></direction>')
      }
      let cursor = barStart
      for (const note of part.notes) {
        const start = Math.round(note.start * notesPerSecond)
        const end = Math.max(start + 1, Math.round(note.end * notesPerSecond))
        if (end <= barStart || start >= barEnd) continue
        const from = Math.max(start, barStart)
        const to = Math.min(end, barEnd)
        if (from > cursor) {
          out.push(`      <note><rest/><duration>${from - cursor}</duration></note>`)
          cursor = from
        }
        const duration = to - from
        if (duration <= 0) continue
        const tieStop = start < barStart ? '<tie type="stop"/>' : ''
        const tieStart = end > barEnd ? '<tie type="start"/>' : ''
        const notations = tieStop || tieStart
          ? `<notations>${tieStop}${tieStart}</notations>`
          : ''
        out.push(`      <note>${pitchXml(note.midi)}<duration>${duration}</duration>${tieStop}${tieStart}${notations}</note>`)
        cursor = to
      }
      if (cursor < barEnd) out.push(`      <note><rest/><duration>${barEnd - cursor}</duration></note>`)
      out.push('    </measure>')
    }
    out.push('  </part>')
  })
  out.push('</score-partwise>')
  return out.join('\n') + '\n'
}
