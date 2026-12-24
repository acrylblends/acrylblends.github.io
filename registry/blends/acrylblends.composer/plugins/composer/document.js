/* The document: one object holding everything a session edits — key, mode, scale, progression, chart, melody,
 * style, tempo, transpose, signature. Pure, versioned, and the only thing that gets persisted.
 */

export const VERSION = 2

export function emptyDocument() {
  return {
    version: VERSION,
    key: { root: 1, mode: 'major', scaleId: 'major:0' },
    progression: [],
    chart: '',
    melody: [],
    style: 'block',
    bpm: 100,
    transpose: 0,
    signature: '4/4',
  }
}

const clamp = (value, low, high, fallback) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.max(low, Math.min(high, Math.round(number)))
}

const MODES = ['major', 'minor']
const SIGNATURES = ['4/4', '3/4', '6/8']

/** A document from anything: unknown parts fall back, numbers are clamped, and an old version is migrated. */
export function parse(raw) {
  const base = emptyDocument()
  let source
  try {
    source = typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    return base
  }
  if (source === null || typeof source !== 'object') return base
  const key = source.key && typeof source.key === 'object' ? source.key : {}
  const progression = Array.isArray(source.progression)
    ? source.progression.filter((item) => item && Array.isArray(item.numbers) && item.numbers.length > 0)
    : []
  // Version 1 stored the chart as a parsed object; version 2 stores the text that produced it.
  const chart = typeof source.chart === 'string' ? source.chart : ''
  return {
    version: VERSION,
    key: {
      root: clamp(key.root, 1, 12, 1),
      mode: MODES.includes(key.mode) ? key.mode : base.key.mode,
      scaleId: typeof key.scaleId === 'string' && key.scaleId !== '' ? key.scaleId : base.key.scaleId,
    },
    progression,
    chart,
    // A melody entry is either a bare pitch or a recorded note { midi, time, duration } — both survive the round-trip.
    melody: Array.isArray(source.melody) ? source.melody.filter((note) => Number.isFinite(note) || (note && typeof note === 'object' && Number.isFinite(note.midi))) : [],
    style: typeof source.style === 'string' && source.style !== '' ? source.style : base.style,
    bpm: clamp(source.bpm, 40, 200, 100),
    transpose: clamp(source.transpose, -12, 12, 0),
    signature: SIGNATURES.includes(source.signature) ? source.signature : base.signature,
  }
}

export function serialize(document) {
  return JSON.stringify({ ...parse(document), version: VERSION })
}

/** A shallow update with the same normalising: update(doc, { bpm: 999 }) gives bpm 200. */
export function update(document, patch) {
  return parse({ ...parse(document), ...patch })
}

/** Apply a chord command to the progression: add/remove at an index, or move one. */
export function editProgression(document, action) {
  const doc = parse(document)
  const progression = [...doc.progression]
  if (action.type === 'add') progression.push(action.chord)
  if (action.type === 'remove') progression.splice(action.index, 1)
  if (action.type === 'move') {
    const [item] = progression.splice(action.from, 1)
    if (item !== undefined) progression.splice(Math.max(0, Math.min(progression.length, action.to)), 0, item)
  }
  if (action.type === 'replace') progression[action.index] = action.chord
  return { ...doc, progression }
}
