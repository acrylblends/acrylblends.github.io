/**
 * MusicXML (score-partwise) in, notes in the studio's tick grid out: 24 ticks a quarter, as the score editor counts.
 * Pure string in, plain data out — no DOM, no imports — so a node test and the import button ask the same function.
 *
 * It reads the first part that has notes (the one whose name says melody/lead/vocal wins when there are several), one
 * measure at a time: attributes (divisions, key, time), notes (pitch, rest, chord, grace, ties, voice), backup/forward
 * cursors, directions for the tempo, and <harmony> for chord symbols. Ties are merged into one note, a pickup measure
 * is moved to the end of its bar (the downbeat stays the bar line), and polyphony is left to the caller (notes keep
 * their voice).
 */
export interface XmlNode {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
  text: string
}

const decodeEntities = (text: string): string =>
  text
    .replace(/&#x([0-9a-f]+);/giu, (_m, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/gu, (_m, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, '&')

/** A small XML reader: elements, attributes, text, comments and the XML/DOCTYPE prolog are enough for MusicXML. */
export function parseXml(source: string): XmlNode | null {
  const text = source.replace(/^\uFEFF/u, '')
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' }
  const stack: XmlNode[] = [root]
  let i = 0
  while (i < text.length) {
    const lt = text.indexOf('<', i)
    if (lt < 0) {
      stack[stack.length - 1]!.text += decodeEntities(text.slice(i))
      break
    }
    if (lt > i) stack[stack.length - 1]!.text += decodeEntities(text.slice(i, lt))
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4)
      i = end < 0 ? text.length : end + 3
      continue
    }
    if (text.startsWith('<![CDATA[', lt)) {
      const end = text.indexOf(']]>', lt + 9)
      stack[stack.length - 1]!.text += text.slice(lt + 9, end < 0 ? text.length : end)
      i = end < 0 ? text.length : end + 3
      continue
    }
    if (text.startsWith('<?', lt)) {
      const end = text.indexOf('?>', lt + 2)
      i = end < 0 ? text.length : end + 2
      continue
    }
    if (text.startsWith('<!', lt)) {
      const end = text.indexOf('>', lt + 2)
      i = end < 0 ? text.length : end + 1
      continue
    }
    const gt = text.indexOf('>', lt + 1)
    if (gt < 0) break
    let inner = text.slice(lt + 1, gt).trim()
    i = gt + 1
    if (inner.startsWith('/')) {
      if (stack.length > 1) stack.pop()
      continue
    }
    const selfClosing = inner.endsWith('/')
    if (selfClosing) inner = inner.slice(0, -1).trim()
    const nameMatch = /^[^\s]+/u.exec(inner)
    if (!nameMatch) continue
    const name = nameMatch[0]
    const attrs: Record<string, string> = {}
    const attrRe = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/gu
    let m: RegExpExecArray | null
    const attrText = inner.slice(name.length)
    while ((m = attrRe.exec(attrText)) !== null) attrs[m[1]!] = decodeEntities(m[3] ?? m[4] ?? '')
    const node: XmlNode = { name, attrs, children: [], text: '' }
    stack[stack.length - 1]!.children.push(node)
    if (!selfClosing) stack.push(node)
  }
  return root.children[0] ?? null
}

const child = (node: XmlNode | undefined, name: string): XmlNode | undefined => node?.children.find((c) => c.name === name)
const kids = (node: XmlNode | undefined, name: string): XmlNode[] => node?.children.filter((c) => c.name === name) ?? []
const textOf = (node: XmlNode | undefined, name: string): string => child(node, name)?.text.trim() ?? ''
const numOf = (node: XmlNode | undefined, name: string, fallback = 0): number => {
  const value = Number.parseFloat(textOf(node, name))
  return Number.isFinite(value) ? value : fallback
}

/** Ticks a quarter: the score editor's TPQ (mirrored here so this module stays free of imports). */
export const QUARTER_TICKS = 24

export interface ImportedNote {
  pitch: number
  /** Ticks from the start of the first bar. */
  startTicks: number
  durTicks: number
  /** MusicXML <voice>, '1' when it is absent. */
  voice: string
}

export interface ImportedSection {
  /** 0-based bar where the rehearsal mark stands. */
  bar: number
  /** The mark's text: `Intro`, `Verse`, `Pre-chorus`, `Chorus`, … */
  name: string
}

export interface ImportedChord {
  /** 0-based bar. */
  bar: number
  /** Beats into the bar (its own meter's beat). */
  beat: number
  name: string
}

export interface ParsedMusicXml {
  title?: string
  part: string
  partCount: number
  tempo: number
  key: string
  meter: [number, number]
  meters: { bar: number; meter: [number, number] }[]
  bars: number
  notes: ImportedNote[]
  chords: ImportedChord[]
  /** Rehearsal marks (`<rehearsal>Intro</rehearsal>`), in bar order. */
  sections: ImportedSection[]
  warnings: string[]
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

const MODE_OFFSET: Record<string, { offset: number; suffix: string }> = {
  major: { offset: 0, suffix: '' },
  ionian: { offset: 0, suffix: '' },
  minor: { offset: 9, suffix: 'm' },
  aeolian: { offset: 9, suffix: 'm' },
  dorian: { offset: 2, suffix: 'dor' },
  phrygian: { offset: 4, suffix: 'phr' },
  lydian: { offset: 7, suffix: 'lyd' },
  mixolydian: { offset: 5, suffix: 'mix' },
  locrian: { offset: 11, suffix: 'loc' },
}

/** A key from the circle of fifths and a mode, in the editor's sharp-spelling ABC form (`Dm`, `F#m`, `Ador`). */
export function keyNameOf(fifths: number, mode = 'major'): string {
  const majorPc = (((fifths * 7) % 12) + 12) % 12
  const known = MODE_OFFSET[mode.toLowerCase()] ?? MODE_OFFSET.major!
  const pc = (majorPc + known.offset) % 12
  return SHARP_NAMES[pc]! + known.suffix
}

const KIND_SUFFIX: Record<string, string> = {
  major: '',
  minor: 'm',
  augmented: 'aug',
  diminished: 'dim',
  dominant: '7',
  'major-seventh': 'maj7',
  'minor-seventh': 'm7',
  'diminished-seventh': 'dim7',
  'augmented-seventh': 'aug7',
  'half-diminished': 'm7b5',
  'major-minor': 'm(maj7)',
  'major-sixth': '6',
  'minor-sixth': 'm6',
  'dominant-ninth': '9',
  'major-ninth': 'maj9',
  'minor-ninth': 'm9',
  'dominant-11th': '11',
  'major-11th': 'maj11',
  'minor-11th': 'm11',
  'dominant-13th': '13',
  'major-13th': 'maj13',
  'minor-13th': 'm13',
  'suspended-second': 'sus2',
  'suspended-fourth': 'sus4',
  power: '5',
  none: '',
}

function pitchClassOf(step: string, alter: number): string {
  const base = STEPS[step.toUpperCase()]
  if (base === undefined) return 'C'
  const pc = (((base + Math.round(alter)) % 12) + 12) % 12
  return SHARP_NAMES[pc]!
}

function chordNameOf(harmony: XmlNode): string {
  const root = child(harmony, 'root')
  const step = textOf(root, 'root-step')
  if (!step) return ''
  const alter = numOf(root, 'root-alter', 0)
  const kind = child(harmony, 'kind')
  const kindText = kind?.attrs.text?.trim()
  const kindValue = kind?.text.trim() ?? 'major'
  const suffix = kindText && kindText.length <= 8 ? kindText : KIND_SUFFIX[kindValue] ?? ''
  const bass = child(harmony, 'bass')
  const bassStep = textOf(bass, 'bass-step')
  const slash = bassStep ? `/${pitchClassOf(bassStep, numOf(bass, 'bass-alter', 0))}` : ''
  return `${pitchClassOf(step, alter)}${suffix}${slash}`
}

const ticksOfBar = (meter: [number, number]): number => Math.max(1, Math.round((meter[0] * QUARTER_TICKS * 4) / meter[1]))
const ticksOfBeat = (meter: [number, number]): number => Math.max(1, Math.round((QUARTER_TICKS * 4) / meter[1]))

/** The note's pitch as MIDI, or null for a rest or an unreadable step. */
function midiOf(note: XmlNode): number | null {
  const pitch = child(note, 'pitch')
  if (!pitch) return null
  const step = textOf(pitch, 'step').toUpperCase()
  const base = STEPS[step]
  if (base === undefined) return null
  const alter = numOf(pitch, 'alter', 0)
  const octave = numOf(pitch, 'octave', 4)
  return 12 * (octave + 1) + base + Math.round(alter)
}

interface WorkingNote extends ImportedNote {
  openTie?: boolean
}

/** MusicXML (score-partwise) text in, the parsed notes, meter, key, tempo and chord symbols out. */
export function parseMusicXml(source: string): ParsedMusicXml {
  const root = parseXml(source)
  if (!root || root.name !== 'score-partwise') {
    if (root?.name === 'score-timewise') throw new Error('score-timewise MusicXML is not supported — save it as score-partwise')
    throw new Error('not a MusicXML score-partwise document')
  }
  const title = child(root, 'work') ? textOf(child(root, 'work'), 'work-title') : textOf(root, 'movement-title')
  const names = new Map<string, string>()
  for (const scorePart of kids(child(root, 'part-list'), 'score-part')) {
    names.set(scorePart.attrs.id ?? '', textOf(scorePart, 'part-name'))
  }
  const parts = kids(root, 'part').map((part) => ({
    id: part.attrs.id ?? '',
    name: names.get(part.attrs.id ?? '') || 'Part',
    node: part,
    hasNotes: part.children.some((measure) => measure.name === 'measure' && measure.children.some((n) => n.name === 'note' && child(n, 'pitch') !== undefined)),
  }))
  const withNotes = parts.filter((p) => p.hasNotes)
  if (withNotes.length === 0) throw new Error('the MusicXML file has no pitched notes')
  // A part named like a melody wins; otherwise the first one that has notes.
  const chosen = withNotes.find((p) => /(melody|lead|vocal|voice|solo|top)/iu.test(p.name)) ?? withNotes[0]!

  const warnings: string[] = []
  if (withNotes.length > 1) warnings.push(`the file has ${withNotes.length} parts; imported ${chosen.name}`)

  let divisions = 1
  let tempo = 0
  let fifths = 0
  let keyMode = 'major'
  let meter: [number, number] = [4, 4]
  let initialMeter: [number, number] | null = null
  const meters: { bar: number; meter: [number, number] }[] = []
  const notes: WorkingNote[] = []
  const chords: ImportedChord[] = []
  const sections: ImportedSection[] = []
  const openTies = new Map<string, WorkingNote>()
  const measures = kids(chosen.node, 'measure')
  let barStart = 0

  measures.forEach((measure, barIndex) => {
    let cursor = barStart
    let maxCursor = barStart
    let previous: { startTicks: number; pitch: number; voice: string } | null = null
    let skippedGrace = 0
    for (const node of measure.children) {
      if (node.name === 'attributes') {
        const div = textOf(node, 'divisions')
        if (div !== '') divisions = Math.max(1, Number.parseFloat(div))
        const key = child(node, 'key')
        if (key) {
          fifths = numOf(key, 'fifths', fifths)
          const mode = textOf(key, 'mode')
          if (mode) keyMode = mode
        }
        const time = child(node, 'time')
        if (time) {
          const beats = numOf(time, 'beats', NaN)
          const beatType = numOf(time, 'beat-type', NaN)
          if (Number.isFinite(beats) && Number.isFinite(beatType) && beats > 0 && beatType > 0) {
            const next: [number, number] = [beats, beatType]
            if (initialMeter === null) initialMeter = next
            if (next[0] !== meter[0] || next[1] !== meter[1]) {
              if (barIndex > 0) meters.push({ bar: barIndex, meter: next })
              meter = next
            }
          }
        }
      } else if (node.name === 'note') {
        const isGrace = child(node, 'grace') !== undefined
        const isChord = child(node, 'chord') !== undefined
        const voice = textOf(node, 'voice') || '1'
        const durationDiv = numOf(node, 'duration', 0)
        const durTicks = Math.max(0, Math.round((durationDiv * QUARTER_TICKS) / divisions))
        if (isGrace) { skippedGrace += 1; continue }
        const midi = midiOf(node)
        const start: number = isChord && previous ? previous.startTicks : cursor
        const tieTypes = new Set<string>()
        for (const tie of kids(node, 'tie')) if (tie.attrs.type) tieTypes.add(tie.attrs.type)
        for (const notations of kids(node, 'notations')) for (const tied of kids(notations, 'tied')) if (tied.attrs.type) tieTypes.add(tied.attrs.type)
        if (midi === null) {
          // rest (or a chord without a pitch): it advances the cursor like a silence
          if (!isChord) cursor += durTicks
        } else {
          const key = `${voice}:${midi}`
          const open = tieTypes.has('stop') ? openTies.get(key) : undefined
          if (open) {
            open.durTicks += durTicks
            if (tieTypes.has('start')) open.openTie = true
            else { open.openTie = false; openTies.delete(key) }
          } else {
            const note: WorkingNote = { pitch: midi, startTicks: start, durTicks, voice, openTie: tieTypes.has('start') }
            notes.push(note)
            if (tieTypes.has('start') && !tieTypes.has('stop')) openTies.set(key, note)
          }
          if (!isChord) {
            cursor += durTicks
            previous = { startTicks: start, pitch: midi, voice }
          }
        }
        maxCursor = Math.max(maxCursor, cursor)
      } else if (node.name === 'backup') {
        cursor -= Math.max(0, Math.round((numOf(node, 'duration', 0) * QUARTER_TICKS) / divisions))
      } else if (node.name === 'forward') {
        cursor += Math.max(0, Math.round((numOf(node, 'duration', 0) * QUARTER_TICKS) / divisions))
        maxCursor = Math.max(maxCursor, cursor)
      } else if (node.name === 'harmony') {
        const name = chordNameOf(node)
        if (name) chords.push({ bar: barIndex, beat: Math.max(0, (cursor - barStart) / ticksOfBeat(meter)), name })
      } else if (node.name === 'direction' || node.name === 'sound') {
        for (const sound of [node, ...kids(node, 'sound')]) {
          const t = Number.parseFloat(sound.attrs.tempo ?? '')
          if (Number.isFinite(t) && t > 0 && tempo === 0) tempo = Math.round(t)
        }
        const metronome = child(child(node, 'direction-type'), 'metronome')
        const perMinute = Number.parseFloat(textOf(metronome, 'per-minute'))
        if (Number.isFinite(perMinute) && perMinute > 0 && tempo === 0) tempo = Math.round(perMinute)
        for (const type of kids(node, 'direction-type')) {
          const mark = textOf(type, 'rehearsal').trim()
          if (mark !== '') sections.push({ bar: barIndex, name: mark })
        }
      }
    }
    // A pickup: its content is shorter than a bar, so put it at the end of bar 1 — the next measure then starts on
    // the downbeat, as the file's bars do.
    const barTicks = ticksOfBar(meter)
    const content = Math.max(0, maxCursor - barStart)
    if (barIndex === 0 && content > 0 && content < barTicks) {
      const shift = barTicks - content
      for (const note of notes) if (note.startTicks < barTicks) note.startTicks += shift
      for (const chord of chords) if (chord.bar === 0) chord.beat += shift / ticksOfBeat(meter)
      warnings.push('the pickup measure was moved to the end of bar 1')
    }
    barStart += Math.max(barTicks, content)
    if (skippedGrace > 0) warnings.push(`${skippedGrace} grace note${skippedGrace === 1 ? '' : 's'} skipped`)
  })

  notes.sort((a, b) => a.startTicks - b.startTicks || a.pitch - b.pitch)
  chords.sort((a, b) => a.bar - b.bar || a.beat - b.beat)
  const deduped = warnings.filter((w, i) => warnings.indexOf(w) === i)
  return {
    title: title || undefined,
    part: chosen.name,
    partCount: withNotes.length,
    tempo: tempo || 120,
    key: keyNameOf(fifths, keyMode),
    meter: initialMeter ?? [4, 4],
    meters,
    bars: Math.max(1, measures.length),
    notes: notes.map(({ pitch, startTicks, durTicks, voice }) => ({ pitch, startTicks, durTicks, voice })),
    chords,
    sections: sections.sort((a, b) => a.bar - b.bar),
    warnings: deduped,
  }
}
