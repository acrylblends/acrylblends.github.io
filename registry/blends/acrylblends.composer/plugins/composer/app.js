/* ACRYL Composer — the page, in numbers. No framework, no build step. */

import { barsFor, endsAt, fromMidiNotes, fromNumbers, laneOf, rateItems, shiftItems, soundingLanes, transposeNumbers } from './roll.js'
import { MOODS, barSeconds, clampBpm, chordsFor, randomChoice } from './moods.js'
import { borrowed, duplicate, melodyKeys, move, quantize, remove } from './arrange.js'
import { STYLES, barEvents, styleById } from './patterns.js'
import { hooksOnGroove, syllables, toMidi, variations } from './hooks.js'
import { createPiano } from './piano.js'
import { barLength, beatSeconds, faderGain, loopRange, signatureOf, tapTempo } from './session.js'
import { rootless, soWhat, voiceLead, voicingsFor } from './voicings.js'
import { substitutions } from './reharmonize.js'
import { harmonize, intervalHarmony } from './harmonize.js'
import { TOUR } from './tour.js'
import { defaultTracks, effectiveGain, setGain, toggleMute } from './tracks.js'
import { INSTRUMENTS, instrumentOf } from './instruments.js'
import { walkingBass } from './walking.js'
import { CLAVES, clave, depth, euclidean, evenness, oddness, patternString } from './rhythm.js'
import { explore } from './explorer.js'
import { roadmap } from './roadmap.js'
import { patternOver, semitone } from './notePatterns.js'
import { boldness, writeMelody } from './melody.js'
import { develop } from './motif.js'
import { samplePass, withProbability } from './probabilistic.js'
import { markovLine } from './markov.js'
import { emptyDocument, parse as parseDocument, serialize as serializeDocument } from './document.js'
import { filterCommands } from './commands.js'

const BASE = window.__BASE__ ?? ''
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const nameOf = (n) => NAMES[(((n - 1) % 12) + 12) % 12]
const $ = (id) => document.getElementById(id)

// The working state: the document's fields are accessors over one document object, so there is one place the key,
// the progression, the melody, style, tempo, transpose and signature live — no copies to drift apart.
const state = { sevenths: true, stack: 'thirds', chordSize: 4, keyType: 'major', harmonyKind: 'stacked', tempo: 100, loop: false, metronome: false, key: null, picking: false, picked: [], bass: false, recording: false,
  countIn: true, loopRange: false, loopFrom: 1, loopTo: 4, walking: false,
  mix: { chords: 1, bass: 1, drums: 1, melody: 1 }, tracks: defaultTracks(), selected: null }

let workDoc = emptyDocument()
const bind = (key, read, write) => Object.defineProperty(state, key, { get: read, set: write, enumerable: true })
bind('root', () => workDoc.key.root, (v) => { workDoc.key.root = Number(v) || 1 })
bind('mode', () => workDoc.key.mode, (v) => { workDoc.key.mode = v === 'minor' ? 'minor' : 'major' })
bind('scaleId', () => workDoc.key.scaleId, (v) => { workDoc.key.scaleId = String(v) })
bind('progression', () => workDoc.progression, (v) => { workDoc.progression = Array.isArray(v) ? v : [] })
bind('melody', () => workDoc.melody, (v) => { workDoc.melody = Array.isArray(v) ? v : [] })
bind('style', () => workDoc.style, (v) => { workDoc.style = String(v) })
bind('bpm', () => workDoc.bpm, (v) => { workDoc.bpm = Number(v) || 100 })
bind('transpose', () => workDoc.transpose, (v) => { workDoc.transpose = Number(v) || 0 })
bind('signature', () => workDoc.signature, (v) => { workDoc.signature = String(v) })
bind('chartText', () => workDoc.chart, (v) => { workDoc.chart = String(v) })

/** The falling-note roll: what is playing, when it started, and how long it lasts. */
const roll = { items: null, label: '', startedAt: 0 }

/** How much faster than written the app plays (tempo 100% = 1). */
const rate = () => Math.max(0.25, Math.min(3, state.tempo / 100))
/** The tempo and the transpose applied to a set of roll items. */
const shaped = (items) => shiftItems(rateItems(items, rate()), state.transpose)

// ---------------------------------------------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------------------------------------------

async function getJSON(url) {
  const response = await fetch(url)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? `${response.status}`)
  return body
}

const post = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

// ---------------------------------------------------------------------------------------------------------------
// Sound: a small additive synth, so a chord or a pack file can be heard without samples
// ---------------------------------------------------------------------------------------------------------------

let audio
/** The sampled piano, loaded on the first sound. Until it is ready, the synth answers. */
let piano = null

async function loadPiano(context) {
  if (piano !== null) return piano
  piano = createPiano(context, `${BASE}/piano`)
  piano.load()
  return piano
}

function actx() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)()
  if (audio.state === 'suspended') audio.resume().catch(() => undefined)
  loadPiano(audio).catch(() => undefined)
  return audio
}
const frequency = (midi) => 440 * Math.pow(2, (midi - 69) / 12)
const midiOf = (number) => 59 + number

/** Play one note: the sampled piano when asked for it, otherwise the instrument's partials. */
function voice(context, midi, at, duration, gain = 0.16, instrumentId = 'piano') {
  const instrument = instrumentOf(instrumentId)
  if (instrument.kind === 'sampled' && piano !== null && piano.ready() && piano.play(midi, at, duration, gain * 3)) return
  const amp = context.createGain()
  const shared = Math.max(0.02, duration - 0.03)
  amp.gain.setValueAtTime(0.0001, at)
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * (instrument.kind === 'synth' ? 1.4 : 1)), at + 0.012)
  amp.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  amp.connect(context.destination)
  const waves = instrument.kind === 'synth' ? instrument.waves : [{ type: 'triangle', ratio: 1, gain: 1 }]
  for (const wave of waves) {
    const osc = context.createOscillator()
    osc.type = wave.type
    osc.frequency.value = frequency(midi) * wave.ratio
    osc.detune.value = instrument.kind === 'synth' && wave.ratio === 1.006 ? 4 : 0
    const level = context.createGain()
    level.gain.value = wave.gain
    osc.connect(level).connect(amp)
    osc.start(at)
    osc.stop(at + shared + 0.05)
  }
}

function beginRoll(items, label, lead = 0.04) {
  roll.items = items
  roll.label = label
  roll.startedAt = performance.now() / 1000 + lead
}

function playChord(numbers, label) {
  const context = actx()
  const at = context.currentTime + 0.02
  const duration = 1.1 / rate()
  numbers.forEach((n, i) => voice(context, midiOf(n) + state.transpose, at + i * 0.006, duration, 0.12))
  const moved = transposeNumbers(numbers, state.transpose)
  beginRoll(shaped(fromNumbers(numbers, duration)), label ?? `${moved.map(nameOf).join(' ')} · ${moved.join(' ')}`)
}

function playSequence(chords, gap = 1.05, label) {
  const context = actx()
  const at = context.currentTime + 0.05
  const items = []
  const step = gap / rate()
  chords.forEach((numbers, index) => {
    numbers.forEach((n, i) => voice(context, midiOf(n) + state.transpose, at + index * step + i * 0.004, step * 0.9, 0.1))
    for (const n of numbers) items.push({ lane: laneOf(n - 1 + state.transpose), start: index * step, duration: step * 0.9 })
  })
  beginRoll(items, label ?? `${chords.length} notes`)
}

function playTimeline(notes, tempoScale = 1, label) {
  const context = actx()
  const start = context.currentTime + 0.05
  const speed = tempoScale / rate()
  for (const note of notes) {
    voice(context, note.midi + state.transpose, start + note.time * speed, Math.max(0.08, note.duration * speed), 0.1)
  }
  const items = shiftItems(rateItems(fromMidiNotes(notes), rate() / tempoScale), state.transpose)
  beginRoll(items, label ?? `pack file · ${items.length} notes`)
}

/** A noise buffer for the snare and the hat, made once. */
let noise = null
function noiseBuffer(context) {
  if (noise !== null) return noise
  const buffer = context.createBuffer(1, context.sampleRate * 0.2, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise = buffer
  return buffer
}

/** One drum hit: a sine drop for the kick, noise for the snare and the hat. */
function drumHit(context, kind, at, gain = 0.5) {
  if (kind === 'kick') {
    const osc = context.createOscillator()
    const amp = context.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(120, at)
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.12)
    amp.gain.setValueAtTime(gain * 0.9, at)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
    osc.connect(amp).connect(context.destination)
    osc.start(at)
    osc.stop(at + 0.2)
    return
  }
  const source = context.createBufferSource()
  source.buffer = noiseBuffer(context)
  const filter = context.createBiquadFilter()
  filter.type = kind === 'hat' ? 'highpass' : 'bandpass'
  filter.frequency.value = kind === 'hat' ? 7000 : 1800
  const amp = context.createGain()
  const length = kind === 'hat' ? 0.04 : 0.14
  amp.gain.setValueAtTime(gain * (kind === 'hat' ? 0.18 : 0.35), at)
  amp.gain.exponentialRampToValueAtTime(0.0001, at + length)
  source.connect(filter).connect(amp).connect(context.destination)
  source.start(at)
  source.stop(at + length + 0.02)
}

/** Light the twelve number keys under the roll for the notes sounding now. */
/** What is playing now, and what comes next. */
function prompt(now, next = '') {
  const el = $('prompter')
  if (!el) return
  el.innerHTML = `<span class="now">${now}</span><span class="next muted">${next}</span>`
}

function lightKeys(lanes) {
  const keys = $('keys12')
  if (!keys) return
  for (let i = 0; i < 12; i++) keys.children[i]?.classList.toggle('lit', lanes.has(i))
}

/** Draw the roll: lanes, falling bars, the playhead, and the keys. */
function drawRoll() {
  const canvas = $('roll')
  if (!canvas) {
    requestAnimationFrame(drawRoll)
    return
  }
  const context = canvas.getContext('2d')
  const ratio = window.devicePixelRatio || 1
  const width = canvas.clientWidth || 900
  const height = 170
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)

  const style = getComputedStyle(document.documentElement)
  const accent = style.getPropertyValue('--accent').trim() || '#60a5fa'
  const border = style.getPropertyValue('--border').trim() || '#374151'

  const lane = width / 12
  context.strokeStyle = border
  context.globalAlpha = 0.45
  context.lineWidth = 1
  for (let i = 1; i < 12; i++) {
    context.beginPath()
    context.moveTo(i * lane, 0)
    context.lineTo(i * lane, height)
    context.stroke()
  }
  context.globalAlpha = 1

  if (!roll.items) {
    lightKeys(new Set())
    requestAnimationFrame(drawRoll)
    return
  }

  const now = performance.now() / 1000 - roll.startedAt
  for (const bar of barsFor(roll.items, now, width, height)) {
    context.globalAlpha = bar.sounding ? 0.95 : 0.5
    context.fillStyle = accent
    context.beginPath()
    context.roundRect(bar.x, bar.y, bar.width, bar.height, 4)
    context.fill()
  }
  context.globalAlpha = 1

  context.strokeStyle = accent
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(0, height - 1)
  context.lineTo(width, height - 1)
  context.stroke()

  lightKeys(soundingLanes(roll.items, now))
  $('roll-label').textContent = `· ${roll.label}`
  if (now > endsAt(roll.items) + 0.9) {
    roll.items = null
    lightKeys(new Set())
    $('roll-label').textContent = '· nothing yet'
  }
  requestAnimationFrame(drawRoll)
}

// ---------------------------------------------------------------------------------------------------------------
// The circle of fifths
// ---------------------------------------------------------------------------------------------------------------

function wedge(cx, cy, outer, inner, a0, a1) {
  const p = (radius, angle) => [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
  const [x0, y0] = p(outer, a0)
  const [x1, y1] = p(outer, a1)
  const [x2, y2] = p(inner, a1)
  const [x3, y3] = p(inner, a0)
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${outer},${outer} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)} L${x2.toFixed(2)},${y2.toFixed(2)} A${inner},${inner} 0 ${large} 0 ${x3.toFixed(2)},${y3.toFixed(2)} Z`
}

function renderWheel() {
  const cx = 132
  const cy = 132
  const outer = 126
  const majorInner = 92
  const minorOuter = 88
  const minorInner = 56
  const parts = []
  for (let i = 0; i < 12; i++) {
    const pc = (i * 7) % 12
    const majorNumber = pc + 1
    const minorNumber = ((pc + 9) % 12) + 1
    const a0 = ((i * 30 - 90 - 14.5) * Math.PI) / 180
    const a1 = ((i * 30 - 90 + 14.5) * Math.PI) / 180
    const mid = ((i * 30 - 90) * Math.PI) / 180
    const isRoot = majorNumber === state.root && state.mode === 'major'
    const isMinor = minorNumber === state.root && state.mode === 'minor'
    const neighbour = state.mode === 'major' && (majorNumber === ((state.root + 6) % 12) + 1 || majorNumber === ((state.root + 4) % 12) + 1)
    parts.push(
      `<path d="${wedge(cx, cy, outer, majorInner, a0, a1)}" class="seg major${isRoot ? ' on' : ''}${neighbour ? ' near' : ''}" data-root="${majorNumber}" data-mode="major"></path>`,
    )
    parts.push(
      `<path d="${wedge(cx, cy, minorOuter, minorInner, a0, a1)}" class="seg minor${isMinor ? ' on' : ''}" data-root="${minorNumber}" data-mode="minor"></path>`,
    )
    const lx = cx + ((outer + majorInner) / 2) * Math.cos(mid)
    const ly = cy + ((outer + majorInner) / 2) * Math.sin(mid)
    const mx = cx + ((minorOuter + minorInner) / 2) * Math.cos(mid)
    const my = cy + ((minorOuter + minorInner) / 2) * Math.sin(mid)
    parts.push(`<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" class="lbl major">${nameOf(majorNumber)}<tspan class="num" dx="2">${majorNumber}</tspan></text>`)
    parts.push(`<text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}" class="lbl minor">${majorNumber === minorNumber ? '' : nameOf(minorNumber)}m</text>`)
  }
  parts.push(`<text x="${cx}" y="${cy + 4}" class="hub">${nameOf(state.root)} ${state.root}</text>`)
  $('wheel').innerHTML = `<svg viewBox="0 0 264 264" role="img" aria-label="circle of fifths">${parts.join('')}</svg>`
  for (const path of $('wheel').querySelectorAll('path.seg')) {
    path.addEventListener('click', () => {
      state.root = Number(path.dataset.root)
      state.mode = path.dataset.mode
      $('root').value = String(state.root)
      $('mode').value = state.mode
      refresh()
    })
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The key: its scale, its chords, its modes, its progressions
// ---------------------------------------------------------------------------------------------------------------

const PROGRESSIONS = [
  { name: 'I–IV–V–I', romans: ['I', 'IV', 'V', 'I'] },
  { name: 'I–vi–IV–V', romans: ['I', 'VI', 'IV', 'V'] },
  { name: 'ii–V–I', romans: ['II', 'V', 'I'] },
  { name: 'I–V–vi–IV', romans: ['I', 'V', 'VI', 'IV'] },
  { name: 'vi–IV–I–V', romans: ['VI', 'IV', 'I', 'V'] },
]

async function refresh() {
  const query = `root=${state.root}&mode=${state.mode}&id=${encodeURIComponent(state.scaleId)}&stack=${state.stack}&size=${state.chordSize}`
  let key
  try {
    key = await getJSON(`${BASE}/harmony/key?${query}`)
  } catch (error) {
    $('key-title').textContent = `— ${error.message}`
    return
  }
  state.key = key
  renderExplorer()
  renderWheel()
  $('key-title').textContent = `· ${nameOf(state.root)} ${state.mode} · ${state.scaleId}`
  if ($('context-key')) $('context-key').textContent = `· ${state.root} ${nameOf(state.root)} ${state.mode}`
  if ($('context-style')) $('context-style').textContent = state.style
  if ($('context-bpm')) $('context-bpm').textContent = String(state.bpm)
  $('keyline').innerHTML = `<div class="numbers">${key.shape}</div><div class="muted">positions ${key.positions}</div><div class="muted">${key.pattern}</div>` +
    (key.parent ? `<div class="muted">parent ${key.parent.label} (${key.parent.root})</div>` : '')

  const rows = key.stacked ?? (state.sevenths ? key.sevenths : key.triads)
  const body = rows
    .map(
      (chord, index) => `<tr data-select="${index}" class="${state.selected === index ? 'sel' : ''}">
        <td class="deg">${chord.roman}</td>
        <td>${chord.name}</td>
        <td class="mono">${chord.numbers.join(' ')}</td>
        <td class="mono muted">${chord.relative.join(' ')}</td>
        <td class="actions">
          <button type="button" data-play="${chord.numbers.join(',')}">▶</button>
          <button type="button" data-add="${chord.numbers.join(',')}" data-label="${chord.roman} ${chord.name}">+</button>
        </td>
      </tr>`,
    )
    .join('')
  $('chords').querySelector('tbody').innerHTML = body
  state.chordRows = rows

  $('modes').querySelector('tbody').innerHTML = key.modes
    .map(
      (m) => `<tr><td class="deg">${m.roman}</td><td>${m.name}</td><td class="mono">${m.root} ${nameOf(m.root)}</td><td class="muted">${m.parent ? m.parent.label : '—'}</td></tr>`,
    )
    .join('')

  // Progressions in the key's own numbers, from its roman numerals.
  const byRoman = new Map(rows.map((chord) => [chord.roman.toUpperCase(), chord]))
  $('progressions').innerHTML = PROGRESSIONS.map((progression) => {
    const chords = progression.romans.map((r) => byRoman.get(r)).filter(Boolean)
    const numbers = chords.map((c) => c.numbers.join(','))
    return `<button type="button" class="chip" data-prog="${numbers.join('|')}" title="${chords.map((c) => c.name).join(' ')}">${progression.name}</button>`
  }).join('')

  loadPack()
}

// ---------------------------------------------------------------------------------------------------------------
// The pack
// ---------------------------------------------------------------------------------------------------------------

async function loadPack(extra = '') {
  const status = await getJSON(`${BASE}/pack/status`).catch(() => null)
  if (!status || !status.configured) {
    $('pack-status').textContent = 'No pack folder set yet: POST a folder to /pack/root (or set ACRYL_COMPOSER_PACK).'
    $('pack-results').innerHTML = ''
    return
  }
  $('pack-status').textContent = `${status.count} files indexed · key ${state.root} ${state.mode}`
  const query = extra === '' ? `key=${state.root}&limit=40` : extra
  const found = await getJSON(`${BASE}/pack/search?${query}`).catch((error) => ({ total: 0, entries: [], error: error.message }))
  $('pack-results').innerHTML =
    `<p class="muted">${found.total ?? 0} matches</p>` +
    (found.entries ?? [])
      .slice(0, 40)
      .map(
        (entry) => {
          const degree = entry.degree === null ? '' : `${entry.degree} · `
          const key = `key ${entry.key}${entry.mode === 'minor' ? 'm' : ''}`
          const named = entry.name !== null && entry.name !== entry.symbol ? ` = ${entry.name}` : ''
          return `<div class="hit">
          <button type="button" class="play" data-file="${encodeURIComponent(entry.id)}">▶</button>
          <span class="grow"><strong>${entry.symbol}</strong>${named} <span class="muted">${degree}${key}</span></span>
          <span class="mono">${entry.numbers.join(' ')}</span>
          <button type="button" class="add" data-add="${entry.numbers.join(',')}" data-label="${entry.symbol}">+</button>
        </div>`
        },
      )
      .join('')
}

// ---------------------------------------------------------------------------------------------------------------
// Scales for a chord
// ---------------------------------------------------------------------------------------------------------------

async function scalesFor(input) {
  const text = input.trim()
  if (text === '') return
  const numeric = /^[\d,\s]+$/.test(text)
  const numbers = numeric ? text.split(/[,\s]+/).filter(Boolean).map(Number) : null
  let keys = []
  let chords = []

  if (numeric) {
    const found = await getJSON(`${BASE}/harmony/identify?numbers=${numbers.join(',')}`).catch(() => null)
    if (found) {
      chords = found.chords ?? []
      keys = found.keys ?? []
    }
  } else {
    const found = await getJSON(`${BASE}/harmony/keys?chords=${encodeURIComponent(text)}`).catch(() => null)
    keys = found?.keys ?? []
  }

  // The scales that contain the chord, when the input is notes.
  let scaleList = []
  if (numeric) {
    const found = await getJSON(`${BASE}/harmony/scales-for?numbers=${numbers.join(',')}&root=${state.root}`).catch(() => null)
    scaleList = found?.scales ?? []
  } else {
    const chord = await getJSON(`${BASE}/harmony/chord?symbol=${encodeURIComponent(text)}`).catch(() => null)
    if (chord && !chord.error) {
      const found = await getJSON(`${BASE}/harmony/scales-for?numbers=${chord.numbers.join(',')}&root=${state.root}`).catch(() => null)
      scaleList = found?.scales ?? []
    }
  }

  const keyLine = keys
    .slice(0, 4)
    .map(
      (key) =>
        `<button type="button" class="hit as-button" data-key-of="${key.root}" data-mode-of="${key.mode}">
          <strong>${key.root} ${nameOf(key.root)} ${key.mode}</strong>
          <span class="muted">${(key.romans ?? []).map((r) => r ?? '–').join(' ')}</span>
          <span class="muted">${Math.round((key.score ?? 0) * 100)}%</span>
        </button>`,
    )
    .join('')

  const chordLine = chords.length
    ? `<p class="muted">this is ${chords.map((chord) => `<strong>${chord.name}</strong>`).join(' or ')}</p>`
    : ''

  $('chord-scales').innerHTML =
    (chordLine || '') +
    (keys.length ? `<p class="muted">keys</p>${keyLine}` : '') +
    (numbers ? `<p class="muted">${numbers.join(' ')} · ${scaleList.length} scales</p>` : '') +
    scaleList
      .slice(0, 18)
      .map(
        (s) => `<button type="button" class="hit as-button" data-scale="${s.id}" data-root="${s.root}">
          <strong>${s.root} ${nameOf(s.root)}</strong> ${s.name}${s.parent ? ` <span class="muted">(${s.parent.label})</span>` : ''}
        </button>`,
      )
      .join('')
}

/** The notes picked so far, above the keys. */
function renderPicked() {
  const el = $('picked')
  if (!el) return
  el.innerHTML = state.picked.length
    ? state.picked
        .map((n) => `<button type="button" class="chip" data-unpick="${n}" title="remove">${n} ${nameOf(n)} ×</button>`)
        .join('')
    : ''
}

const DOC_KEY = 'composer.document'

/** The working document, with the chart text taken from the page when it is there. */
function documentOf() {
  if ($('chart-input')) workDoc.chart = $('chart-input').value
  return workDoc
}

/** Persist the document; one key, versioned, and a browser that keeps nothing is fine. */
function saveDocument() {
  try {
    localStorage.setItem(DOC_KEY, serializeDocument(documentOf()))
  } catch {
    /* ignore */
  }
}

/** Restore the document at start, and fall back to the old progression key when there is none. */
function restoreDocument() {
  try {
    const raw = localStorage.getItem(DOC_KEY)
    if (raw === null) {
      state.progression = JSON.parse(localStorage.getItem('composer.progression') ?? '[]')
      return
    }
    const doc = parseDocument(raw)
    state.root = doc.key.root
    state.mode = doc.key.mode
    state.scaleId = doc.key.scaleId
    state.progression = doc.progression
    state.melody = doc.melody
    state.style = doc.style
    state.bpm = doc.bpm
    state.transpose = doc.transpose
    state.signature = doc.signature
    state.chartText = doc.chart
    if ($('root')) $('root').value = String(state.root)
    if ($('mode')) $('mode').value = state.mode
    if ($('bpm')) $('bpm').value = String(state.bpm)
    if ($('transpose')) $('transpose').value = String(state.transpose)
    if ($('signature')) $('signature').value = state.signature
    if ($('chart-input') && doc.chart !== '') $('chart-input').value = doc.chart
  } catch {
    state.progression = []
  }
}

function saveProgression() {
  try {
    localStorage.setItem('composer.progression', JSON.stringify(state.progression))
    saveDocument()
  } catch {
    /* a browser that keeps nothing is fine */
  }
}

let backing = null

/** Stop the backing track (the scheduled chords and the click). */
function stopBacking() {
  if (backing !== null) {
    clearInterval(backing)
    backing = null
  }
}

/** A metronome click: high on the first beat of the bar, low on the others. */
function clickAt(context, at, accent) {
  const osc = context.createOscillator()
  const amp = context.createGain()
  osc.type = 'square'
  osc.frequency.value = accent ? 1600 : 1000
  amp.gain.setValueAtTime(0.0001, at)
  amp.gain.exponentialRampToValueAtTime(0.16, at + 0.004)
  amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.05)
  osc.connect(amp).connect(context.destination)
  osc.start(at)
  osc.stop(at + 0.06)
}

/** Play the progression a bar per chord at the tempo, optionally looping, with the metronome on top. */
function startBacking(loop) {
  stopBacking()
  const chords = state.progression.map((item) => item.numbers)
  if (chords.length === 0) return
  const context = actx()
  const signature = signatureOf(state.signature)
  const beat = beatSeconds(state.bpm, state.signature)
  const bar = barLength(state.bpm, state.signature)
  const beats = signature.beats
  let index = 0

  // The loop range, when it is on, is the progression between the two bars.
  const total = chords.length
  const range = state.loopRange ? loopRange(state.loopFrom, state.loopTo, total) : null
  const played = range === null ? chords : chords.slice(range.from - 1, range.to)
  if (played.length === 0) return

  // Count-in: one bar of clicks before the first chord, with the prompter saying so.
  let next = context.currentTime + 0.12
  if (state.countIn) {
    for (let b = 0; b < beats; b++) clickAt(context, next + b * beat, b === 0)
    setTimeout(() => prompt('count-in', `${played.length} bars`), 0)
    next += bar
  }
  const startAt = next

  const items = played.flatMap((numbers, i) =>
    numbers.map((n) => ({ lane: laneOf(n - 1 + state.transpose), start: i * bar, duration: bar * 0.9 })),
  )
  beginRoll(items, `progression · ${played.length} chords`, 0.12)

  const style = styleById(state.style)
  let barNumber = 0

  backing = setInterval(() => {
    while (next < context.currentTime + 0.5) {
      const numbers = played[index] ?? []
      if (state.walking) {
        const line = walkingBass(played.map((chord) => ({ root: chord[0], numbers: chord })))
        const bar = line[index % line.length]
        for (let b = 0; b < 4; b++) {
          if (bar) voice(context, midiOf(bar.notes[b]) - 12 + state.transpose, next + b * beat, beat * 0.95, 0.14 * bassGain, bassInstrument)
        }
      }
      const label = `${numbers.map(nameOf).join(' ')} · ${numbers.join(' ')}`
      const following = played[index + 1] ?? played[0] ?? []
      const when = Math.max(0, (next - context.currentTime) * 1000)
      setTimeout(() => prompt(label, `next ${following.map(nameOf).join(' ')} · ${following.join(' ')}`), when)
      if (style.id === 'block') {
        const chordGain = effectiveGain(state.tracks.find((t) => t.id === 'chords'))
        const chordInstrument = instrumentOf(state.tracks.find((t) => t.id === 'chords')?.instrument).id
        for (const n of numbers) voice(context, midiOf(n) + state.transpose, next, bar * 0.9, 0.1 * chordGain, chordInstrument)
        const bassGain = effectiveGain(state.tracks.find((t) => t.id === 'bass'))
        const bassInstrument = instrumentOf(state.tracks.find((t) => t.id === 'bass')?.instrument).id
        if (!state.walking && state.bass && numbers.length > 0) voice(context, midiOf(numbers[0]) - 12 + state.transpose, next, bar * 0.9, 0.14 * bassGain, bassInstrument)
      } else {
        const events = barEvents(style, barNumber)
        const at = (offset) => next + offset * beat
        const drumGain = effectiveGain(state.tracks.find((t) => t.id === 'drums'))
        for (const offset of events.kick) drumHit(context, 'kick', at(offset), 0.5 * drumGain)
        for (const offset of events.snare) drumHit(context, 'snare', at(offset), 0.5 * drumGain)
        for (const offset of events.hat) drumHit(context, 'hat', at(offset), 0.6 * drumGain)
        for (const note of state.walking ? [] : events.bass) {
          if (numbers.length === 0) continue
          voice(context, midiOf(numbers[0]) - 12 + note.interval + state.transpose, at(note.beat), note.length * beat, 0.14 * bassGain, bassInstrument)
        }
        for (const note of events.comp) {
          for (const n of numbers) voice(context, midiOf(n) + state.transpose, at(note.beat), note.length * beat, 0.07 * chordGain, chordInstrument)
        }
      }
      if (state.metronome) for (let b = 0; b < beats; b++) clickAt(context, next + b * beat, b === 0)
      if (index === 0 && state.melody.length > 0) {
        for (const note of state.melody) voice(context, note.midi + state.transpose, next + note.time, note.duration, 0.12)
      }
      next += bar
      barNumber += 1
      index += 1
      if (index >= played.length) {
        if (loop || state.loop) index = 0
        else {
          stopBacking()
          return
        }
      }
    }
  }, 60)
}

/** Fill the progression from a mood and set its tempo and mode. */
async function applyMood(mood) {
  state.scaleId = mood.scaleId
  state.contour = mood.contour ?? 'arch'
  state.register = mood.register ?? 0
  state.mode = mood.scaleId === 'major:5' ? 'minor' : 'major'
  if ($('scale')) $('scale').value = mood.scaleId
  if ($('mode')) $('mode').value = state.mode
  state.bpm = clampBpm(mood.bpm)
  if ($('bpm')) $('bpm').value = String(state.bpm)
  await refresh()
  state.progression = chordsFor(state.key, mood).map((chord) => ({ label: `${chord.roman} ${chord.name}`, numbers: chord.numbers }))
  renderProgression()
}

/** A mood the page offers. */
function renderMoods() {
  const moods = $('moods')
  if (!moods) return
  moods.innerHTML = MOODS.map(
    (mood) => `<button type="button" class="chip mood" data-mood="${mood.id}" title="${mood.hint}">${mood.label}</button>`,
  ).join('')
}

/** The eight keys a melody is played on: a s d f g h j k, one per scale degree. */
const MELODY_KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k']

function startRecording() {
  state.recording = true
  state.melody = []
  state.recordStart = performance.now() / 1000
  $('record').classList.add('on')
  $('record').textContent = 'stop recording'
  renderProgression()
}

function stopRecording() {
  if (!state.recording) return
  state.recording = false
  state.melody = quantize(state.melody, 0.125)
  $('record').classList.remove('on')
  $('record').textContent = 'record melody'
  renderProgression()
}

/** One key pressed while recording: the scale degree it is, at the app's octave. */
function recordKey(key) {
  if (!state.recording) return
  const index = MELODY_KEYS.indexOf(String(key).toLowerCase())
  if (index < 0) return
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  const midi = melodyKeys(scale)[index] ?? 72
  const time = Math.max(0, performance.now() / 1000 - state.recordStart)
  state.melody.push({ midi, time, duration: 0.3 })
  voice(actx(), midi, actx().currentTime + 0.01, 0.3, 0.12)
  $('melody-count').textContent = `\u00b7 ${state.melody.length} notes`
}

function renderProgression() {
  $('prog-count').textContent = state.progression.length === 0 ? '\u00b7 empty' : `\u00b7 ${state.progression.length}`
  $('progression').innerHTML = state.progression
    .map(
      (item, index) => `<span class="chip static"><strong>${item.label ?? item.numbers.map((n) => nameOf(n)).join(' ')}</strong> <span class="mono muted">${item.numbers.join(' ')}</span>
        <button type="button" class="x" data-left="${index}" aria-label="move left">\u2039</button>
        <button type="button" class="x" data-right="${index}" aria-label="move right">\u203a</button>
        <button type="button" class="x" data-dup="${index}" aria-label="duplicate">\u29c9</button>
        <button type="button" class="x" data-remove="${index}" aria-label="remove">\u00d7</button></span>`,
    )
    .join('')
  renderVoiceLeading()
  $('borrow').innerHTML = borrowed(state.root)
    .map(
      (chord) => `<button type="button" class="chip" data-borrow="${chord.label}" data-numbers="${chord.numbers.join(',')}" title="borrow ${chord.label}">${chord.label}</button>`,
    )
    .join('')
  $('melody-count').textContent = state.melody.length === 0 ? '' : `\u00b7 ${state.melody.length} notes`
}

const intervalsOf = (chord) => [...new Set(chord.numbers.map((n) => (((n - chord.root) % 12) + 12) % 12))].sort((a, b) => a - b)

/** The smoothest voicing of the progression: the label and how far it moved from the bar before. */
function renderVoiceLeading() {
  const host = $('voiceleading')
  if (!host) return
  const progression = state.progression ?? []
  if (progression.length === 0) {
    host.innerHTML = '<p class="muted small">Add a chord — the smoothest voicings show here.</p>'
    return
  }
  const intervals = progression.map((item) => item.numbers.map((n) => ((((n - item.numbers[0]) % 12) + 12) % 12)).sort((a, b) => a - b))
  const line = voiceLead(intervals)
  host.innerHTML = line
    .map(
      (voicing, index) => `<div class="hit"><span class="grow"><strong>${progression[index]?.numbers.join(' ')}</strong>
        <span class="muted small">${voicing.label} · moves ${voicing.movementFromPrevious}</span></span></div>`,
    )
    .join('')
}

/** The selected chord, and every way to voice it. */
function selectChord(index) {
  const chord = state.chordRows?.[index]
  if (!chord) return
  state.selected = index
  $('inspect-title').textContent = `· ${chord.roman} ${chord.name}`
  const intervals = intervalsOf(chord)
  const voicings = [
    ...voicingsFor(intervals),
    { id: 'rootless', label: 'rootless', notes: rootless(intervals) },
    { id: 'sowhat', label: 'So What', notes: soWhat(intervals) },
  ]
  $('inspector').innerHTML = voicings
    .map(
      (voicing) => `<div class="hit">
        <button type="button" class="play" data-voicing="${index}" data-notes="${voicing.notes.map((n) => 59 + chord.root + n).join(',')}">▶</button>
        <span class="grow"><strong>${voicing.label}</strong></span>
        <span class="mono muted">${voicing.notes.map((n) => ((n % 12) + 12) % 12 + 1).join(' ')}</span>
      </div>`,
    )
    .join('')
  const alternatives = substitutions(chord.numbers)
  if (alternatives.length > 0) {
    $('inspector').insertAdjacentHTML(
      'beforeend',
      `<h3 class="alt-head">Alternatives</h3>` +
        alternatives
          .map(
            (suggestion) => `<div class="hit alt">
              <button type="button" class="play" data-notes="${suggestion.numbers.map((n) => midiOf(n) + state.transpose).join(',')}">▶</button>
              <span class="grow"><strong>${suggestion.label}</strong><span class="muted small"> · ${suggestion.why}</span></span>
              <span class="mono muted">${suggestion.numbers.join(' ')}</span>
            </div>`,
          )
          .join(''),
    )
  }
  for (const row of document.querySelectorAll('#chords tbody tr')) row.classList.toggle('sel', Number(row.dataset.select) === index)
}

/** The chords of the progression as MIDI notes, a bar each at the current tempo. */
const chordNotes = () => {
  const bar = barSeconds(state.bpm)
  return state.progression.flatMap((item, index) =>
    item.numbers.map((n) => ({ midi: 59 + n + state.transpose, time: index * bar, duration: bar * 0.9 })),
  )
}

function addToProgression(label, numbers) {
  state.progression.push({ label, numbers })
  saveProgression()
  renderProgression()
}

/**
 * A format-1 MIDI file: one track per part, a tempo track first. A note is `{ midi, time, duration }` in seconds at the
 * app's tempo, so what you exported sounds like what you heard.
 */
function midiFile(parts) {
  const ticks = 480
  const bpm = clampBpm(state.bpm)
  const perSecond = (bpm / 60) * ticks
  const vlq = (value) => {
    const out = [value & 0x7f]
    let rest = value >> 7
    while (rest > 0) {
      out.unshift((rest & 0x7f) | 0x80)
      rest >>= 7
    }
    return out
  }
  const chunk = (events) => {
    events.sort((a, b) => a.tick - b.tick)
    const track = []
    let last = 0
    for (const event of events) {
      track.push(...vlq(event.tick - last), ...event.bytes)
      last = event.tick
    }
    track.push(0, 0xff, 0x2f, 0x00)
    const size = track.length
    return [0x4d, 0x54, 0x72, 0x6b, (size >> 24) & 0xff, (size >> 16) & 0xff, (size >> 8) & 0xff, size & 0xff, ...track]
  }

  const tracks = parts.map((part, index) => {
    const events = []
    if (index === 0) {
      const micros = Math.round(60000000 / bpm)
      events.push({ tick: 0, bytes: [0xff, 0x51, 0x03, (micros >> 16) & 0xff, (micros >> 8) & 0xff, micros & 0xff] })
    }
    for (const note of part.notes) {
      const start = Math.round(note.time * perSecond)
      const length = Math.max(1, Math.round(note.duration * perSecond))
      const channel = note.channel ?? 0
      events.push({ tick: start, bytes: [0x90 | channel, note.midi, 96] })
      events.push({ tick: start + length, bytes: [0x80 | channel, note.midi, 0] })
    }
    return chunk(events)
  })

  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (ticks >> 8) & 0xff, ticks & 0xff]
  return new Uint8Array([...header, ...tracks.flat()])
}

// ---------------------------------------------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------------------------------------------

/** The twelve number keys under the roll: the app's notation, and a way to hear a pitch class. */
function buildKeys() {
  const keys = $('keys12')
  if (!keys) return
  keys.innerHTML = Array.from({ length: 12 }, (_, i) =>
    `<button type="button" class="key" data-key="${i + 1}"><strong>${i + 1}</strong><span>${nameOf(i + 1)}</span></button>`,
  ).join('')
}

/** Read a MIDI file through the app and play it: any file, not only the pack. */
async function loadMidi(file) {
  const bytes = await file.arrayBuffer()
  const response = await fetch(`${BASE}/composer/midi`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: bytes,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    $('roll-label').textContent = `· ${data.error ?? 'cannot read that file'}`
    return
  }
  const numbers = transposeNumbers(data.numbers ?? [], state.transpose)
  playTimeline(data.notes, 1, `${file.name} · ${data.notes.length} notes · ${numbers.join(' ')}`)
  scalesFor(numbers.join(','))
}

function fillSelects() {
  $('root').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1} ${nameOf(i + 1)}</option>`).join('')
  $('root').value = String(state.root)
  getJSON(`${BASE}/harmony/scales`)
    .then((body) => {
      const groups = new Map()
      for (const scale of body.scales) {
        if (!groups.has(scale.family)) groups.set(scale.family, [])
        groups.get(scale.family).push(scale)
      }
      $('scale').innerHTML = [...groups.entries()]
        .map(([family, list]) => `<optgroup label="${family}">${list.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`)
        .join('')
      $('scale').value = state.scaleId
    })
    .catch(() => {})
}

function wire() {
  $('root').addEventListener('change', (event) => {
    state.root = Number(event.target.value)
    refresh()
  })
  $('mode').addEventListener('change', (event) => {
    state.mode = event.target.value
    state.scaleId = state.mode === 'major' ? 'major:0' : 'major:5'
    $('scale').value = state.scaleId
    refresh()
  })
  $('scale').addEventListener('change', (event) => {
    state.scaleId = event.target.value
    refresh()
  })
  $('family-fit').addEventListener('input', (event) => {
    state.familyFit = event.target.value.split(/[^0-9]+/).map(Number).filter((n) => n >= 1 && n <= 12)
    renderFamilies()
  })
  $('family-clear').addEventListener('click', () => {
    $('family-fit').value = ''
    state.familyFit = []
    renderFamilies()
  })

  $('harmony-kind').addEventListener('change', (event) => {
    state.harmonyKind = event.target.value
  })

  $('key-type').addEventListener('change', (event) => {
    state.keyType = event.target.value
    renderExplorer()
  })

  $('stack').addEventListener('change', (event) => {
    state.stack = event.target.value
    state.chordSize = state.stack === 'thirds' ? 4 : 3
    $('chord-size').value = String(state.chordSize)
    refresh()
  })
  $('chord-size').addEventListener('change', (event) => {
    state.chordSize = Number(event.target.value)
    refresh()
  })

  $('sevenths').addEventListener('change', (event) => {
    state.sevenths = event.target.checked
    refresh()
  })
  $('pack-go').addEventListener('click', () => {
    const text = $('pack-search').value.trim()
    if (/^[\d,\s]+$/.test(text) && text !== '') loadPack(`numbers=${text.split(/[,\s]+/).filter(Boolean).join(',')}&limit=40`)
    else loadPack(`q=${encodeURIComponent(text)}&limit=40`)
  })
  $('pack-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('pack-go').click()
  })
  $('chord-go').addEventListener('click', () => scalesFor($('chord-input').value))
  $('chord-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('chord-go').click()
  })
  $('pick').addEventListener('click', () => {
    state.picking = !state.picking
    $('pick').classList.toggle('on', state.picking)
    $('pick').textContent = state.picking ? 'picking…' : 'pick notes'
    if (!state.picking && state.picked.length > 0) {
      state.picked = []
      renderPicked()
    }
  })

  const tempo = $('tempo')
  tempo.addEventListener('input', () => {
    state.tempo = Number(tempo.value)
    $('tempo-value').textContent = `${tempo.value}%`
  })
  $('transpose').addEventListener('change', (event) => {
    state.transpose = Number(event.target.value)
  })

  const drop = $('drop')
  drop.addEventListener('dragover', (event) => {
    event.preventDefault()
    drop.classList.add('over')
  })
  drop.addEventListener('dragleave', () => drop.classList.remove('over'))
  drop.addEventListener('drop', (event) => {
    event.preventDefault()
    drop.classList.remove('over')
    const file = event.dataTransfer?.files?.[0]
    if (file) loadMidi(file)
  })
  $('midi-file').addEventListener('change', (event) => {
    const file = event.target.files?.[0]
    if (file) loadMidi(file)
  })

  $('play-scale').addEventListener('click', async () => {
    const key = await getJSON(`${BASE}/harmony/scale?root=${state.root}&id=${encodeURIComponent(state.scaleId)}`).catch(() => null)
    if (key) playSequence(key.numbers.map((n) => [n]), 0.3, `scale · ${nameOf(state.root)}`)
  })
  $('play-chord').addEventListener('click', async () => {
    const key = await getJSON(`${BASE}/harmony/key?root=${state.root}&mode=${state.mode}&id=${encodeURIComponent(state.scaleId)}`).catch(() => null)
    if (key) playChord(key.triads[0].numbers)
  })
  $('stop-prog').addEventListener('click', () => stopBacking())
  const transport = document.querySelector('.transport')
  const more = $('transport-more')
  const setCompact = (compact) => {
    transport.classList.toggle('compact', compact)
    more.setAttribute('aria-expanded', String(!compact))
  }
  setCompact(true)
  more.addEventListener('click', () => setCompact(!transport.classList.contains('compact')))

  $('eu-clave').innerHTML = ['<option value="">clave…</option>', ...Object.keys(CLAVES).map((name) => `<option value="${name}">${name}</option>`)].join('')
  $('eu-pass').addEventListener('click', () => nextPass())
  $('eu-clave').addEventListener('change', (event) => {
    if (event.target.value === '') return
    state.euclid = clave(event.target.value)
    state.euclidBase = [...state.euclid]
    state.pass = 0
    renderEuclidFrom(state.euclid)
  })
  for (const id of ['eu-steps', 'eu-pulses']) $(id).addEventListener('change', () => {
    $('eu-clave').value = ''
    renderEuclid()
  })
  $('eu-hooks').addEventListener('click', () => makeGrooveHooks())
  $('eu-hooks-out').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-groove-use]')
    if (button) keepGrooveTake(Number(button.dataset.grooveUse))
  })
  $('eu-play').addEventListener('click', () => playEuclid())
  $('eu-grid').addEventListener('click', (event) => {
    const step = event.target.closest('.step')
    if (!step) return
    const pattern = state.euclid ?? []
    const index = [...step.parentElement.children].indexOf(step)
    pattern[index] = pattern[index] ? 0 : 1
    state.euclid = pattern
    state.euclidBase = [...pattern]
    state.pass = 0
    renderEuclidFrom(state.euclid)
  })
  renderEuclid()

  $('walking').addEventListener('change', (event) => {
    state.walking = event.target.checked
  })

  $('tracks').addEventListener('change', (event) => {
    const target = event.target
    if (target.dataset.mute) state.tracks = toggleMute(state.tracks, target.dataset.mute)
    if (target.dataset.gain) state.tracks = setGain(state.tracks, target.dataset.gain, Number(target.value) / 100)
    if (target.dataset.instrument) {
      const id = target.dataset.instrument
      state.tracks = state.tracks.map((track) => (track.id === id ? { ...track, instrument: target.value } : track))
    }
    renderTracks()
  })
  $('tracks').addEventListener('input', (event) => {
    const target = event.target
    if (target.dataset.gain) {
      state.tracks = setGain(state.tracks, target.dataset.gain, Number(target.value) / 100)
      renderTracks()
    }
  })

  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-motif]')
    if (button) developMotif(button.dataset.motif)
  })

  $('wm-go').addEventListener('click', () => writeOverProgression())

  $('palette-open').addEventListener('click', () => openPalette())
  $('palette-input').addEventListener('input', () => {
    paletteIndex = 0
    renderPalette()
  })
  $('palette-input').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closePalette()
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      paletteIndex = Math.min(paletteItems.length - 1, paletteIndex + 1)
      renderPalette()
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      paletteIndex = Math.max(0, paletteIndex - 1)
      renderPalette()
    }
    if (event.key === 'Enter' && paletteItems[paletteIndex]) runCommand(paletteItems[paletteIndex].id)
  })
  $('palette-list').addEventListener('click', (event) => {
    const row = event.target.closest('[data-command]')
    if (row) runCommand(row.dataset.command)
  })
  $('palette').addEventListener('click', (event) => {
    if (event.target === $('palette')) closePalette()
  })
  document.addEventListener('keydown', (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName ?? '')
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      if ($('palette').hidden) openPalette()
      else closePalette()
      return
    }
    if (typing) return
    if (event.key === '/') {
      event.preventDefault()
      openPalette()
      return
    }
    if (event.key === 'Escape') closePalette()
    if (event.key === ' ' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      if (backing !== null && backing !== undefined) $('stop-prog').click()
      else $('play-prog').click()
      return
    }
    if (/^[1-5]$/.test(event.key) && !event.metaKey && !event.ctrlKey) {
      const screens = ['compose', 'identify', 'hook', 'chart', 'pack']
      location.hash = `#/${screens[Number(event.key) - 1]}`
    }
  })

  $('focus').addEventListener('click', () => applyFocus(!document.body.classList.contains('focus')))
  try {
    applyFocus(localStorage.getItem('composer.focus') === '1')
  } catch {
    applyFocus(false)
  }
  $('tour').addEventListener('click', () => startTour())
  $('mode-switch').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-mode]')
    if (!button) return
    const simple = button.dataset.mode === 'simple'
    applySimple(simple)
    for (const option of document.querySelectorAll('#mode-switch button')) option.classList.toggle('on', option === button)
  })
  $('tour-next').addEventListener('click', () => tourStep(tourAt + 1))
  $('tour-skip').addEventListener('click', () => tourStep(-1))
  applySimple(true)
  renderTracks()

  $('signature').addEventListener('change', (event) => {
    state.signature = event.target.value
  })
  $('countin').addEventListener('change', (event) => {
    state.countIn = event.target.checked
  })
  $('loop-range').addEventListener('change', (event) => {
    state.loopRange = event.target.checked
  })
  for (const id of ['loop-from', 'loop-to']) {
    $(id).addEventListener('change', () => {
      state.loopFrom = Number($('loop-from').value) || 1
      state.loopTo = Number($('loop-to').value) || state.loopFrom
    })
  }
  const taps = []
  $('tap').addEventListener('click', () => {
    const now = performance.now()
    if (taps.length > 0 && now - taps[taps.length - 1] > 2500) taps.length = 0
    taps.push(now)
    if (taps.length > 6) taps.shift()
    const bpm = tapTempo(taps)
    if (bpm !== null) {
      state.bpm = bpm
      $('bpm').value = String(bpm)
      $('tap').textContent = `${bpm}`
    }
  })
  for (const part of ['chords', 'bass', 'drums', 'melody']) {
    $(`mix-${part}`).addEventListener('input', (event) => {
      state.mix[part] = faderGain(Number(event.target.value) / 100)
    })
  }
  $('screen-search').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    const needle = event.target.value.trim().toLowerCase()
    const found = SCREENS.find((name) => name.includes(needle))
    if (found) location.hash = `#/${found}`
  })
  $('chords').addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-select]')
    if (row) selectChord(Number(row.dataset.select))
  })

  // Document-level, so it also works for markup rendered after wire() ran.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-use-harmony]')
    if (!button || !Array.isArray(state.harmony)) return
    state.progression = state.harmony.map((line) => ({ numbers: line.chord, root: line.chord[0] }))
    refresh()
    startBacking(true)
  })

  $('chart-roadmap-go').addEventListener('click', async () => {
    if (state.chart === undefined || state.chart === null || state.chart.sections.length === 0) await readChart()
    // The form is for playing; the roadmap reads the chart as written, bar by bar.
    renderChartRoadmap()
  })

  $('np-go').addEventListener('click', async () => {
    if (state.chart === undefined || state.chart === null || state.chart.sections.length === 0) await readChart()
    playNotePattern()
  })

  $('chart-analyze').addEventListener('click', async () => {
    if (state.chart === undefined || state.chart === null || state.chart.sections.length === 0) await readChart()
    analyzeChart()
  })

  $('chart-reharm').addEventListener('click', async () => {
    if (state.chart === undefined || state.chart === null || state.chart.sections.length === 0) await readChart()
    reharmonizeChart()
  })
  $('chart-reharmony').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-reharm]')
    if (!button) return
    auditionReharm(button.dataset.orig.split(',').map(Number), button.dataset.sub.split(',').map(Number))
  })

  $('chart-go').addEventListener('click', () => readChart())
  $('chart-play').addEventListener('click', async () => {
    if (state.chart === undefined || state.chart === null) await readChart()
    playSong()
  })
  $('chart-roadmap').addEventListener('click', (event) => {
    const bar = event.target.closest('.bar-edit')
    if (bar) {
      const section = bar.dataset.section
      const index = Number(bar.dataset.bar)
      const input = document.createElement('input')
      input.type = 'text'
      input.value = bar.textContent
      input.className = 'bar-input'
      bar.replaceWith(input)
      input.focus()
      input.select()
      const commit = () => editBar(section, index, input.value.trim() || bar.textContent)
      input.addEventListener('blur', commit)
      input.addEventListener('keydown', (key) => {
        if (key.key === 'Enter') input.blur()
        if (key.key === 'Escape') input.replaceWith(bar)
      })
      return
    }

    const section = event.target.closest('[data-goto]')
    if (section) playSong(section.dataset.goto)
  })

  $('hook-go').addEventListener('click', () => generateHooks())
  $('lyric').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') generateHooks()
  })
  $('style').addEventListener('change', (event) => {
    state.style = event.target.value
    if ($('context-style')) $('context-style').textContent = state.style
  })
  $('bass').addEventListener('change', (event) => {
    state.bass = event.target.checked
  })
  $('record').addEventListener('click', () => {
    if (state.recording) stopRecording()
    else startRecording()
  })
  $('clear-melody').addEventListener('click', () => {
    state.melody = []
    renderProgression()
  })
  addEventListener('keydown', (event) => {
    if (event.repeat) return
    if (event.key === 'Escape') {
      stopRecording()
      return
    }
    recordKey(event.key)
  })
  $('loop').addEventListener('change', (event) => {
    state.loop = event.target.checked
  })
  $('metronome').addEventListener('change', (event) => {
    state.metronome = event.target.checked
  })
  $('bpm').addEventListener('change', (event) => {
    state.bpm = clampBpm(Number(event.target.value))
    event.target.value = String(state.bpm)
    if ($('context-bpm')) $('context-bpm').textContent = String(state.bpm)
  })
  $('surprise').addEventListener('click', async () => {
    const { root, mood } = randomChoice()
    state.root = root
    if ($('root')) $('root').value = String(root)
    await applyMood(mood)
    startBacking(true)
  })

  $('play-prog').addEventListener('click', () => startBacking(state.loop))
  $('clear-prog').addEventListener('click', () => {
    state.progression = []
    saveProgression()
    renderProgression()
  })
  $('export-prog').addEventListener('click', () => {
    if (state.progression.length === 0) return
    const bar = barSeconds(state.bpm)
    const style = styleById(state.style)
    let parts
    if (style.id === 'block') {
      parts = [{ notes: chordNotes() }]
      if (state.bass) {
        parts.push({
          notes: state.progression.map((item, index) => ({ midi: 59 + item.numbers[0] - 12 + state.transpose, time: index * bar, duration: bar * 0.9 })),
        })
      }
    } else {
      const comp = []
      const bass = []
      const drums = []
      const beat = bar / 4
      state.progression.forEach((item, barIndex) => {
        const events = barEvents(style, barIndex)
        const at = (offset) => barIndex * bar + offset * beat
        for (const offset of events.kick) drums.push({ midi: 36, time: at(offset), duration: 0.2, channel: 9 })
        for (const offset of events.snare) drums.push({ midi: 38, time: at(offset), duration: 0.2, channel: 9 })
        for (const offset of events.hat) drums.push({ midi: 42, time: at(offset), duration: 0.08, channel: 9 })
        for (const note of events.bass) {
          bass.push({ midi: 59 + item.numbers[0] - 12 + note.interval + state.transpose, time: at(note.beat), duration: note.length * beat })
        }
        for (const note of events.comp) {
          for (const n of item.numbers) comp.push({ midi: 59 + n + state.transpose, time: at(note.beat), duration: note.length * beat })
        }
      })
      parts = [{ notes: comp }, { notes: bass }, { notes: drums }]
    }
    if (state.melody.length > 0) parts.push({ notes: state.melody.map((note) => ({ ...note, midi: note.midi + state.transpose })) })
    const blob = new Blob([midiFile(parts)], { type: 'audio/midi' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `composer-${nameOf(state.root)}-${state.mode}.mid`
    link.click()
    URL.revokeObjectURL(link.href)
  })

  // Delegated clicks: play, add, remove, a pack file, a scale.
  document.addEventListener('click', async (event) => {
    const target = event.target.closest('button')
    if (!target) return
    if (target.dataset.play) playChord(target.dataset.play.split(',').map(Number))
    if (target.dataset.mood) {
      const mood = MOODS.find((m) => m.id === target.dataset.mood)
      if (mood) await applyMood(mood)
    }
    if (target.dataset.key) {
      const number = Number(target.dataset.key)
      playChord([number], `key ${number} · ${nameOf(number)}`)
      if (state.picking) {
        state.picked = state.picked.includes(number)
          ? state.picked.filter((n) => n !== number)
          : [...state.picked, number].sort((a, b) => a - b)
        renderPicked()
        if (state.picked.length >= 2) scalesFor(state.picked.join(','))
      }
    }
    if (target.dataset.unpick) {
      state.picked = state.picked.filter((n) => n !== Number(target.dataset.unpick))
      renderPicked()
      if (state.picked.length >= 2) scalesFor(state.picked.join(','))
    }
    if (target.dataset.add) addToProgression(target.dataset.label ?? '', target.dataset.add.split(',').map(Number))
    if (target.dataset.left !== undefined) {
      const at = Number(target.dataset.left)
      state.progression = move(state.progression, at, at - 1)
      saveProgression()
      renderProgression()
    }
    if (target.dataset.right !== undefined) {
      const at = Number(target.dataset.right)
      state.progression = move(state.progression, at, at + 1)
      saveProgression()
      renderProgression()
    }
    if (target.dataset.dup !== undefined) {
      state.progression = duplicate(state.progression, Number(target.dataset.dup))
      saveProgression()
      renderProgression()
    }
    if (target.dataset.remove !== undefined) {
      state.progression = remove(state.progression, Number(target.dataset.remove))
      saveProgression()
      renderProgression()
    }
    if (target.dataset.notes) playChord(target.dataset.notes.split(',').map(Number), 'voicing')
    if (target.dataset.harmonize !== undefined) harmonizeTake(Number(target.dataset.harmonize))
    if (target.dataset.harmony !== undefined) {
      const line = state.harmony?.[Number(target.dataset.harmony)]
      if (line) playChord(line.chord.map((n) => midiOf(n) + state.transpose), 'harmony')
    }
    if (target.id === 'use-harmony' && Array.isArray(state.harmony)) {
      state.progression = state.harmony.map((line) => ({ numbers: line.chord, root: line.chord[0] }))
      refresh()
      startBacking(true)
    }
    if (target.dataset.hook !== undefined) keepHook(Number(target.dataset.hook))
    if (target.dataset.borrow) {
      state.progression.push({ label: target.dataset.borrow, numbers: target.dataset.numbers.split(',').map(Number) })
      saveProgression()
      renderProgression()
    }
    if (target.dataset.prog) {
      const chords = target.dataset.prog.split('|').map((group) => group.split(',').map(Number))
      playSequence(chords, 1.0, target.textContent.trim())
    }
    if (target.dataset.file) {
      const notes = await getJSON(`${BASE}/pack/notes?id=${target.dataset.file}`).catch(() => null)
      if (notes) playTimeline(notes.notes)
    }
    if (target.dataset.scale) {
      const root = Number(target.dataset.root)
      state.root = root
      state.scaleId = target.dataset.scale
      $('root').value = String(root)
      $('scale').value = state.scaleId
      state.mode = state.scaleId === 'major:5' ? 'minor' : 'major'
      $('mode').value = state.mode
      refresh()
    }
  })
}

/** A command from the agent (the `composer.command` cell): apply it as if the person had clicked. */
async function applyCommand(command) {
  if (command.type === 'stop') {
    stopBacking()
    return
  }
  if (command.type === 'sketch') {
    if (command.mode) {
      state.mode = command.mode
      if ($('mode')) $('mode').value = command.mode
    }
    if (command.scaleId) {
      state.scaleId = command.scaleId
      if ($('scale')) $('scale').value = command.scaleId
    }
    if (command.bpm) {
      state.bpm = clampBpm(command.bpm)
      if ($('bpm')) $('bpm').value = String(state.bpm)
    }
    if (command.style) {
      state.style = command.style
      if ($('style')) $('style').value = command.style
    }
    if (Array.isArray(command.melody)) state.melody = command.melody.map((note) => ({ ...note }))
    await refresh()
    if (Array.isArray(command.chords)) {
      state.progression = command.chords.map((chord) => ({ label: chord.label, numbers: chord.numbers }))
      renderProgression()
    }
    if (command.play !== false) startBacking(state.loop)
    return
  }
  if (command.root) {
    state.root = Number(command.root)
    if ($('root')) $('root').value = String(state.root)
  }
  if (command.type === 'progression' && Array.isArray(command.chords)) {
    if (command.mode) {
      state.mode = command.mode
      if ($('mode')) $('mode').value = command.mode
    }
    state.progression = command.chords.map((chord) => ({ label: chord.label, numbers: chord.numbers }))
    renderProgression()
    if (command.play) startBacking(state.loop)
    return
  }
  if (command.type === 'mood' && command.mood) {
    const mood = MOODS.find((candidate) => candidate.id === command.mood)
    if (mood) {
      await applyMood(mood)
      if (command.play !== false) startBacking(state.loop)
    }
    return
  }
  if (command.type === 'play') startBacking(state.loop)
}

/** Follow the agent's commands: one WebSocket for the page, through the app's state service. */
async function watchCommands() {
  try {
    const { watch } = await import(`${BASE}/api/state/client.js`)
    watch('composer.command', (command) => {
      if (!command || command.type === 'none') return
      applyCommand(command).catch(() => undefined)
    })
  } catch {
    // No state service (the app's own server without the row): the page still works, the agent just cannot drive it.
  }
}

/** Three takes on the lyric, on the current key, offered as buttons. */
function generateHooks() {
  const line = $('lyric').value
  const count = Math.max(2, Math.min(32, syllables(line) || 6))
  const bars = Math.max(1, Math.min(8, Number($('hook-bars').value) || 2))
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  state.hookTakes = variations({ count, bars, scaleSize: scale.length })
  $('hooks').innerHTML =
    `<p class="muted">${count} syllables \u00b7 ${bars} bars \u00b7 key ${state.root} ${nameOf(state.root)}</p>` +
    state.hookTakes
      .map(
        (take, index) =>
          `<div class="hit"><button type="button" class="play" data-hook="${index}">use</button>
            <button type="button" data-harmonize="${index}">harmonize</button>
            <span class="grow"><strong>${take.label}</strong></span>
            <span class="mono muted">${take.notes.map((note) => note.degree + 1).join(' ')}</span></div>`,
      )
      .join('')
}

/** Keep a take: it becomes the melody track and plays over the progression. */
/** Develop the last kept take: the motif transforms, each as the melody track. */
function developMotif(kind) {
  const source = state.motifSource
  if (!Array.isArray(source) || source.length === 0) {
    $('motif-row').dataset.note = 'press use on a take first'
    return
  }
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  // Markov learns the take's own transitions and walks them — a new line in the same idiom.
  const notes = kind === 'markov' ? markovLine(source, { length: Math.max(8, source.length * 2), seed: 7, scaleSize: scale.length }) : develop(source, kind, { scaleSize: scale.length, steps: 2, repeats: 2 })
  state.melody = toMidi(notes, scale, 12 + 12 * (state.register ?? 0))
  renderProgression()
  $('motif-row').dataset.note = `${kind} · ${notes.length} notes`
}

function keepHook(index) {
  const take = state.hookTakes?.[index]
  if (!take) return
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  state.melody = toMidi(take.notes, scale, 12 + 12 * (state.register ?? 0))
  state.motifSource = take.notes.map((note) => ({ degree: note.degree, start: note.start ?? note.onset / 4, duration: note.duration ?? Math.max(1, note.steps) / 4 }))
  renderProgression()
  if (state.progression.length > 0) startBacking(state.loop)
}

// ---------------------------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------------------------

const SCREENS = ['compose', 'identify', 'hook', 'chart', 'pack']

function showScreen(name) {
  const screen = SCREENS.includes(name) ? name : 'compose'
  for (const section of document.querySelectorAll('.screen')) section.classList.toggle('on', section.dataset.screen === screen)
  for (const link of document.querySelectorAll('#screens a')) link.classList.toggle('on', link.dataset.screen === screen)
  if (screen === 'pack') loadPack()
  if (screen === 'identify') renderFamilies()
}

function route() {
  const name = location.hash.replace(/^#\/?/, '') || 'compose'
  showScreen(name)
}

// ---------------------------------------------------------------------------------------------------------------
// A chart: sections of bars, played as a song
// ---------------------------------------------------------------------------------------------------------------

async function readChart() {
  const chart = $('chart-input').value
  const response = await fetch(`${BASE}/harmony/chart`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chart }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    $('chart-count').textContent = `\u00b7 ${data.error ?? 'cannot read that chart'}`
    return
  }
  state.chart = data
  renderRoadmap()
  return data
}

function renderRoadmap() {
  const chart = state.chart
  if (!chart) return
  $('chart-count').textContent = `\u00b7 ${chart.sections.length} sections \u00b7 ${chart.bars} bars`
  $('chart-roadmap').innerHTML = chart.sections
    .map(
      (section) => `<div class="section" data-goto="${section.label}">
        <strong>${section.label}</strong>
        <span class="muted small">${section.bars.length} bars</span>
        <div class="bars">${section.bars
          .map(
            (bar, index) => `<button type="button" class="bar-edit" data-bar="${index}" data-section="${section.label}" title="edit this bar">${bar.ending ? `<span class="badge">${bar.ending}</span>` : ''}${bar.text}</button>`,
          )
          .join('')}</div>
      </div>`,
    )
    .join('')
}

/** The song as a roadmap: key areas, pivots between them, each bar's numeral in its own key and the names. */
function renderChartRoadmap() {
  const chart = state.chart
  const host = $('chart-roadmap-view')
  if (!chart || !host) return
  const bars = []
  let bar = 0
  for (const section of chart.sections) {
    for (const entry of section.bars) {
      bar += 1
      if (entry.chords.length > 0) bars.push({ bar, numbers: entry.chords[0].numbers, label: entry.chords[0].symbol })
    }
  }
  if (bars.length === 0) {
    host.innerHTML = '<p class="muted small">Read a chart first.</p>'
    return
  }
  const plan = roadmap(bars)
  const areaName = (area) => `${area.root} ${nameOf(area.root)} ${area.mode}`
  host.innerHTML =
    `<div class="hit"><span class="grow"><strong>Key areas</strong> ${plan.areas.map((a) => `${areaName(a)} <span class="muted small">bars ${a.from}–${a.to}</span>`).join(' → ')}</span></div>` +
    plan.transitions
      .map((t) => `<div class="hit"><span class="grow"><strong>Pivots</strong> ${areaName(t.from)} → ${areaName(t.to)}: <span class="mono">${t.pivots.join(' ')}</span></span></div>`)
      .join('') +
    plan.names
      .filter((entry) => entry.names.length > 0)
      .map((entry) => `<div class="hit"><span class="grow"><strong>Names</strong> ${entry.names.join(', ')} <span class="muted small">(${areaName(entry.area)})</span></span></div>`)
      .join('') +
    `<div class="hit"><span class="grow"><strong>Numerals</strong> ${plan.perBar.map((row) => `${row.bar}:${row.numeral}`).join(' · ')}</span></div>`
}

/** A note pattern through the chart: arpeggio order, index cell and register, one line per bar. */
function playNotePattern() {
  const chart = state.chart
  const host = $('np-out')
  if (!chart || !host) return
  const bars = []
  for (const section of chart.sections) for (const bar of section.bars) if (bar.chords.length > 0) bars.push({ numbers: bar.chords[0].numbers, label: bar.text })
  if (bars.length === 0) {
    host.innerHTML = '<p class="muted small">No chords to run through.</p>'
    return
  }
  const cell = $('np-cell').value.split(/[^0-9]+/).map(Number).filter((n) => Number.isFinite(n))
  const octave = Number($('np-oct').value) || 0
  const order = $('np-order').value
  const lines = patternOver(bars, { order, cell: cell.length > 0 ? cell : null, octave, length: 8 })
  host.innerHTML =
    `<p class="muted small">${order}${cell.length > 0 ? ` · cell ${cell.join(' ')}` : ''} · octave ${octave >= 0 ? '+' : ''}${octave}</p>` +
    lines
      .map(
        (line, index) => `<div class="hit"><span class="mono muted" style="width:2.4em">${index + 1}</span>
          <span class="mono grow">${line.notes.map((entry) => entry.note).join(' ')}</span>
          <span class="muted small">${line.chord.join(' ')}</span></div>`,
      )
      .join('')
  const context = actx()
  const beat = beatSeconds(state.bpm, state.signature)
  const t0 = context.currentTime + 0.1
  const step = beat / 2
  let at = t0
  for (const line of lines) {
    for (const entry of line.notes) {
      const midi = 60 + semitone(entry)
      voice(context, midi + state.transpose, at, step * 0.9, 0.12)
      at += step
    }
  }
}

/** Every distinct symbol in the chart, analysed in the current key. */
async function analyzeChart() {
  const chart = state.chart
  const host = $('chart-analysis')
  if (!chart || !host) return
  const symbols = []
  for (const section of chart.sections) for (const bar of section.bars) for (const chord of bar.chords) if (!symbols.includes(chord.symbol)) symbols.push(chord.symbol)
  if (symbols.length === 0) {
    host.innerHTML = '<p class="muted small">No chords to analyse.</p>'
    return
  }
  const query = `root=${state.root}&mode=${state.mode === 'minor' ? 'minor' : 'major'}`
  const answers = await Promise.all(symbols.map((symbol) => getJSON(`${BASE}/harmony/analyze?symbol=${encodeURIComponent(symbol)}&${query}`).catch(() => null)))
  host.innerHTML = answers
    .filter(Boolean)
    .map(
      (row) => `<div class="hit">
        <button type="button" class="play" data-notes="${row.numbers.map((n) => midiOf(n) + state.transpose).join(',')}">▶</button>
        <strong class="grow mono">${row.symbol}</strong>
        <span class="mono muted">${row.numbers.join(' ')}</span>
        <span class="muted small">${row.family} · ${row.complexity} notes · <strong>${row.roman}</strong>${row.inKey ? '' : ' · outside the key'}</span>
      </div>`,
    )
    .join('')
}

/** Every bar of the chart with its substitutes: the original, then the alternatives, each heard in sequence. */
function reharmonizeChart() {
  const chart = state.chart
  const host = $('chart-reharmony')
  if (!chart || !host) return
  const rows = []
  for (const section of chart.sections) {
    section.bars.forEach((bar, index) => {
      for (const chord of bar.chords) rows.push({ where: `${section.label}${index + 1}`, numbers: chord.numbers, label: `${chord.symbol} ${chord.numbers.join(' ')}` })
    })
  }
  host.innerHTML =
    `<p class="muted small">${rows.length} bars · press a substitute to hear it after the original</p>` +
    rows
      .map((row, index) => {
        const alternatives = substitutions(row.numbers)
        const buttons = alternatives
          .map(
            (alt, at) => `<button type="button" data-reharm="${index}" data-alt="${at}" data-orig="${row.numbers.join(',')}" data-sub="${alt.numbers.join(',')}" title="${alt.why}">${alt.label}</button>`,
          )
          .join(' ')
        return `<div class="hit"><span class="mono muted" style="width:2.4em">${row.where}</span>
          <strong class="mono grow">${row.label}</strong> ${buttons}</div>`
      })
      .join('')
}

/** Original bar, then the substitute: the comparison the ear needs. */
function auditionReharm(orig, sub) {
  const context = actx()
  const beat = beatSeconds(state.bpm, state.signature)
  const bar = beat * 4
  const t0 = context.currentTime + 0.05
  const pluck = (numbers, at) => {
    for (const n of numbers) voice(context, midiOf(n) + state.transpose, at, bar * 0.8, 0.22)
    voice(context, midiOf(numbers[0]) - 12 + state.transpose, at, bar * 0.8, 0.3)
  }
  pluck(orig, t0)
  pluck(sub, t0 + bar)
}

/** The chart text is the source of truth: an edit writes it back and reads the chart again. */
function editBar(sectionLabel, index, text) {
  const chart = state.chart
  const section = chart?.sections.find((candidate) => candidate.label === sectionLabel)
  if (!section) return
  const lines = [...$('chart-input').value.split(/\r?\n/)]
  let cursor = 0
  let edited = false
  for (let line = 0; line < lines.length && !edited; line++) {
    if (!lines[line].includes(`[${sectionLabel}]`)) continue
    const parts = lines[line].split('|')
    // parts[0] is the marker, parts[1..] are the bars of that line
    const at = index - cursor + 1
    if (at > 0 && at < parts.length) {
      parts[at] = ` ${text} `
      lines[line] = parts.join('|')
      edited = true
    }
  }
  if (!edited) return
  $('chart-input').value = lines.join('\n')
  readChart()
}

/** Play every bar of the chart, in order, at the tempo and with the style's kit. */
function playSong(fromLabel = null) {
  const chart = state.chart
  if (!chart || chart.sections.length === 0) return
  stopBacking()
  const form = Array.isArray(chart.order) && chart.order.length > 0 ? chart.order : null
  const context = actx()
  const beat = 60 / clampBpm(state.bpm)
  const barLength = beat * 4
  const style = styleById(state.style)
  const t0 = context.currentTime + 0.15
  let at = t0
  let barNumber = 0
  const items = []
  let started = form !== null || fromLabel === null
  // When the server resolved the form (repeats, endings, D.S., Coda), treat it as one section of bars.
  const sections = form !== null
    ? [{ label: 'form', bars: form.map((bar) => ({ text: bar.text, chords: bar.numbers?.length ? [{ numbers: bar.numbers }] : [] })) }]
    : chart.sections

  for (const section of sections) {
    if (!started && section.label !== fromLabel) continue
    started = true
    for (const bar of section.bars) {
      const events = barEvents(style, barNumber)
      const slots = bar.chords.length === 2 ? [0, 2] : [0]
      slots.forEach((offset, index) => {
        const chord = bar.chords[index]
        if (!chord) return
        const length = bar.chords.length === 2 ? 2 : 4
        for (const n of chord.numbers) {
          voice(context, midiOf(n) + state.transpose, at + offset * beat, length * beat * 0.95, 0.3)
          items.push({ lane: laneOf(n - 1 + state.transpose), start: at + offset * beat - t0, duration: length * beat * 0.95 })
        }
        voice(context, midiOf(chord.numbers[0]) - 12 + state.transpose, at + offset * beat, length * beat * 0.95, 0.4)
      })
      for (const offset of events.kick) drumHit(context, 'kick', at + offset * beat)
      for (const offset of events.snare) drumHit(context, 'snare', at + offset * beat)
      for (const offset of events.hat) drumHit(context, 'hat', at + offset * beat, 0.6)
      if (state.metronome) for (let b = 0; b < 4; b++) clickAt(context, at + b * beat, b === 0)
      const numbers = bar.chords[0]?.numbers ?? []
      if (numbers.length > 0) {
        const when = Math.max(0, (at - context.currentTime) * 1000)
        setTimeout(() => prompt(`${numbers.map(nameOf).join(' ')} \u00b7 ${numbers.join(' ')}`, `bar ${bar.text}`), when)
      }
      at += barLength
      barNumber += 1
    }
  }

  beginRoll(items, `song \u00b7 ${barNumber} bars`, 0.15)
  const end = at - context.currentTime
  backing = setInterval(() => {
    if (context.currentTime - t0 > end + 0.4) stopBacking()
  }, 250)
}

/** Put a chord under every note of a take, stacked in the key. */
function harmonizeTake(index) {
  const take = state.hookTakes?.[index]
  if (!take) return
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  const melody = take.notes.map((note) => note.degree + 1)
  if (state.harmonyKind !== 'stacked') {
    // Interval harmonies: a third, sixth or tenth above each note, with its consonance.
    const line = intervalHarmony(melody, scale, state.harmonyKind === 'third' ? 'third' : state.harmonyKind === 'sixth' ? 'sixth' : 'tenth', 1)
    state.harmony = line.map((row) => ({ note: row.note, chord: [row.note, ...row.added], label: `${row.added.join(' ')} · consonance ${Math.round(row.consonance * 100)}%` }))
    $('harmony').innerHTML =
      `<p class="muted">${take.label} · ${state.harmonyKind}s above the melody · key ${state.root} ${nameOf(state.root)}</p>` +
      line
        .map(
          (row, index) => `<div class="hit">
            <span class="mono muted" style="width:2.2em">${row.note}</span>
            <span class="mono grow">${row.added.join(' ')}</span>
            <span class="muted small">consonance ${Math.round(row.consonance * 100)}%</span>
            <button type="button" class="play" data-harmony="${index}">▶</button>
          </div>`,
        )
        .join('')
    return
  }
  state.harmony = harmonize(melody, scale, 4)
  // Write the harmonised line into the progression, the same way adding a chord does.
  state.progression = state.harmony.map((line) => ({ numbers: line.chord, root: line.chord[0] }))
  saveProgression()
  renderProgression()
  $('harmony').innerHTML =
    `<p class="muted">${take.label} · one chord per note · key ${state.root} ${nameOf(state.root)}</p>` +
    state.harmony
      .map(
        (line, i) => `<div class="hit">
          <span class="mono muted" style="width:2.2em">${line.note}</span>
          <span class="mono grow">${line.chord.join(' ')}</span>
          ${line.inScale ? '' : '<span class="muted small">outside</span>'}
          <button type="button" class="play" data-harmony="${i}">▶</button>
        </div>`,
      )
      .join('') +
    `<p class="muted small">This is your progression now — press Play. Each chord also plays from its ▶.</p>`
}

// ---------------------------------------------------------------------------------------------------------------
// The tour and the simple view
// ---------------------------------------------------------------------------------------------------------------

let tourAt = -1

function tourClear() {
  for (const el of document.querySelectorAll('.tour-target')) el.classList.remove('tour-target')
}

function tourStep(index) {
  tourClear()
  tourAt = index
  const box = $('tour-box')
  if (index < 0 || index >= TOUR.length) {
    box?.classList.remove('on')
    return
  }
  const step = TOUR[index]
  const target = document.getElementById(step.target)
  target?.classList.add('tour-target')
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  $('tour-text').textContent = step.text
  $('tour-count').textContent = `${index + 1} / ${TOUR.length}`
  box.classList.add('on')
}

/** The four parts, each with a mute and a fader. */
function renderTracks() {
  const host = $('tracks')
  if (!host) return
  host.innerHTML = state.tracks
    .map(
      (track) => `<div class="track">
        <label class="ctl"><input type="checkbox" data-mute="${track.id}" ${track.mute ? 'checked' : ''}> ${track.label}</label>
        <select data-instrument="${track.id}" aria-label="${track.label} instrument" ${track.id === 'drums' ? 'disabled' : ''}>
          ${INSTRUMENTS.map((instrument) => `<option value="${instrument.id}" ${instrument.id === track.instrument ? 'selected' : ''}>${instrument.label}</option>`).join('')}
        </select>
        <input type="range" min="0" max="100" value="${Math.round(track.gain * 100)}" data-gain="${track.id}" aria-label="${track.label} volume">
        <span class="mono muted small">${Math.round(effectiveGain(track) * 100)}%</span>
      </div>`,
    )
    .join('')
}

/** Euclid: draw k pulses over n steps and hear them as a one-bar hat pattern. */
function renderEuclid() {
  const pattern = euclidean(Number($('eu-steps').value), Number($('eu-pulses').value))
  state.euclid = pattern
  if ($('eu-grid')) state.euclidBase = state.euclidBase ?? [...pattern]
  $('eu-grid').innerHTML = pattern.map((on) => `<div class="step ${on ? 'on' : ''}"></div>`).join('')
  $('eu-even').textContent = `evenness ${Math.round(evenness(pattern) * 100)}% · ${patternString(pattern)}`
}

function renderEuclidFrom(pattern) {
  $('eu-grid').innerHTML = pattern.map((on) => `<div class="step ${on ? 'on' : ''}"></div>`).join('')
  // Rounded, the way a rhythm is described in words: the product of the distribution and the space it leaves.
  $('eu-even').textContent = `product ${Math.round(evenness(pattern) * oddness(pattern) * 100)}% · oddness ${Math.round(oddness(pattern) * 100)}% · depth ${depth(pattern).toFixed(1)} · ${patternString(pattern)}`
}

/** Hooks locked to the current groove: one note per onset of the Euclid pattern, four contours. */
function makeGrooveHooks() {
  const pattern = state.euclid ?? euclidean(Number($('eu-steps').value), Number($('eu-pulses').value))
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  state.grooveTakes = hooksOnGroove(pattern, { seed: 7 + pattern.length, count: 4, scaleSize: scale.length })
  $('eu-hooks-out').innerHTML =
    `<p class="muted small">${pattern.filter(Boolean).length} onsets · key ${state.root} ${nameOf(state.root)}</p>` +
    state.grooveTakes
      .map(
        (take, index) => `<div class="hit"><button type="button" class="play" data-groove-use="${index}">use</button>
          <span class="grow"><strong>${take.label}</strong></span>
          <span class="mono muted">${take.notes.map((note) => note.degree + 1).join(' ')}</span></div>`,
      )
      .join('')
}

/** Keep a groove take as the melody track. */
function keepGrooveTake(index) {
  const take = state.grooveTakes?.[index]
  if (!take) return
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  const notes = take.notes.map((note) => ({ degree: note.degree, start: note.onset / 4, duration: Math.max(1, note.steps) / 4 }))
  state.melody = toMidi(notes, scale, 12 + 12 * (state.register ?? 0))
  renderProgression()
}

/** Another pass through the same grid: each onset survives with the keep chance, seeded, so passes differ. */
function nextPass() {
  const base = state.euclidBase ?? state.euclid ?? []
  if (base.length === 0) return
  const probabilities = withProbability(base, Number($('eu-prob').value) / 100)
  const pass = samplePass(probabilities, 7 + (state.pass ?? 0) * 101)
  state.pass = (state.pass ?? 0) + 1
  state.euclid = pass
  renderEuclidFrom(pass)
}

function playEuclid() {
  const pattern = state.euclid ?? euclidean(Number($('eu-steps').value), Number($('eu-pulses').value))
  const context = actx()
  const sixteenth = beatSeconds(state.bpm, state.signature) / 4
  const at = context.currentTime + 0.1
  const drumGain = effectiveGain(state.tracks.find((t) => t.id === 'drums'))
  pattern.forEach((on, index) => {
    if (!on) return
    drumHit(context, index === 0 ? 'kick' : 'hat', at + index * sixteenth, 0.6 * drumGain)
  })
}

/** Key explorer: what else lives in the key — secondary dominants, their ii, substitutes, chord scales. */
function renderExplorer() {
  const host = $('explorer-secondary')
  if (!host) return
  const data = explore(state.root, state.keyType)
  $('explorer-key').textContent = `· key ${state.root} ${nameOf(state.root)} · ${state.keyType}`
  const line = (label, numbers, extra = '') => {
    const midi = numbers.map((n) => midiOf(n) + state.transpose).join(',')
    return `<div class="hit">
      <button type="button" class="play" data-notes="${midi}">▶</button>
      <span class="grow"><strong>${label}</strong> <span class="mono muted">${numbers.join(' ')}</span>${extra}</span>
    </div>`
  }
  host.innerHTML =
    data.secondary.length === 0
      ? '<p class="muted small">Secondary dominants are a major-key idea; the chord scales below still apply.</p>'
      : data.secondary
          .map((entry) => `${line(entry.ii.label, entry.ii.numbers, ' → ')}${line(entry.dominant.label, entry.dominant.numbers, ` → ${entry.of}`)}${line(entry.substitute.label, entry.substitute.numbers, ` (tritone, for ${entry.dominant.label})`)}`)
          .join('')
  $('explorer-scales').innerHTML = data.chordScales
    .map((row) => `<div class="hit"><span class="grow"><strong>${row.roman} ${row.quality}</strong> <span class="mono muted">${row.numbers.join(' ')}</span></span><span class="mono muted small">${row.scaleId}</span></div>`)
    .join('')
}

/** Scale families: the modes of every family, side by side, filtered by the numbers of a chord. */
async function renderFamilies() {
  const host = $('families')
  if (!host) return
  if (state.families === undefined) {
    const response = await fetch(`${BASE}/harmony/families`)
    state.families = (await response.json()).families ?? []
  }
  const filter = state.familyFit ?? []
  host.innerHTML = state.families
    .map((family) => {
      const rows = family.modes
        .map((mode) => {
          const pcs = new Set(mode.intervals)
          const fits = filter.length === 0 || filter.every((n) => pcs.has(((n - 1) % 12 + 12) % 12))
          const numbers = mode.intervals.map((i) => i + 1).join(' ')
          return `<div class="mode-row ${fits ? '' : 'dim'}" data-mode="${mode.id}"><span class="mono">${numbers}</span><span class="muted small">${mode.name}</span></div>`
        })
        .join('')
      return `<div class="family-col"><strong class="section-label">${family.label}</strong>${rows}</div>`
    })
    .join('')
}

/** Focus mode: the roll, the keyboard and the transport; the panels step aside. Remembered per browser. */
function applyFocus(focus) {
  document.body.classList.toggle('focus', focus)
  const button = $('focus')
  if (button) button.setAttribute('aria-pressed', String(focus))
  try {
    localStorage.setItem('composer.focus', focus ? '1' : '0')
  } catch {}
}

/** Write a melody over the progression — no lyric: pick bars, density and the safe→bold dial. */
async function writeOverProgression() {
  if (state.progression.length === 0) {
    $('wm-out').textContent = '· add chords first'
    return
  }
  const scale = state.key?.scale?.numbers ?? [1, 3, 5, 6, 8, 10, 12]
  const bold = Number($('wm-bold').value) / 100
  const bars = Number($('wm-bars').value) || 4
  const density = Number($('wm-density').value) || 4
  const notes = writeMelody({ progression: state.progression, scale, bars, density, bold, seed: 7 + bars * 31 })
  state.melody = toMidi(notes, scale)
  state.progression = state.progression
  $('wm-out').textContent = `· ${notes.length} notes · ${Math.round(boldness(notes, state.progression, scale) * 100)}% off the chord`
  renderProgression()
}

/** The command palette: type, arrow, Enter. Every entry runs the same action the page's own control does. */
let paletteIndex = 0
let paletteItems = []

function renderPalette() {
  const items = filterCommands($('palette-input').value)
  paletteItems = items
  paletteIndex = Math.max(0, Math.min(paletteIndex, items.length - 1))
  $('palette-list').innerHTML =
    items.length === 0
      ? '<div class="palette-empty muted small">no command matches</div>'
      : items
          .map(
            (command, index) => `<div class="palette-row ${index === paletteIndex ? 'sel' : ''}" data-command="${command.id}">
              <span class="palette-group muted small">${command.group}</span>
              <span class="grow"><strong>${command.label}</strong> <span class="muted small">${command.hint ?? ''}</span></span>
            </div>`,
          )
          .join('')
}

function openPalette() {
  const palette = $('palette')
  palette.hidden = false
  $('palette-input').value = ''
  paletteIndex = 0
  renderPalette()
  $('palette-input').focus()
}

function closePalette() {
  $('palette').hidden = true
}

/** Run one command. The palette is a front door onto the same controls, not a second implementation. */
function runCommand(id) {
  closePalette()
  if (id.startsWith('screen:')) {
    location.hash = `#/${id.slice(7)}`
    return
  }
  if (id === 'transport:play') { $('play-prog').click(); return }
  if (id === 'transport:stop') { $('stop-prog').click(); return }
  if (id === 'toggle:loop') { $('loop').click(); return }
  if (id === 'toggle:metronome') { $('metronome').click(); return }
  if (id === 'toggle:focus') { applyFocus(!document.body.classList.contains('focus')); return }
  if (id === 'action:write-melody') { writeOverProgression(); return }
  if (id === 'action:export') { $('export-prog').click(); return }
  if (id === 'action:tour') { startTour() }
}

function startTour() {
  location.hash = '#/compose'
  setTimeout(() => tourStep(0), 120)
}

function applySimple(simple) {
  document.body.classList.toggle('simple', simple)
}

function start() {
  restoreDocument()
  fillSelects()
  if ($('style')) {
    $('style').innerHTML = STYLES.map((style) => `<option value="${style.id}">${style.label}</option>`).join('')
    $('style').value = state.style
  }
  buildKeys()
  renderMoods()
  wire()
  renderProgression()
  refresh()
  addEventListener('beforeunload', saveDocument)
  setInterval(saveDocument, 3000)
  drawRoll()
  route()
  addEventListener('hashchange', route)
  watchCommands()
}

start()
