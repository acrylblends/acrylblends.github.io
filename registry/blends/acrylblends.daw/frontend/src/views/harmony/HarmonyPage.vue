<script setup lang="ts">
// The Harmony workspace: our own generated chord & progression pack (all 22 chord qualities on the 12 roots; the
// progressions the seven modes of the major family build from their own triads) on the shared harmony engine. A
// progression tray with move / duplicate / remove, borrowed chords, a bass line, a backing style with its drums,
// 50–150 % tempo, a looped player with a metronome, MIDI export and "open in the editor".
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { createProject } from '../../api/projects'
import { getSharedAudioCtx } from '../../composables/audioPlayback'
import { pianoKey, playPianoNotes, type PianoPlayback } from '../../audio/pianoSynth'
import { pianoLoaded, loadPianoSamples } from '../../audio/sampledPiano'
import { playSampledPianoNotes } from '../../audio/sampledPianoPlayback'
import { drumVoice } from '../../audio/timelineEngine'
import { defaultChannelSettings, defaultMasterSettings } from '../../audio/mixerEngine'
import type { TimelineProject } from '../../audio/timelineTypes'
import { parseMidiBytes, type MidiNote } from '../../audio/midiParse'
import { midiNumbersFromNotes, type NumberCount } from '../../utils/midiNumbers'
import { identifyNumbers, identifyProgression, scalesForNumbers, type NumberIdentify, type ScaleFit } from '../../utils/harmonyIdentify'
import { MOODS, moodBpmPct, moodChords, surpriseChoice, type Mood } from '../../utils/harmonyMoods'
import { COMMON_PROGRESSIONS, commonProgression, nextChordIdeas, type ChordIdea } from '../../utils/harmonyCommon'
import { BACKING_STYLES } from '../../utils/backingStyles'
import { TRACK_COLORS } from '../../utils/trackColors'
import { projectToMidi } from '../../utils/projectMidi'
import { harmonyDrumHits, harmonyPlaybackNotes, harmonyTracks, voicedMidis } from '../../utils/harmonyScore'
import {
  BORROWED_CHORDS, KEY_NAMES, PACK_MODES, borrowedChord, chordPack, progressionPack, voicingPack,
  type PackChord, type PackProgression, type PackVoicing,
} from '../../utils/harmonyPack'

const { t } = useI18n()
const router = useRouter()

const root = ref(1)
const modeIndex = ref(0)
const chordQuery = ref('')
const progQuery = ref('')
const bars = ref<3 | 4>(4)
const startOnTonic = ref(true)
const progLimit = ref(60)

const mode = computed(() => PACK_MODES[modeIndex.value] ?? PACK_MODES[0]!)
const chords = computed(() => chordPack(undefined, chordQuery.value))
const voicingMode = ref(false)
const voicings = computed(() => (voicingMode.value ? voicingPack(undefined, chordQuery.value) : []))
const chordLimit = ref(120)
const chordSlice = computed(() => chords.value.slice(0, chordLimit.value))
const voicingSlice = computed(() => voicings.value.slice(0, chordLimit.value))
const chordShown = computed(() => (voicingMode.value ? voicingSlice.value.length : chordSlice.value.length))
const chordTotal = computed(() => (voicingMode.value ? voicings.value.length : chords.value.length))
watch([chordQuery, voicingMode], () => { chordLimit.value = 120 })
const pack = computed(() => progressionPack(root.value, mode.value.id, {
  bars: bars.value,
  startOnTonic: startOnTonic.value,
  query: progQuery.value,
  limit: progLimit.value,
}))

// ---- the progression tray and its sound ----
interface TrayChord {
  name: string
  roman: string
  root: number
  numbers: number[]
  /** A voicing's semitone offsets above its bass (set for an inversion added from the voicing pack). */
  voicing?: number[]
  /** The lowest note's pitch class for a voicing. */
  bass?: number
}
const tray = ref<TrayChord[]>([])
const trayValid = computed(() => tray.value.length > 0)

/** The tempo control is a percentage of the studio's 120: 50 % = 60 BPM, 150 % = 180 BPM. */
const BASE_BPM = 120
const bpmPct = ref(100)
const bpm = computed(() => Math.round((BASE_BPM * bpmPct.value) / 100))
const barSec = computed(() => (60 / bpm.value) * 4)
const addBass = ref(true)
const styleId = ref('')
const loop = ref(true)
const metronome = ref(true)

// ---- the sound: the sampled Salamander grand piano (the editor's Piano bank) or the synth voice it replaced ----
type HarmonySound = 'piano' | 'synth'
const SOUND_KEY = 'acryldaw_harmony_sound'
function readSound(): HarmonySound {
  try {
    if (localStorage.getItem(SOUND_KEY) === 'synth') return 'synth'
  } catch {
    // private mode: the piano stays the default
  }
  return 'piano'
}
const sound = ref<HarmonySound>(readSound())
const pianoReady = ref(pianoLoaded())
const pianoLoading = ref(false)
/** Fetches and decodes the 30 Salamander samples once; true when the sampled piano can sound. */
async function ensurePiano(): Promise<boolean> {
  if (pianoLoaded()) {
    pianoReady.value = true
    return true
  }
  pianoLoading.value = true
  try {
    const ok = await loadPianoSamples()
    pianoReady.value = ok
    return ok
  } finally {
    pianoLoading.value = false
  }
}
/** The notes on whichever sound is on (the synth when the piano samples could not be decoded). */
function startNotes(notes: MidiNote[], onEnded?: () => void, startAt?: number): PianoPlayback {
  return sound.value === 'piano' && pianoReady.value
    ? playSampledPianoNotes(notes, 0, onEnded, startAt)
    : playPianoNotes(notes, 0, onEnded, startAt)
}
/** A quick chord audition (pack click, borrowed chord): the sampled piano when on, else the synth's keys. */
async function previewMidis(midis: number[]): Promise<void> {
  stop()
  const audio = getSharedAudioCtx()
  if (audio.state === 'suspended') void audio.resume()
  if (sound.value === 'piano' && (await ensurePiano())) {
    const notes = midis.map((note) => ({ note, startSec: 0, durationSec: 1.8, velocity: 90, channel: 1 }))
    const preview = playSampledPianoNotes(notes, 0)
    playbacks.push(preview)
    setTimeout(() => { playbacks = playbacks.filter((item) => item !== preview) }, 2600)
    return
  }
  for (const note of midis) pianoKey(note, 90)
}

let playbacks: PianoPlayback[] = []
const sources: AudioScheduledSourceNode[] = []
let loopTimer: ReturnType<typeof setTimeout> | null = null
const playing = ref(false)

function stop(): void {
  if (loopTimer !== null) {
    clearTimeout(loopTimer)
    loopTimer = null
  }
  for (const playback of playbacks) playback.stop()
  playbacks = []
  for (const source of sources.splice(0)) {
    try { source.stop() } catch { /* already ended */ }
  }
  playing.value = false
}

function click(at: number, accent: boolean): void {
  const audio = getSharedAudioCtx()
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.frequency.value = accent ? 1500 : 1000
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.12, at + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06)
  osc.connect(gain)
  gain.connect(audio.destination)
  osc.start(at)
  osc.stop(at + 0.08)
  sources.push(osc)
}

function schedulePass(startAt: number): void {
  if (!playing.value || tray.value.length === 0) return
  const audio = getSharedAudioCtx()
  const options = { bpm: bpm.value, addBass: addBass.value, style: styleId.value }
  const passLen = tray.value.length * barSec.value
  playbacks.push(startNotes(harmonyPlaybackNotes(tray.value, options), loop.value ? undefined : () => stop(), startAt))
  if (styleId.value !== '') {
    const out = audio.createGain()
    out.gain.value = 0.9
    out.connect(audio.destination)
    for (const hit of harmonyDrumHits(tray.value, options)) {
      const voice = drumVoice(audio, out, hit.note, startAt + hit.startSec, hit.velocity)
      if (voice) sources.push(...voice.sources)
    }
  }
  if (metronome.value) {
    const beatSec = 60 / bpm.value
    for (let beat = 0; beat < tray.value.length * 4; beat += 1) click(startAt + beat * beatSec, beat % 4 === 0)
  }
  if (loop.value) {
    loopTimer = setTimeout(() => schedulePass(startAt + passLen), Math.max(0, (startAt + passLen - audio.currentTime - 0.3) * 1000))
  }
}

async function play(): Promise<void> {
  if (tray.value.length === 0) return
  stop()
  playing.value = true
  if (sound.value === 'piano') await ensurePiano()
  if (!playing.value) return
  const audio = getSharedAudioCtx()
  if (audio.state === 'suspended') void audio.resume()
  schedulePass(audio.currentTime + 0.12)
}

function preview(numbers: number[]): void {
  void previewMidis(numbers.map((number) => 60 + (((Math.round(number) - 1) % 12) + 12) % 12))
}
function playChord(chord: PackChord): void {
  preview(chord.numbers)
}
function previewVoicing(voicing: PackVoicing): void {
  void previewMidis(voicedMidis({ numbers: voicing.numbers, voicing: voicing.intervals, bass: voicing.bass }))
}
function addVoicing(voicing: PackVoicing): void {
  tray.value = [...tray.value, {
    name: voicing.name, roman: '', root: voicing.root, numbers: voicing.numbers, voicing: voicing.intervals, bass: voicing.bass,
  }]
  previewVoicing(voicing)
}

function pushChord(chord: { name: string; roman?: string; numbers: number[] }): void {
  tray.value = [...tray.value, { name: chord.name, roman: chord.roman ?? '', root: chord.numbers[0] ?? 1, numbers: chord.numbers }]
}
function addChord(chord: PackChord): void {
  pushChord(chord)
  preview(chord.numbers)
}
function addBorrowed(id: string): void {
  const chord = borrowedChord(root.value, id)
  if (chord) addChord(chord)
}
function usePack(prog: PackProgression): void {
  stop()
  tray.value = prog.names.map((name, i) => ({ name, roman: prog.romans[i] ?? '', root: prog.numbers[i]?.[0] ?? 1, numbers: prog.numbers[i] ?? [] }))
}
function removeTray(index: number): void {
  tray.value = tray.value.filter((_, i) => i !== index)
}
function clearTray(): void {
  stop()
  tray.value = []
}
/** Loads one of the Composer's named progressions in the current key and mode. */
function useCommon(id: string): void {
  stop()
  tray.value = commonProgression(root.value, mode.value.id, id).map((chord) => ({
    name: chord.name, roman: chord.roman, root: chord.numbers[0] ?? 1, numbers: chord.numbers,
  }))
}
/** The next-chord ideas: the mode's own triads, then the borrowed ones, without the chord just used. */
const nextIdeas = computed<ChordIdea[]>(() => {
  const last = tray.value[tray.value.length - 1]
  return nextChordIdeas(root.value, mode.value.id, last?.name ?? '')
})
function addIdea(idea: ChordIdea): void {
  pushChord({ name: idea.name, roman: idea.roman, numbers: idea.numbers })
  preview(idea.numbers)
}
function moveChord(index: number, by: -1 | 1): void {
  const next = index + by
  if (next < 0 || next >= tray.value.length) return
  const copy = [...tray.value]
  const [moving] = copy.splice(index, 1)
  copy.splice(next, 0, moving!)
  tray.value = copy
}
function duplicateChord(index: number): void {
  const copy = [...tray.value]
  copy.splice(index + 1, 0, { ...tray.value[index]! })
  tray.value = copy
}
async function playPack(prog: PackProgression): Promise<void> {
  stop()
  playing.value = true
  if (sound.value === 'piano') await ensurePiano()
  if (!playing.value) return
  const notes = harmonyPlaybackNotes(prog.numbers.map((numbers) => ({ numbers })), { bpm: bpm.value, addBass: addBass.value, style: '' })
  playbacks = [startNotes(notes, () => { playing.value = false; playbacks = [] }, getSharedAudioCtx().currentTime + 0.08)]
}

const options = computed(() => ({ bpm: bpm.value, addBass: addBass.value, style: styleId.value }))

function download(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'audio/midi' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
function label(): string {
  return `${KEY_NAMES[root.value - 1]} ${mode.value.name}`
}
function exportMidi(): void {
  if (tray.value.length === 0) return
  stop()
  const tracks = harmonyTracks(tray.value, options.value)
  const bytes = projectToMidi({
    bpm: bpm.value,
    lanes: tracks.map((track) => ({
      name: track.name, instrument: track.instrument,
      clips: [{ type: 'midi', timelineStart: 0, trimStart: 0, notes: track.notes }],
    })),
  })
  download(`${label().replace(' ', '-').toLowerCase()}-harmony.mid`, bytes)
}

const opening = ref(false)
async function openInEditor(): Promise<void> {
  if (tray.value.length === 0 || opening.value) return
  stop()
  opening.value = true
  try {
    const tracks = harmonyTracks(tray.value, options.value)
    const endSec = tray.value.length * barSec.value
    const lanes = tracks.map((track, index) => ({
      id: crypto.randomUUID(),
      name: track.name,
      clips: [{
        id: crypto.randomUUID(), type: 'midi' as const, sourceLabel: track.name,
        timelineStart: 0, trimStart: 0, trimEnd: endSec, fadeInDuration: 0, fadeOutDuration: 0,
        instrument: track.instrument, notes: track.notes,
      }],
      settings: defaultChannelSettings(),
      colorId: TRACK_COLORS[index % TRACK_COLORS.length]!.id,
    }))
    const project: TimelineProject = {
      version: 1, lanes, master: defaultMasterSettings(), pxPerSecond: 60, bpm: bpm.value, snapEnabled: true,
      sections: [{ id: crypto.randomUUID(), name: label(), startSec: 0, endSec }],
    }
    const saved = await createProject(`${label()} harmony`, project)
    await router.push(`/editor/${saved.id}`)
  } catch (error) {
    console.error('harmony: could not open the editor', error)
  } finally {
    opening.value = false
  }
}

// ---- moods, identify and a MIDI file's numbers ----
function applyMood(mood: Mood): void {
  stop()
  const index = PACK_MODES.findIndex((m) => m.id === mood.scaleId)
  if (index >= 0) modeIndex.value = index
  bpmPct.value = moodBpmPct(mood)
  tray.value = moodChords(root.value, mood).map((chord) => ({ name: chord.name, roman: chord.roman, root: chord.numbers[0] ?? 1, numbers: chord.numbers }))
}
function surprise(): void {
  stop()
  const pick = surpriseChoice()
  root.value = pick.root
  applyMood(pick.mood)
}

const identifyText = ref('')
const identifyResult = computed(() => identifyProgression(identifyText.value))
function useIdentified(): void {
  const result = identifyResult.value
  if (result.parsed.chords.length === 0) return
  stop()
  const romans = result.keys[0]?.romans ?? []
  tray.value = result.parsed.chords.map((chord, index) => ({
    name: chord.name, roman: romans[index] ?? '', root: chord.root, numbers: chord.numbers,
  }))
}

const midiName = ref('')
const midiError = ref('')
const midiResult = ref<null | {
  numbers: NumberCount[]
  noteCount: number
  durationSec: number
  tempoBpm: number
  scales: ScaleFit[]
  keys: NumberIdentify['keys']
  notes: MidiNote[]
}>(null)
let midiPlayback: PianoPlayback | null = null
const midiPlaying = ref(false)
function stopMidi(): void {
  midiPlayback?.stop()
  midiPlayback = null
  midiPlaying.value = false
}
async function playMidiFile(): Promise<void> {
  const result = midiResult.value
  if (result === null || result.notes.length === 0) return
  stopMidi()
  midiPlaying.value = true
  if (sound.value === 'piano') await ensurePiano()
  if (!midiPlaying.value) return
  midiPlayback = startNotes(result.notes, () => { midiPlaying.value = false; midiPlayback = null })
}
async function onMidiFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  midiError.value = ''
  midiName.value = file.name
  try {
    const parsed = parseMidiBytes(await file.arrayBuffer())
    stopMidi()
    if (parsed.notes.length === 0) {
      midiResult.value = null
      midiError.value = t('harmony.midiEmpty')
    } else {
      const analysis = midiNumbersFromNotes(parsed.notes)
      midiResult.value = {
        numbers: analysis.numbers, noteCount: analysis.noteCount, durationSec: parsed.durationSec, tempoBpm: parsed.tempoBpm,
        scales: scalesForNumbers(analysis.set, 8),
        keys: identifyNumbers(analysis.set).keys,
        notes: parsed.notes,
      }
    }
  } catch {
    midiResult.value = null
    midiError.value = t('harmony.midiBad')
  }
  input.value = ''
}

watch(tray, () => { if (playing.value) stop() }, { deep: true })
watch([bpmPct, addBass, styleId, loop, metronome], () => { if (playing.value) stop() })
watch(sound, (value) => {
  if (playing.value) stop()
  try { localStorage.setItem(SOUND_KEY, value) } catch { /* private mode */ }
  if (value === 'piano') void ensurePiano()
})
onMounted(() => { if (sound.value === 'piano') void ensurePiano() })
onBeforeUnmount(() => { stop(); stopMidi() })
</script>

<template>
  <div class="space-y-5">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-text">{{ t('harmony.title') }}</h1>
        <p class="mt-1 max-w-3xl text-sm leading-6 text-text-dim">{{ t('harmony.subtitle') }}</p>
      </div>
      <router-link to="/editor" class="rounded-lg border border-border px-3 py-1.5 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text">{{ t('harmony.toEditor') }}</router-link>
    </header>

    <!-- Key and mode -->
    <section class="rounded-xl border border-border bg-panel p-4">
      <div class="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div>
          <p class="mb-1.5 text-xs font-semibold text-text-dim">{{ t('harmony.key') }}</p>
          <div class="flex flex-wrap gap-1" role="group" :aria-label="t('harmony.key')">
            <button
              v-for="(name, i) in KEY_NAMES" :key="name" type="button"
              class="min-w-9 rounded-md border px-2 py-1 text-xs transition-colors"
              :class="root === i + 1 ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'"
              :aria-pressed="root === i + 1" @click="root = i + 1"
            >{{ name }}</button>
          </div>
        </div>
        <div>
          <p class="mb-1.5 text-xs font-semibold text-text-dim">{{ t('harmony.mode') }}</p>
          <div class="flex flex-wrap gap-1" role="group" :aria-label="t('harmony.mode')">
            <button
              v-for="(m, i) in PACK_MODES" :key="m.id" type="button"
              class="rounded-md border px-2.5 py-1 text-xs transition-colors"
              :class="modeIndex === i ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'"
              :aria-pressed="modeIndex === i" @click="modeIndex = i"
            >{{ m.name }}</button>
          </div>
        </div>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <span class="text-xs font-semibold text-text-dim">{{ t('harmony.moods') }}</span>
        <button
          v-for="mood in MOODS" :key="mood.id" type="button"
          class="rounded-md border border-border px-2.5 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text"
          :title="mood.hint" @click="applyMood(mood)"
        >{{ mood.label }}</button>
        <button type="button" class="ms-auto rounded-md border border-accent1 px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-accent1/10" @click="surprise">{{ t('harmony.surprise') }}</button>
      </div>
    </section>

    <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <div class="space-y-5">
        <!-- The progression tray -->
        <section class="rounded-xl border border-border bg-panel p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-text">{{ t('harmony.progression') }}</h2>
            <div class="flex items-center gap-1.5">
              <button
                type="button" class="rounded-lg border border-accent1 px-3 py-1 text-xs font-medium text-text transition-colors hover:bg-accent1/10 disabled:opacity-40"
                :disabled="!trayValid && !playing" @click="playing ? stop() : play()"
              >{{ playing ? t('harmony.stop') : t('harmony.play') }}</button>
              <button
                type="button" class="rounded-lg border border-border px-3 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text disabled:opacity-40"
                :disabled="!trayValid" @click="clearTray"
              >{{ t('harmony.clear') }}</button>
            </div>
          </div>
          <div v-if="tray.length === 0" class="py-3 text-xs text-text-dim">{{ t('harmony.emptyProgression') }}</div>
          <div v-else class="flex flex-wrap gap-1.5" :aria-label="t('harmony.progression')">
            <span v-for="(item, i) in tray" :key="i" class="inline-flex items-center gap-0.5 rounded-md border border-border bg-panel-2 py-1 ps-2 pe-1 text-xs">
              <b class="font-semibold text-text">{{ item.name }}</b>
              <span v-if="item.roman" class="ms-1 text-text-dim">{{ item.roman }}</span>
              <button v-if="i > 0" type="button" class="ms-1 rounded px-0.5 text-text-dim transition-colors hover:text-text" :title="t('harmony.moveLeft')" :aria-label="t('harmony.moveLeft')" @click="moveChord(i, -1)">←</button>
              <button v-if="i < tray.length - 1" type="button" class="rounded px-0.5 text-text-dim transition-colors hover:text-text" :title="t('harmony.moveRight')" :aria-label="t('harmony.moveRight')" @click="moveChord(i, 1)">→</button>
              <button type="button" class="rounded px-0.5 text-text-dim transition-colors hover:text-text" :title="t('harmony.duplicate')" :aria-label="t('harmony.duplicate')" @click="duplicateChord(i)">⧉</button>
              <button type="button" class="rounded px-0.5 text-text-dim transition-colors hover:text-text" :title="t('harmony.remove')" :aria-label="t('harmony.remove')" @click="removeTray(i)">✕</button>
            </span>
          </div>

          <!-- The named progressions and ideas for the next chord -->
          <div class="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
            <span class="text-text-dim">{{ t('harmony.common') }}</span>
            <button
              v-for="named in COMMON_PROGRESSIONS" :key="named.id" type="button"
              class="rounded-md border border-border px-2 py-0.5 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text"
              @click="useCommon(named.id)"
            >{{ named.label }}</button>
            <span class="ms-3 text-text-dim">{{ t('harmony.next') }}</span>
            <button
              v-for="idea in nextIdeas" :key="idea.name" type="button"
              class="rounded-md border border-border px-2 py-0.5 text-xs transition-colors hover:bg-panel-2 hover:text-text"
              :class="idea.borrowed ? 'text-accent1-text' : 'text-text-dim'"
              @click="addIdea(idea)"
            >{{ idea.label }}</button>
          </div>

          <!-- Playback and backing controls -->
          <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-xs text-text-dim">
            <label class="flex items-center gap-2">
              {{ t('harmony.tempo') }}
              <input v-model.number="bpmPct" type="range" min="50" max="150" step="5" class="w-28 accent-accent1" :aria-label="t('harmony.tempo')" />
              <span class="tabular-nums text-text">{{ bpmPct }}% · {{ bpm }} BPM</span>
            </label>
            <label class="flex items-center gap-1.5"><input v-model="loop" type="checkbox" /> {{ t('harmony.loop') }}</label>
            <label class="flex items-center gap-1.5"><input v-model="metronome" type="checkbox" /> {{ t('harmony.metronome') }}</label>
            <label class="flex items-center gap-1.5"><input v-model="addBass" type="checkbox" /> {{ t('harmony.addBass') }}</label>
            <span class="flex items-center gap-1 text-xs">
              <span class="text-text-dim">{{ t('harmony.sound') }}</span>
              <button
                type="button" class="rounded-md border px-2 py-0.5 text-xs transition-colors"
                :class="sound === 'piano' ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'"
                :aria-pressed="sound === 'piano'" :title="t('harmony.soundPianoHint')" @click="sound = 'piano'"
              >{{ t('harmony.soundPiano') }}</button>
              <button
                type="button" class="rounded-md border px-2 py-0.5 text-xs transition-colors"
                :class="sound === 'synth' ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'"
                :aria-pressed="sound === 'synth'" :title="t('harmony.soundSynthHint')" @click="sound = 'synth'"
              >{{ t('harmony.soundSynth') }}</button>
              <span v-if="pianoLoading" class="text-[11px] text-text-dim">{{ t('harmony.soundLoading') }}</span>
            </span>
            <label class="flex items-center gap-1.5">
              {{ t('harmony.backing') }}
              <select v-model="styleId" class="rounded-md border border-border bg-panel-2 px-1.5 py-0.5 text-xs text-text" :aria-label="t('harmony.backing')">
                <option value="">{{ t('harmony.backingNone') }}</option>
                <option v-for="style in BACKING_STYLES" :key="style.id" :value="style.id">{{ style.label }}</option>
              </select>
            </label>
          </div>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <span class="text-[11px] text-text-dim">{{ t('harmony.borrow') }}</span>
            <button
              v-for="item in BORROWED_CHORDS" :key="item.id" type="button"
              class="rounded-md border border-border px-2 py-0.5 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text"
              @click="addBorrowed(item.id)"
            >{{ item.id }}</button>
            <span class="ms-auto flex gap-1.5">
              <button type="button" class="rounded-md border border-border px-2.5 py-1 text-xs text-text transition-colors hover:bg-panel-2 disabled:opacity-40" :disabled="!trayValid" @click="exportMidi">{{ t('harmony.exportMidi') }}</button>
              <button type="button" class="rounded-md border border-accent1 px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-accent1/10 disabled:opacity-40" :disabled="!trayValid || opening" @click="openInEditor">{{ t('harmony.openEditor') }}</button>
            </span>
          </div>
        </section>

        <!-- The chord pack -->
        <section class="rounded-xl border border-border bg-panel p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-text">{{ t('harmony.chordPack') }}</h2>
            <div class="flex flex-wrap items-center gap-2">
              <label class="flex items-center gap-1.5 text-xs text-text-dim">
                <input v-model="voicingMode" type="checkbox" :aria-label="t('harmony.voicings')" /> {{ t('harmony.voicings') }}
              </label>
              <input
                v-model="chordQuery" type="search" :placeholder="t('harmony.searchChords')" :aria-label="t('harmony.searchChords')"
                class="w-40 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text placeholder:text-text-dim"
              />
            </div>
          </div>
          <p class="mb-2 text-[11px] leading-4 text-text-dim">{{ voicingMode ? t('harmony.voicingPackCount', { count: chordTotal }) : t('harmony.chordPackCount', { count: chords.length }) }}</p>
          <div class="max-h-80 overflow-auto pe-1">
            <div v-if="chordShown === 0" class="py-3 text-xs text-text-dim">{{ t('harmony.noChords') }}</div>
            <div v-else class="flex flex-wrap gap-1.5">
              <template v-if="voicingMode">
                <span v-for="voicing in voicingSlice" :key="voicing.name" class="inline-flex items-center overflow-hidden rounded-md border border-border text-xs">
                  <button type="button" class="flex items-baseline gap-1.5 px-2 py-1 transition-colors hover:bg-panel-2" :title="t('harmony.playChord')" @click="previewVoicing(voicing)">
                    <span class="font-medium text-text">{{ voicing.name }}</span>
                    <span class="text-[10px] tabular-nums text-text-dim">{{ voicing.numbers.join('·') }}</span>
                  </button>
                  <button type="button" class="border-s border-border px-1.5 py-1 text-text-dim transition-colors hover:bg-accent1/10 hover:text-text" :title="t('harmony.addChord')" :aria-label="`${t('harmony.addChord')} ${voicing.name}`" @click="addVoicing(voicing)">+</button>
                </span>
              </template>
              <template v-else>
                <span v-for="chord in chordSlice" :key="chord.name" class="inline-flex items-center overflow-hidden rounded-md border border-border text-xs">
                  <button type="button" class="flex items-baseline gap-1.5 px-2 py-1 transition-colors hover:bg-panel-2" :title="t('harmony.playChord')" @click="playChord(chord)">
                    <span class="font-medium text-text">{{ chord.name }}</span>
                    <span class="text-[10px] tabular-nums text-text-dim">{{ chord.numbers.join('·') }}</span>
                  </button>
                  <button type="button" class="border-s border-border px-1.5 py-1 text-text-dim transition-colors hover:bg-accent1/10 hover:text-text" :title="t('harmony.addChord')" :aria-label="`${t('harmony.addChord')} ${chord.name}`" @click="addChord(chord)">+</button>
                </span>
              </template>
            </div>
          </div>
          <div v-if="chordShown < chordTotal" class="mt-2">
            <button type="button" class="rounded-lg border border-border px-3 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text" @click="chordLimit += 240">{{ t('harmony.showMoreChords') }}</button>
          </div>
        </section>
      </div>

      <!-- The progression pack -->
      <section class="rounded-xl border border-border bg-panel p-4">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">{{ t('harmony.progressionPack') }}</h2>
          <div class="flex items-center gap-2">
            <div class="flex overflow-hidden rounded-md border border-border text-xs" role="group" :aria-label="t('harmony.bars')">
              <button type="button" class="px-2 py-1 transition-colors" :class="bars === 3 ? 'bg-accent1/15 font-semibold text-text' : 'text-text-dim hover:bg-panel-2'" :aria-pressed="bars === 3" @click="bars = 3">3</button>
              <button type="button" class="border-s border-border px-2 py-1 transition-colors" :class="bars === 4 ? 'bg-accent1/15 font-semibold text-text' : 'text-text-dim hover:bg-panel-2'" :aria-pressed="bars === 4" @click="bars = 4">4</button>
            </div>
            <label class="flex items-center gap-1.5 text-xs text-text-dim">
              <input v-model="startOnTonic" type="checkbox" /> {{ t('harmony.startOnTonic') }}
            </label>
          </div>
        </div>
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <input
            v-model="progQuery" type="search" :placeholder="t('harmony.searchProgressions')" :aria-label="t('harmony.searchProgressions')"
            class="w-52 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text placeholder:text-text-dim"
          />
          <span class="text-[11px] text-text-dim">{{ t('harmony.packCount', { shown: pack.items.length, total: pack.total }) }}</span>
        </div>
        <div v-if="pack.items.length === 0" class="py-3 text-xs text-text-dim">{{ t('harmony.noProgressions') }}</div>
        <div v-else class="max-h-[30rem] space-y-1 overflow-auto pe-1">
          <div v-for="prog in pack.items" :key="prog.id" class="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-xs">
            <button type="button" class="rounded-md border border-border px-1.5 py-0.5 text-text-dim transition-colors hover:bg-panel-2 hover:text-text" :title="t('harmony.play')" :aria-label="`${t('harmony.play')} ${prog.romans.join(' ')}`" @click="playPack(prog)">▶</button>
            <div class="min-w-0 flex-1">
              <span class="font-semibold text-text">{{ prog.romans.join(' · ') }}</span>
              <span class="ms-2 text-text-dim">{{ prog.names.join(' ') }}</span>
            </div>
            <button type="button" class="shrink-0 rounded-md border border-border px-2 py-0.5 text-text-dim transition-colors hover:bg-accent1/10 hover:text-text" @click="usePack(prog)">{{ t('harmony.use') }}</button>
          </div>
        </div>
        <div v-if="pack.items.length < pack.total && pack.items.length >= progLimit" class="mt-2">
          <button type="button" class="rounded-lg border border-border px-3 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text" @click="progLimit += 60">{{ t('harmony.showMore') }}</button>
        </div>
      </section>
    </div>

    <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <!-- Identify: a pasted progression to its key -->
      <section class="rounded-xl border border-border bg-panel p-4">
        <h2 class="mb-2 text-sm font-semibold text-text">{{ t('harmony.identify') }}</h2>
        <p class="mb-2 text-[11px] leading-4 text-text-dim">{{ t('harmony.identifyHint') }}</p>
        <div class="flex gap-2">
          <input
            v-model="identifyText" type="text" :placeholder="t('harmony.identifyPlaceholder')" :aria-label="t('harmony.identify')"
            class="min-w-0 flex-1 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text placeholder:text-text-dim"
          />
          <button
            type="button" class="rounded-md border border-accent1 px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-accent1/10 disabled:opacity-40"
            :disabled="identifyResult.parsed.chords.length === 0" @click="useIdentified"
          >{{ t('harmony.use') }}</button>
        </div>
        <p v-if="identifyResult.parsed.unreadable.length > 0" class="mt-2 text-[11px] text-text-dim">{{ t('harmony.unreadable', { list: identifyResult.parsed.unreadable.join(' ') }) }}</p>
        <p v-if="identifyResult.parsed.chords.length > 0 && identifyResult.keys.length === 0" class="mt-2 text-[11px] text-text-dim">{{ t('harmony.noKey') }}</p>
        <ul v-else-if="identifyResult.keys.length > 0" class="mt-2 space-y-1">
          <li v-for="(key, i) in identifyResult.keys" :key="i" class="flex flex-wrap items-baseline gap-2 text-xs">
            <b class="text-text">{{ KEY_NAMES[key.root - 1] }} {{ key.scale }}</b>
            <span class="tabular-nums text-text-dim">{{ Math.round(key.score * 100) }}%</span>
            <span class="text-text-dim">{{ key.romans.map((roman) => roman ?? '–').join(' ') }}</span>
          </li>
        </ul>
      </section>

      <!-- A MIDI file's numbers -->
      <section class="rounded-xl border border-border bg-panel p-4">
        <h2 class="mb-2 text-sm font-semibold text-text">{{ t('harmony.midiNumbers') }}</h2>
        <p class="mb-2 text-[11px] leading-4 text-text-dim">{{ t('harmony.midiHint') }}</p>
        <input
          type="file" accept=".mid,.midi,audio/midi" :aria-label="t('harmony.midiNumbers')"
          class="block w-full text-xs text-text-dim file:me-3 file:rounded-md file:border file:border-border file:bg-panel-2 file:px-2 file:py-1 file:text-xs file:text-text"
          @change="onMidiFile"
        />
        <p v-if="midiError" class="mt-2 text-[11px] text-text-dim">{{ midiError }}</p>
        <div v-if="midiResult" class="mt-3 space-y-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-text-dim">{{ t('harmony.midiSummary', { name: midiName, notes: midiResult.noteCount, seconds: Math.round(midiResult.durationSec), bpm: Math.round(midiResult.tempoBpm) }) }}</p>
            <button
              type="button" class="rounded-md border border-accent1 px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-accent1/10"
              @click="midiPlaying ? stopMidi() : playMidiFile()"
            >{{ midiPlaying ? t('harmony.stop') : t('harmony.play') }}</button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <span v-for="item in midiResult.numbers" :key="item.number" class="inline-flex items-baseline gap-1 rounded-md border border-border bg-panel-2 px-2 py-1">
              <b class="text-text">{{ item.name }}</b><span class="tabular-nums text-text-dim">{{ item.number }} · ×{{ item.count }}</span>
            </span>
          </div>
          <p v-if="midiResult.keys.length > 0" class="text-text-dim"><span class="font-semibold text-text">{{ t('harmony.keys') }}</span> {{ midiResult.keys.slice(0, 3).map((key) => `${KEY_NAMES[key.root - 1]} ${key.scale}`).join(' · ') }}</p>
          <p v-if="midiResult.scales.length > 0" class="text-text-dim"><span class="font-semibold text-text">{{ t('harmony.scales') }}</span> {{ midiResult.scales.map((scale) => scale.label).join(' · ') }}</p>
        </div>
      </section>
    </div>

    <p class="text-[11px] leading-5 text-text-dim">{{ t('harmony.about') }}</p>
  </div>
</template>
