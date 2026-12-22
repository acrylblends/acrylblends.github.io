<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from '../../stores/editor'
import { useSettingsStore } from '../../stores/settings'
import { useAiPartsStore } from '../../stores/aiParts'
import { useTimelineEngine } from '../../composables/useTimelineEngine'
import { getSharedAudioCtx } from '../../composables/audioPlayback'
import { decodeStem, defaultMasterSettings, defaultChannelSettings } from '../../audio/mixerEngine'
import type { ChannelSettings } from '../../audio/mixerEngine'
import { clipDuration, clipEnd, projectDuration, stretchFactor, warpKey } from '../../audio/timelineTypes'
import type { Clip, EditorTool, Section, TimelineProject } from '../../audio/timelineTypes'
import { encodeWav, encodeWavAsync } from '../../audio/wavEncoder'
import { encodeMp3Async } from '../../audio/mp3Encoder'
import { encodeOffThread } from '../../audio/encodeWorkerClient'
import { exportForDaw } from '../../utils/dawExport'
import { parseMidiBytes } from '../../audio/miniMidiPlayer'
import { saveUserTemplate } from '../../utils/userTemplates'
import { ensureWindows, loadAllWindows, loadSourceBuffers, resetWindowPlans } from '../../audio/rangeDecode'
import { useReferenceStore } from '../../stores/reference'
import { scopeProject, type ExportScope } from '../../utils/exportScope'
import { CHART_MAX_BARS, chartToTimeline, type ChartInput } from '../../utils/chartTimeline'
import { barAtTime, barStartTime, normalizeTempoMap, tempoAtBar, type TempoChange } from '../../utils/tempoMap'
import { normalizeToLufs } from '../../utils/loudness'
import { makeZip } from '../../utils/zip'
import { renderSignature } from '../../utils/renderCache'
import { projectToMusicXml } from '../../utils/projectMusicXml'
import { projectToMidi } from '../../utils/projectMidi'
import { timeStretchBuffer } from '../../audio/timeStretchEngine'
import { quantizeNotes } from '../../audio/quantize'
import type { AutomationPoint } from '../../audio/automation'
import { storedEditorMode, type EditorMode } from '../../utils/editorModes'
import { getCachedWarp, putCachedWarp } from '../../utils/warpCache'
import { TRACK_COLORS } from '../../utils/trackColors'
import { detectBpm } from '../../audio/bpmDetector'
import * as tracksApi from '../../api/tracks'
import * as projectsApi from '../../api/projects'
import ChannelStrip from '../../components/shared/ChannelStrip.vue'
import { loadPresets, savePreset, removePreset, type ChannelPreset } from '../../audio/channelPresets'
import TimelineLane from '../../components/editor/TimelineLane.vue'
import MidiNoteEditor from '../../components/editor/MidiNoteEditor.vue'
import { loadPianoSamples } from '../../audio/sampledPiano'
import ScoreEditor from '../../components/score/ScoreEditor.vue'
import TheoryDrawer from '../../components/editor/TheoryDrawer.vue'
import RollView from '../../components/editor/RollView.vue'
import RecordPanel from '../../components/editor/RecordPanel.vue'
import { scoreToAbc } from '../../audio/score/write'
import { abcToScore } from '../../audio/score/parse'
import { clipNotesFromScore, scoreFromClipNotes } from '../../audio/score/bridge'
import type { Score } from '../../audio/score/types'
import type { MidiNote } from '../../audio/miniMidiPlayer'
import LibraryPicker from '../../components/editor/LibraryPicker.vue'
import EditorHelpModal from '../../components/editor/EditorHelpModal.vue'
import AiPartPanel from '../../components/editor/AiPartPanel.vue'
import SfxPanel from '../../components/editor/SfxPanel.vue'
import * as stemsApi from '../../api/stems'
import AiArrangerGuide from '../../components/editor/AiArrangerGuide.vue'
import EditorHotkeysModal from '../../components/editor/EditorHotkeysModal.vue'
import KeyboardIcon from '../../components/shared/icons/KeyboardIcon.vue'
import DockHandle from '../../components/editor/DockHandle.vue'
import { dockAt, loadDocks, RIGHT_ZONE_START, saveDocks } from '../../utils/dock'
import type { DockPanel, DockSide } from '../../utils/dock'
import PlayIcon from '../../components/shared/icons/PlayIcon.vue'
import PauseIcon from '../../components/shared/icons/PauseIcon.vue'
import ExportIcon from '../../components/shared/icons/ExportIcon.vue'
import FitIcon from '../../components/shared/icons/FitIcon.vue'
import LoopIcon from '../../components/shared/icons/LoopIcon.vue'
import MagnetIcon from '../../components/shared/icons/MagnetIcon.vue'
import CursorIcon from '../../components/shared/icons/CursorIcon.vue'
import KnifeIcon from '../../components/shared/icons/KnifeIcon.vue'
import EraserIcon from '../../components/shared/icons/EraserIcon.vue'
import TrackHeightIcon from '../../components/shared/icons/TrackHeightIcon.vue'
import PlusIcon from '../../components/shared/icons/PlusIcon.vue'
import RedoIcon from '../../components/shared/icons/RedoIcon.vue'
import SaveIcon from '../../components/shared/icons/SaveIcon.vue'
import SparklesIcon from '../../components/shared/icons/SparklesIcon.vue'
import SampleIcon from '../../components/shared/icons/SampleIcon.vue'
import UndoIcon from '../../components/shared/icons/UndoIcon.vue'
import { useFeaturesStore } from '../../stores/features'

const props = defineProps<{ id: string }>()

const store = useEditorStore()
const settingsStore = useSettingsStore()
const referenceStore = useReferenceStore()
const aiParts = useAiPartsStore()
const engine = useTimelineEngine()
const router = useRouter()
const { t } = useI18n()

const buffers = ref<Map<string, AudioBuffer>>(new Map())
const loadingAudio = ref(true)
const pickerOpenForNewLane = ref(false)
const exportFormat = ref<'wav' | 'mp3' | 'midi' | 'musicxml' | 'stems' | 'dawproject' | 'sections'>('wav')
/** Loudness target for a mix export: off, streaming (-14), or club (-9). */
const exportLoudness = ref<'off' | 'streaming' | 'club'>('off')
/** What an export covers: 'all', 'section:<id>' or 'lane:<id>'. */
const exportScope = ref<string>('all')
function scopeOf(key: string): ExportScope {
  if (key.startsWith('section:')) return { kind: 'section', sectionId: key.slice(8) }
  if (key.startsWith('lane:')) return { kind: 'lane', laneId: key.slice(5) }
  if (key === 'loop') return { kind: 'loop' }
  if (key === 'selection') {
    const id = store.selectedClipId
    for (const lane of store.project.lanes) {
      const clip = lane.clips.find((c) => c.id === id)
      if (clip) return { kind: 'selection', startSec: clip.timelineStart, endSec: clipEnd(clip, store.project.bpm || 120) }
    }
    return { kind: 'all' }
  }
  return { kind: 'all' }
}
/** Stem export progress ("3/7"), shown on the export button. */
const exportProgress = ref('')
/** Which success note to show after an export. */
const exportedKind = ref<'mix' | 'daw'>('mix')
const exporting = ref(false)
/** Set by the Cancel button while an export runs: the render stops at its next suspend point. */
const exportCancel = ref(false)
/** The loaded project changed on the server since it was read (an agent's tool or another window edited it). */
const externalChange = ref(false)
let externalTimer: ReturnType<typeof setInterval> | null = null
const exportError = ref<string | null>(null)
const exportedOk = ref(false)
const showHelpModal = ref(false)
const showArrangerGuide = ref(false)
const showHotkeys = ref(false)
/** The AI part panel stays mounted once opened, so its jobs keep landing on lanes while it is hidden. */
const showAiPanel = ref(false)
const aiPanelMounted = ref(false)
/** The samples panel likewise: its results keep arriving while it is hidden. */
const showSfxPanel = ref(false)
const sfxPanelMounted = ref(false)
// Write / Mix is a mode: Write edits the lanes with the console folded away, Mix shows the console under them.
const EDITOR_MODE_KEY = 'acryldaw_editor_mode'
function readEditorMode(): EditorMode {
  try { return storedEditorMode(localStorage.getItem(EDITOR_MODE_KEY)) } catch { return 'write' }
}
const editorMode = ref<EditorMode>(readEditorMode())
const mixerOpen = ref(editorMode.value === 'mix')
const moreOpen = ref(false)
function setEditorMode(mode: EditorMode): void {
  editorMode.value = mode
  mixerOpen.value = mode === 'mix'
  moreOpen.value = false
  try { localStorage.setItem(EDITOR_MODE_KEY, mode) } catch { /* storage blocked: the mode is not remembered */ }
}

// ---- Splitting a lane into stems (Demucs) ----
// A lane whose clips all play one whole library track can be split: Demucs runs for that track (or its stems
// already exist), then the lane becomes four stem lanes with the same clips (editor store splitLaneIntoStems).
type LaneSplit = { trackId: number; status: 'queued' | 'running' | 'failed'; error: string | null }
const splits = reactive<Record<string, LaneSplit>>({})
const TRACK_AUDIO_URL = /^\/api\/tracks\/(\d+)\/audio$/
const STEM_LANES = [
  { name: 'vocals', colorId: 'pink' },
  { name: 'drums', colorId: 'orange' },
  { name: 'bass', colorId: 'blue' },
  { name: 'other', colorId: 'purple' },
] as const
const STEM_POLL_MS = 2000

/** The library track a lane plays as a whole, or null (stems, mixed sources, MIDI, empty lanes cannot be split). */
const features = useFeaturesStore()
function splittableTrackId(lane: { clips: Clip[] }): number | null {
  const first = lane.clips[0]
  if (!first?.sourceUrl || lane.clips.some((c) => c.sourceUrl !== first.sourceUrl || c.type === 'midi')) return null
  const m = TRACK_AUDIO_URL.exec(first.sourceUrl)
  return m ? Number(m[1]) : null
}

async function splitLane(laneId: string): Promise<void> {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  const trackId = lane ? splittableTrackId(lane) : null
  if (!lane || trackId == null || (splits[laneId] && splits[laneId].status !== 'failed')) return
  const sourceUrl = lane.clips[0].sourceUrl as string
  splits[laneId] = { trackId, status: 'queued', error: null }
  // The reactive proxy, not the object written: that is what splits[laneId] gives back for the comparison below.
  const state = splits[laneId]
  const stillWanted = () => splits[laneId] === state
  try {
    // Stems made earlier (also before a backend restart, when only the DB knows them) are used as they are;
    // Demucs runs only when there are none and no run is in flight.
    let s = await stemsApi.getSeparationStatus(trackId)
    if (s.status !== 'done' && s.status !== 'queued' && s.status !== 'running') s = await stemsApi.startSeparation(trackId)
    while (s.status === 'queued' || s.status === 'running') {
      if (!stillWanted()) return
      state.status = s.status
      await new Promise((r) => setTimeout(r, STEM_POLL_MS))
      s = await stemsApi.getSeparationStatus(trackId)
    }
    if (!stillWanted()) return
    // POST answers without the stem URLs; the status call carries them.
    if (s.status === 'done' && !s.stems) s = await stemsApi.getSeparationStatus(trackId)
    const urls = s.stems
    if (s.status !== 'done' || !urls) throw new Error(s.error || t('timeline.splitFailed'))
    const stems = STEM_LANES.filter((x) => urls[x.name]).map((x) => ({ label: t(`library.stems.${x.name}`), url: urls[x.name], colorId: x.colorId }))
    // Decoded first, so the new lanes appear with their waveforms at once.
    await Promise.all(stems.map(async (x) => {
      if (!buffers.value.has(x.url)) buffers.value.set(x.url, await decodeStem(x.url))
    }))
    if (!stillWanted()) return
    store.splitLaneIntoStems(laneId, sourceUrl, stems)
    delete splits[laneId]
  } catch (e) {
    if (!stillWanted()) return
    state.status = 'failed'
    state.error = e instanceof Error ? e.message : String(e)
  }
}

/** Cancels a running split (Demucs too), or dismisses a failed one. */
async function cancelSplit(laneId: string): Promise<void> {
  const state = splits[laneId]
  if (!state) return
  delete splits[laneId]
  if (state.status !== 'failed') {
    try {
      await stemsApi.cancelSeparation(state.trackId)
    } catch {
      // already finished: the result is simply not used
    }
  }
}

// ---- Docking: the AI arranger and the mixer sit above, beside or under the timeline ----
// Each panel is teleported into its dock target (#editor-dock-top / -right / -bottom), so moving it keeps its state.
const docks = reactive(loadDocks())
watch(docks, (d) => saveDocks(d), { deep: true })
/** A column beside the timeline needs width: below lg a panel docked right goes under the timeline. */
const wideScreen = ref(true)
let wideQuery: MediaQueryList | null = null
function onWideChange(): void {
  wideScreen.value = !!wideQuery?.matches
}
function placeOf(panel: DockPanel): DockSide {
  return docks[panel] === 'right' && !wideScreen.value ? 'bottom' : docks[panel]
}
const rightDockUsed = computed(() =>
  (aiPanelMounted.value && showAiPanel.value && placeOf('ai') === 'right')
  || (sfxPanelMounted.value && showSfxPanel.value && placeOf('sfx') === 'right')
  || (mixerOpen.value && placeOf('mixer') === 'right'),
)

const workAreaEl = ref<HTMLElement | null>(null)
const draggingPanel = ref<DockPanel | null>(null)
const dropSide = ref<DockSide | null>(null)
/** The zones drawn while a panel is dragged; they match dockAt. */
const DROP_ZONES: { side: DockSide; style: Record<string, string> }[] = [
  { side: 'top', style: { left: '0', top: '0', width: `calc(${RIGHT_ZONE_START * 100}% - 6px)`, height: 'calc(50% - 4px)' } },
  { side: 'bottom', style: { left: '0', bottom: '0', width: `calc(${RIGHT_ZONE_START * 100}% - 6px)`, height: 'calc(50% - 4px)' } },
  { side: 'right', style: { right: '0', top: '0', width: `${(1 - RIGHT_ZONE_START) * 100}%`, height: '100%' } },
]
function sideUnder(e: PointerEvent): DockSide | null {
  return workAreaEl.value ? dockAt(workAreaEl.value.getBoundingClientRect(), e.clientX, e.clientY) : null
}
function onDockDragStart(panel: DockPanel, e: PointerEvent): void {
  draggingPanel.value = panel
  dropSide.value = sideUnder(e)
  document.body.style.cursor = 'grabbing'
  window.addEventListener('pointermove', onDockDragMove)
  window.addEventListener('pointerup', onDockDrop)
  window.addEventListener('keydown', onDockDragKey)
}
function onDockDragMove(e: PointerEvent): void {
  dropSide.value = sideUnder(e)
}
function onDockDrop(): void {
  if (draggingPanel.value && dropSide.value) docks[draggingPanel.value] = dropSide.value
  endDockDrag()
}
function onDockDragKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') endDockDrag()
}
function endDockDrag(): void {
  draggingPanel.value = null
  dropSide.value = null
  document.body.style.cursor = ''
  window.removeEventListener('pointermove', onDockDragMove)
  window.removeEventListener('pointerup', onDockDrop)
  window.removeEventListener('keydown', onDockDragKey)
}
onMounted(() => {
  wideQuery = window.matchMedia('(min-width: 1024px)')
  onWideChange()
  wideQuery.addEventListener('change', onWideChange)
})
onBeforeUnmount(() => {
  wideQuery?.removeEventListener('change', onWideChange)
  endDockDrag()
})

const laneLevels = ref<{ peak: number; clipping: boolean; peakL: number; peakR: number }[]>([])
/** The level of a lane the meters have not measured yet: on load, and for lanes added since playback stopped. */
const SILENT_LEVEL = Object.freeze({ peak: 0, clipping: false, peakL: 0, peakR: 0 })
const masterLevel = ref<{ peak: number; clipping: boolean; peakL: number; peakR: number }>({ peak: 0, clipping: false, peakL: 0, peakR: 0 })
// Same sqrt curve the meter bars draw, as a whole percent for aria-valuenow.
const meterPercent = (peak: number) => Math.round(Math.min(100, Math.pow(peak, 0.5) * 100))

const timelineScrollEl = ref<HTMLElement | null>(null)

let rafId: number | null = null
let playStartCtxTime = 0
let playStartOffset = 0
/** While looping: context time the current pass ends (the next one is already queued there). */
let passEndCtxTime: number | null = null

/** The enabled loop region, if playback at `sec` runs inside it (i.e. before its end). */
function activeLoop(sec: number): { start: number; end: number } | null {
  const r = store.project.loopRegion
  return r?.enabled && r.end > r.start && sec < r.end ? r : null
}

let lastWindowPrefetch = -Infinity
let windowPrefetchBusy = false
/** Fetches the next windows of every windowed source around the playhead; a newly loaded needed window reschedules. */
async function prefetchWindows(): Promise<void> {
  if (windowPrefetchBusy) return
  windowPrefetchBusy = true
  try {
    const added = await ensureWindows(store.playheadSec)
    if (added.length === 0) return
    const next = new Map(buffers.value)
    for (const item of added) next.set(item.key, item.buffer)
    buffers.value = next
    if (store.playing && added.some((item) => item.start <= store.playheadSec + 5)) seek(store.playheadSec)
  } catch {
    // the next tick tries again
  } finally {
    windowPrefetchBusy = false
  }
}

function stopTicking(): void {
  if (rafId != null) cancelAnimationFrame(rafId)
  rafId = null
  laneLevels.value = store.project.lanes.map(() => ({ peak: 0, clipping: false, peakL: 0, peakR: 0 }))
  masterLevel.value = { peak: 0, clipping: false, peakL: 0, peakR: 0 }
}
function tick(): void {
  const ctx = getSharedAudioCtx()
  const prevSec = store.playheadSec
  const loop = store.project.loopRegion
  // Loop wrap: the next pass was scheduled to start exactly when this one ends,
  // so the clock just moves its reference to the loop start.
  if (passEndCtxTime != null && loop && ctx.currentTime >= passEndCtxTime) {
    const len = loop.end - loop.start
    if (ctx.currentTime >= passEndCtxTime + len) {
      // Stalled (hidden tab) past the queued pass too: start over from the loop start.
      seek(loop.start)
      rafId = requestAnimationFrame(tick)
      return
    }
    playStartOffset = loop.start
    playStartCtxTime = passEndCtxTime
    passEndCtxTime += len
    engine.queuePass(store.project, buffers.value, loop.start, loop.end, passEndCtxTime)
  }
  // Held at the start position until the scheduled audio actually begins.
  const currentTime = Math.max(playStartOffset, ctx.currentTime - playStartCtxTime + playStartOffset)

  // The transport ends at the project end even when no source is scheduled to
  // fire onended (empty project, playing past the last clip, every clip muted).
  // A loop that runs past the project end plays on to the loop end.
  if (currentTime >= store.totalDuration && !activeLoop(currentTime)) {
    engine.stop()
    onEnded()
    return
  }

  store.playheadSec = currentTime
  // Windowed playback: fetch the windows around the playhead before they are needed (one pass at a time).
  if (ctx.currentTime - lastWindowPrefetch > 0.5) {
    lastWindowPrefetch = ctx.currentTime
    void prefetchWindows()
  }
  followPlayhead(prevSec)
  laneLevels.value = store.project.lanes.map((_, i) => engine.getLaneLevel(i))
  masterLevel.value = engine.getMasterLevel()
  rafId = requestAnimationFrame(tick)
}
function startTicking(): void {
  stopTicking()
  rafId = requestAnimationFrame(tick)
}

function onEnded(): void {
  store.playing = false
  store.playheadSec = store.totalDuration
  stopTicking()
}

/** (Re)starts the engine at `from` and pins the transport clock to the time the audio starts. */
async function startEngine(from: number): Promise<void> {
  playStartOffset = from
  playStartCtxTime = Infinity // tick holds the playhead at `from` until the engine answers
  passEndCtxTime = null
  const loop = activeLoop(from)
  // No end callback: the last *scheduled* clip can end before the project does
  // (a later clip muted or not soloed), so tick() alone decides the end.
  const startAt = await engine.play(store.project, buffers.value, from, () => {}, loop?.end)
  if (startAt == null) return
  playStartCtxTime = startAt
  if (loop) {
    passEndCtxTime = startAt + (loop.end - from)
    engine.queuePass(store.project, buffers.value, loop.start, loop.end, passEndCtxTime)
  }
}

async function play(): Promise<void> {
  if (store.playing) return
  const from = store.playheadSec >= store.totalDuration && !activeLoop(store.playheadSec) ? 0 : store.playheadSec
  store.playing = true
  await startEngine(from)
  if (store.playing) startTicking()
}

function pause(): void {
  engine.stop()
  store.playing = false
  stopTicking()
}

function seek(value: number): void {
  store.playheadSec = value
  if (store.playing) void startEngine(value)
}

/** "Listen" on an AI part variant: play from the start of the range it was generated for. */
function playFrom(sec: number): void {
  seek(sec)
  if (!store.playing) void play()
}

function toggleAiPanel(): void {
  aiPanelMounted.value = true
  showAiPanel.value = !showAiPanel.value
}
function toggleSfxPanel(): void {
  sfxPanelMounted.value = true
  showSfxPanel.value = !showSfxPanel.value
}

let loopDragMode: 'start' | 'end' | 'move' | null = null
let loopDragStartX = 0
let loopDragStartVal = 0
let loopDragStartKey = ''

function loopKey(): string {
  const r = store.project.loopRegion
  return r ? `${r.enabled}:${r.start}:${r.end}` : ''
}

// Loop passes are scheduled ahead, so a loop change during playback reschedules.
// A drag reschedules once on release: rescheduling on every pointermove would
// keep restarting the audio before it can start.
watch(loopKey, () => {
  if (store.playing && !loopDragMode) seek(store.playheadSec)
})

function onLoopPointerDown(mode: 'start' | 'end' | 'move', evt: PointerEvent) {
  evt.stopPropagation()
  if (!store.project.loopRegion) return
  loopDragMode = mode
  loopDragStartKey = loopKey()
  loopDragStartX = evt.clientX
  if (mode === 'start') loopDragStartVal = store.project.loopRegion.start
  if (mode === 'end') loopDragStartVal = store.project.loopRegion.end
  if (mode === 'move') loopDragStartVal = store.project.loopRegion.start
  
  window.addEventListener('pointermove', onLoopPointerMove)
  window.addEventListener('pointerup', onLoopPointerUp)
}

function onLoopPointerMove(evt: PointerEvent) {
  if (!loopDragMode || !store.project.loopRegion) return
  const deltaX = evt.clientX - loopDragStartX
  const deltaSec = deltaX / store.project.pxPerSecond
  
  let newVal = Math.max(0, loopDragStartVal + deltaSec)
  
  if (loopDragMode === 'start') {
    store.setLoopRegion(Math.min(newVal, store.project.loopRegion.end - 0.1), store.project.loopRegion.end)
  } else if (loopDragMode === 'end') {
    store.setLoopRegion(store.project.loopRegion.start, Math.max(store.project.loopRegion.start + 0.1, newVal))
  } else if (loopDragMode === 'move') {
    const duration = store.project.loopRegion.end - store.project.loopRegion.start
    store.setLoopRegion(newVal, newVal + duration)
  }
}

/** Keyboard counterpart of dragging a loop edge: arrows move it by the grid step (snapped when snapping is on), Alt = 0.01 s, Shift = 4x. */
function onLoopKeydown(edge: 'start' | 'end', e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  if (e.ctrlKey || e.metaKey) return
  const r = store.project.loopRegion
  if (!r) return
  e.preventDefault()
  e.stopPropagation()
  const dir = e.key === 'ArrowLeft' ? -1 : 1
  const grid = gridStepSec.value
  const snapped = store.project.snapEnabled && !e.altKey
  const step = (e.altKey ? 0.01 : grid) * (e.shiftKey ? 4 : 1)
  let value = (edge === 'start' ? r.start : r.end) + dir * step
  if (snapped) value = Math.round(value / grid) * grid
  if (edge === 'start') store.setLoopRegion(Math.min(Math.max(0, value), r.end - 0.1), r.end)
  else store.setLoopRegion(r.start, Math.max(r.start + 0.1, value))
  store.snapshot()
}

function onLoopPointerUp() {
  loopDragMode = null
  window.removeEventListener('pointermove', onLoopPointerMove)
  window.removeEventListener('pointerup', onLoopPointerUp)
  if (store.playing && loopKey() !== loopDragStartKey) seek(store.playheadSec)
  store.snapshot()
}

const timelineWidthPx = computed(() => Math.max(400, (store.totalDuration + 10) * store.project.pxPerSecond))

/** What the ruler and the grid count: seconds or bars and beats of the project tempo (4/4). Remembered in this browser. */
type RulerMode = 'time' | 'bars'
const RULER_KEY = 'acryldaw_editor_ruler'
function readRulerMode(): RulerMode {
  try {
    return localStorage.getItem(RULER_KEY) === 'time' ? 'time' : 'bars'
  } catch {
    return 'bars'
  }
}
const rulerMode = ref<RulerMode>(readRulerMode())

// ---- sections: named spans of the song (Intro, Verse, Chorus) ----
// ---- channel presets: a chain saved once, applied anywhere ----
// ---- per-section mix: when on and a section is selected, the volume slider edits that section's override ----
const sectionMix = ref(false)
function onLaneVolumeChange(v: Parameters<typeof store.updateLaneSettings>[1]) {
  const lane = selectedLane.value
  if (!lane) return
  if (sectionMix.value && selectedSectionId.value) {
    const section = sections.value.find((x) => x.id === selectedSectionId.value)
    if (section) {
      section.overrides = { ...(section.overrides ?? {}), [lane.id]: { ...(section.overrides?.[lane.id] ?? {}), volume: v.volume, muted: v.muted } }
      store.snapshot()
      return
    }
  }
  store.updateLaneSettings(lane.id, v, false)
}

const presets = ref<ChannelPreset[]>(loadPresets())
const presetId = ref('')

function applyPreset(id: string): void {
  const preset = presets.value.find((p) => p.id === id)
  if (!preset || !selectedLane.value) return
  store.updateLaneSettings(selectedLane.value.id, structuredClone(preset.settings), false)
  store.commitSnapshot()
}

function saveCurrentAsPreset(): void {
  if (!selectedLane.value) return
  const name = window.prompt(t('editor.presetName'), `${selectedLane.value.name} chain`)
  if (!name) return
  presets.value = savePreset(name, selectedLane.value.settings)
  presetId.value = presets.value.find((p) => p.name === name.trim())?.id ?? ''
}

function deletePreset(id: string): void {
  presets.value = removePreset(id)
  if (presetId.value === id) presetId.value = ''
}

// ---- the library drawer: the rack, without leaving the project ----
const libraryOpen = ref(false)
const libraryTracks = ref<Awaited<ReturnType<typeof tracksApi.listTracks>>>([])
const libraryLoading = ref(false)

async function toggleLibrary(): Promise<void> {
  libraryOpen.value = !libraryOpen.value
  if (!libraryOpen.value || libraryTracks.value.length > 0) return
  libraryLoading.value = true
  try {
    const all = await tracksApi.listTracks()
    libraryTracks.value = [...all].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 60)
  } finally {
    libraryLoading.value = false
  }
}

/** Drops a library track onto the selected lane (or the first) at the playhead, snapped to the bar. */
async function onDropTrack(laneId: string, payload: { track: { id: number; title: string; audio_url: string; duration_ms: number | null }; timelineStart: number }): Promise<void> {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  if (!lane) return
  const at = store.project.snapEnabled ? Math.max(0, snapBar(payload.timelineStart, 'round')) : Math.max(0, payload.timelineStart)
  store.addClip(lane.id, {
    id: crypto.randomUUID(),
    type: 'audio',
    sourceUrl: payload.track.audio_url,
    sourceLabel: payload.track.title,
    timelineStart: at,
    trimStart: 0,
    trimEnd: payload.track.duration_ms ? payload.track.duration_ms / 1000 : 4,
  })
  store.selectedLaneId = lane.id
}

async function addLibraryTrack(track: { id: number; title: string; audio_url: string; duration_ms: number | null }): Promise<void> {
  const lane = selectedLane.value ?? store.project.lanes[0]
  if (!lane) return
  const at = Math.max(0, snapBar(store.playheadSec, 'floor'))
  {
    store.addClip(lane.id, {
      id: crypto.randomUUID(),
      type: 'audio',
      sourceUrl: track.audio_url,
      sourceLabel: track.title,
      timelineStart: at,
      trimStart: 0,
      trimEnd: track.duration_ms ? track.duration_ms / 1000 : 4,
    })
    store.selectedLaneId = lane.id
  }
}

// ---- the theory drawer: what the notes say (key and chord per bar) ----
interface TheoryBar { bar: number; startSec: number; endSec: number; numbers: number[]; symbol: string | null; roman: string | null }
interface TheoryKey { root: number; name: string; mode: string; score: number }
const theoryOpen = ref(false)
const rollOpen = ref(false)
const recordOpen = ref(false)

// ---- diagnostics: what the project holds and what the audio thread is doing ----
const diagOpen = ref(false)
/** Volume automation strips under the lanes. */
const automationOpen = ref(false)
/** The piano roll of the selected MIDI clip. */
const pianoRollOpen = ref(false)
const selectedMidiClip = computed(() => {
  const id = store.selectedClipId
  if (!id) return null
  for (const lane of store.project.lanes) {
    const clip = lane.clips.find((c) => c.id === id)
    if (clip) return clip.type === 'midi' ? clip : null
  }
  return null
})
// ---- "Use as reference": the selected clip's audio goes to a Create form (ACE-Step, Stable Audio or ACE Music) ----
const referenceMenuOpen = ref(false)
const REFERENCE_ENGINES = ['ace_step', 'stable_audio', 'ace_music'] as const
function sendReference(engine: string): void {
  const clip = selectedMidiClip.value ?? (() => {
    const id = store.selectedClipId
    for (const lane of store.project.lanes) {
      const found = lane.clips.find((c) => c.id === id)
      if (found) return found
    }
    return null
  })()
  if (!clip || !clip.sourceUrl) return
  referenceStore.set({ sourceUrl: clip.sourceUrl, sourceLabel: clip.sourceLabel || 'Reference' })
  referenceMenuOpen.value = false
  void router.push({ name: 'create', query: { engine } })
}
const referenceClip = computed(() => {
  const id = store.selectedClipId
  if (!id) return null
  for (const lane of store.project.lanes) {
    const clip = lane.clips.find((c) => c.id === id)
    if (clip) return clip.sourceUrl ? clip : null
  }
  return null
})
/** The loop region as a reference: rendered (with the section/automation folding), uploaded, and handed over. */
const referenceLoop = computed(() => {
  const loop = store.project.loopRegion
  return loop && Number(loop.end) > Number(loop.start) ? loop : null
})
const referenceBusy = ref(false)
async function sendLoopReference(engineId: string): Promise<void> {
  const loop = referenceLoop.value
  if (!loop || referenceBusy.value) return
  referenceBusy.value = true
  referenceMenuOpen.value = false
  try {
    const scoped = scopeProject(store.project as unknown as Record<string, unknown>, { kind: 'selection', startSec: loop.start, endSec: loop.end })
    const project = scoped.project as unknown as TimelineProject
    const rendered = await engine.render(project, buffers.value, projectDuration(project))
    const blob = await encodeWav(rendered)
    const name = `${store.projectName || 'Project'} loop`
    const uploaded = await tracksApi.uploadTrack(new File([blob], `${name}.wav`, { type: 'audio/wav' }))
    referenceStore.set({ sourceUrl: uploaded.audio_url, sourceLabel: name })
    await router.push({ name: 'create', query: { engine: engineId } })
  } catch (e) {
    store.error = e instanceof Error ? e.message : String(e)
  } finally {
    referenceBusy.value = false
  }
}

function togglePianoRoll(): void {
  if (!selectedMidiClip.value) return
  pianoRollOpen.value = !pianoRollOpen.value
}
/** The selected MIDI clip in the full staff editor: the clip's notes as a score (ABC v-model), applied back on Save. */
const scoreOpen = ref(false)
const scoreAbc = ref('')
const scoreError = ref('')
function openScore(): void {
  const clip = selectedMidiClip.value
  if (!clip) return
  const score = scoreFromClipNotes(clip.notes ?? [], store.project.bpm || 120, clip.sourceLabel ?? '') as unknown as Score
  scoreAbc.value = scoreToAbc(score)
  scoreError.value = ''
  scoreOpen.value = true
}
function applyScore(): void {
  const clip = selectedMidiClip.value
  if (!clip) return
  try {
    const parsed = abcToScore(scoreAbc.value)
    const notes = clipNotesFromScore(parsed.score).map((n) => ({ note: n.note, startSec: n.startSec, durationSec: n.durationSec, velocity: n.velocity ?? 80, channel: n.channel ?? 1 }))
    store.updateClip(clip.id, { notes }, true)
    scoreOpen.value = false
  } catch (e) {
    scoreError.value = e instanceof Error ? e.message : String(e)
  }
}

function transposeSelectedMidi(semitones: number): void {
  const clip = selectedMidiClip.value
  if (!clip) return
  store.transposeMidi(semitones, clip.id)
}

function applyMidiInstrument(value: string): void {
  const clip = selectedMidiClip.value
  if (!clip) return
  store.updateClip(clip.id, { instrument: value as Clip['instrument'] }, true)
  if (value === 'piano') void loadPianoSamples()
}

function applyMidiNotes(notes: MidiNote[]): void {
  const clip = selectedMidiClip.value
  if (!clip) return
  store.updateClip(clip.id, { notes }, true)
}
/** A short message after saving the project as a home-page template. */
const templateSaved = ref('')
let templateSavedTimer: ReturnType<typeof setTimeout> | null = null
function saveAsTemplate(): void {
  const name = window.prompt(t('editor.templateName'), store.projectName || 'My template')
  if (name === null) return
  const trimmed = name.trim()
  if (trimmed === '') return
  saveUserTemplate(trimmed, store.project as unknown as Record<string, unknown>)
  templateSaved.value = t('editor.templateSaved', { name: trimmed })
  if (templateSavedTimer !== null) clearTimeout(templateSavedTimer)
  templateSavedTimer = setTimeout(() => { templateSaved.value = '' }, 5000)
}
watch(() => store.projectId, () => { lastRenderCache = null })
function onSetAutomation(laneId: string, points: AutomationPoint[]): void {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  if (!lane) return
  lane.automation = points.length > 0 ? points : undefined
  store.snapshot()
}
const lastRender = ref<{ ms: number; format: string; at: number; reused?: boolean } | null>(null)
/** The last offline render, kept for the next export when nothing changed. */
let lastRenderCache: { signature: string; buffer: AudioBuffer } | null = null
const diag = computed(() => {
  const ctx = getSharedAudioCtx()
  const lanes = store.project.lanes
  let clips = 0
  let midiNotes = 0
  for (const lane of lanes) {
    for (const clip of lane.clips) {
      clips += 1
      if (clip.type === 'midi') midiNotes += clip.notes?.length ?? 0
    }
  }
  // Memory the page is holding: every decoded clip buffer, and the JS heap where the browser tells us (Chrome).
  let decodedBytes = 0
  let decodedSeconds = 0
  for (const buffer of buffers.value.values()) {
    decodedBytes += buffer.length * buffer.numberOfChannels * 4
    decodedSeconds += buffer.duration
  }
  const heap = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory
  return {
    sampleRate: ctx.sampleRate,
    baseLatencyMs: Math.round((ctx.baseLatency || 0) * 1000),
    state: ctx.state,
    lanes: lanes.length,
    clips,
    midiNotes,
    seconds: Math.round(store.totalDuration * 10) / 10,
    bpm: store.project.bpm,
    sections: store.project.sections?.length ?? 0,
    lastRender: lastRender.value,
    decodedMb: Math.round(decodedBytes / 104857.6) / 10,
    decodedSeconds: Math.round(decodedSeconds),
    decodedBuffers: buffers.value.size,
    heapMb: heap ? Math.round(heap.usedJSHeapSize / 1048576) : null,
    heapLimitMb: heap ? Math.round(heap.jsHeapSizeLimit / 1048576) : null,
  }
})
const theory = ref<{ key: TheoryKey | null; bars: TheoryBar[]; notes: number; bpm: number } | null>(null)
const theoryLoading = ref(false)
const theoryError = ref('')

async function refreshTheory(): Promise<void> {
  theoryLoading.value = true
  theoryError.value = ''
  try {
    const response = await fetch('/api/harmony/project', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project: store.project }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    theory.value = await response.json()
  } catch (e) {
    theoryError.value = e instanceof Error ? e.message : String(e)
  } finally {
    theoryLoading.value = false
  }
}
// ---- takes: the microphone recorder and comping over overlapping clips on one lane ----
function openRecord(): void {
  if (store.project.lanes.length === 0) store.addLane()
  recordOpen.value = !recordOpen.value
}
function takeName(laneId: string): string {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  return `Take ${(lane?.clips.length ?? 0) + 1}`
}
async function onTakeRecorded(take: { url: string; name: string; startSec: number; durationSec: number; laneId: string }): Promise<void> {
  try {
    const buffer = await decodeStem(take.url)
    buffers.value.set(take.url, buffer)
  } catch (e) {
    store.error = e instanceof Error ? e.message : String(e)
    return
  }
  const lane = store.project.lanes.find((l) => l.id === take.laneId)
  if (!lane) return
  const id = crypto.randomUUID()
  store.addClip(lane.id, {
    id, type: 'audio', sourceLabel: take.name, sourceUrl: take.url,
    timelineStart: Math.max(0, take.startSec), trimStart: 0, trimEnd: take.durationSec,
    fadeInDuration: 0.01, fadeOutDuration: 0.03,
  })
  store.selectedClipId = id
  store.selectedLaneId = lane.id
}
const compTarget = computed(() => {
  const id = store.selectedClipId
  if (!id) return null
  for (const lane of store.project.lanes) {
    const clip = lane.clips.find((c) => c.id === id)
    if (clip) return { lane, clip }
  }
  return null
})
const compRegion = computed(() => {
  const loop = store.project.loopRegion
  return loop && Number(loop.end) > Number(loop.start) ? { start: Number(loop.start), end: Number(loop.end) } : null
})
const compReady = computed(() => !!compTarget.value && !!compRegion.value && compTarget.value.lane.clips.length > 1)
function compSelected(): void {
  const target = compTarget.value
  const region = compRegion.value
  if (!target || !region) return
  store.compLane(target.lane.id, target.clip.id, region.start, region.end)
}

// ---- the tempo map: changes at bar boundaries; the grid, sections and MIDI export follow them ----
const tempoOpen = ref(false)
const tempoDraft = ref<TempoChange[]>([])
/** Keep clips, notes, sections and the loop on their bars when the map changes (the default). */
const tempoRetime = ref(true)
function openTempo(): void {
  tempoDraft.value = tempoMap.value.map((change) => ({ ...change }))
  tempoOpen.value = true
}
function addTempoChange(): void {
  const bar = Math.max(1, barAt(store.playheadSec) + 1)
  if (tempoDraft.value.some((change) => change.bar === bar)) return
  tempoDraft.value = [...tempoDraft.value, { bar, bpm: Math.round(tempoAtBar(tempoBpm(), tempoMap.value, bar)) }].sort((a, b) => a.bar - b.bar)
}
function removeTempoChange(index: number): void {
  tempoDraft.value = tempoDraft.value.filter((_, i) => i !== index)
}
function applyTempoMap(): void {
  store.setTempoMap(tempoDraft.value.map((change) => ({
    bar: Math.max(1, Math.round(Number(change.bar) || 1)),
    bpm: Math.min(999, Math.max(20, Number(change.bpm) || 120)),
    ramp: change.ramp === true,
  })), tempoRetime.value)
  tempoOpen.value = false
}

function toggleTheory(): void {
  theoryOpen.value = !theoryOpen.value
  if (theoryOpen.value) void refreshTheory()
}

const sections = computed(() => store.project.sections ?? [])
const totalClips = computed(() => store.project.lanes.reduce((n, l) => n + l.clips.length, 0))
/** The docs portal, wherever the app is mounted (root in standalone, /app/ in the frame). */
const docsUrl = computed(() => new URL('docs/', document.baseURI).toString())
function addEmptyLane(): void {
  const lane = store.addLane()
  store.selectedLaneId = lane.id
}
const selectedSectionId = ref<string | null>(null)
const renamingSectionId = ref<string | null>(null)
const sectionDraft = ref('')

/** Clicking a section loops it and puts the playhead at its start: the part is now the thing everything acts on. */
function onSectionClick(section: Section): void {
  selectedSectionId.value = section.id
  store.project.loopRegion = { start: section.startSec, end: section.endSec, enabled: true }
  store.playheadSec = section.startSec
  store.snapshot()
}

function startRename(section: Section): void {
  renamingSectionId.value = section.id
  sectionDraft.value = section.name
}

function commitRename(): void {
  const id = renamingSectionId.value
  renamingSectionId.value = null
  if (id) store.renameSection(id, sectionDraft.value.trim() || 'Section')
}

// ---- a pasted lead-sheet chart: the harmony engine reads it, the timeline gets its sections and a chord pad ----
const chartOpen = ref(false)
const chartText = ref('')
const chartError = ref('')
const chartBusy = ref(false)
const chartStyle = ref<'block' | 'pop' | 'ballad' | 'drive'>('block')
const CHART_STYLES = ['block', 'pop', 'ballad', 'drive'] as const
function openChart(): void {
  if (chartText.value.trim() === '') chartText.value = '[A] | Fmaj7 Dm7 | Gm7 C7 | % |\n[B] | Bbmaj7 | Abm7 Db7 |'
  chartError.value = ''
  chartOpen.value = true
}
async function applyChart(): Promise<void> {
  if (chartBusy.value) return
  const text = chartText.value.trim()
  if (text === '') { chartError.value = t('editor.chartEmpty'); return }
  chartBusy.value = true
  chartError.value = ''
  try {
    const response = await fetch('/api/harmony/chart', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chart: text }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const parsed = (await response.json()) as ChartInput
    const plan = chartToTimeline(parsed, store.project.bpm || 120, 4, chartStyle.value)
    if (plan.bars === 0) { chartError.value = t('editor.chartEmpty'); return }
    if (plan.bars > CHART_MAX_BARS) { chartError.value = t('editor.chartTooLong', { max: CHART_MAX_BARS }); return }
    store.applyChart(plan.sections, plan.notes, plan.endSec, { bass: plan.bass, drums: plan.drums })
    chartOpen.value = false
    store.playheadSec = 0
  } catch (e) {
    chartError.value = e instanceof Error ? e.message : String(e)
  } finally {
    chartBusy.value = false
  }
}

/** A new section starts at the bar under the playhead, four bars long, and never overlaps what is after it. */
function addSection(): void {
  const start = Math.max(0, snapBar(store.playheadSec, 'floor'))
  const end = barStart(barAt(start) + 4)
  store.addSection(`Section ${sections.value.length + 1}`, start, end)
  store.project.loopRegion = { start, end, enabled: true }
  store.playheadSec = start
}

/** Silences (or brings back) every lane for this section only. */
function toggleSectionMute(section: Section): void {
  const laneIds = store.project.lanes.map((l) => l.id)
  const anyUnmuted = laneIds.some((id) => !section.overrides?.[id]?.muted)
  const overrides = { ...(section.overrides ?? {}) }
  for (const id of laneIds) overrides[id] = { ...(overrides[id] ?? {}), muted: anyUnmuted }
  section.overrides = overrides
  store.snapshot()
}

function duplicateSection(section: Section): void {
  store.duplicateSection(section.id)
  selectedSectionId.value = null
}

function removeSection(section: Section): void {
  if (selectedSectionId.value === section.id) selectedSectionId.value = null
  store.removeSection(section.id)
}
function toggleRulerMode(): void {
  rulerMode.value = rulerMode.value === 'bars' ? 'time' : 'bars'
  try {
    localStorage.setItem(RULER_KEY, rulerMode.value)
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
}

/** The pointer tool on clips: V moves and trims, C cuts at the click, E erases the dragged range. */
const tool = ref<EditorTool>('select')
const TOOLS = [
  { id: 'select', icon: CursorIcon, key: 'V' },
  { id: 'knife', icon: KnifeIcon, key: 'C' },
  { id: 'eraser', icon: EraserIcon, key: 'E' },
] as const

function onCutClip(p: { clipId: string; time: number }): void {
  if (store.splitClip(p.clipId, p.time)) store.commitSnapshot()
}

/** Track height (vertical zoom), the same for every track. Remembered in this browser. */
const LANE_HEIGHT_KEY = 'acryldaw_editor_lane_height'
const LANE_HEIGHT_MIN = 64
const LANE_HEIGHT_MAX = 280
function clampLaneHeight(px: number): number {
  return Math.max(LANE_HEIGHT_MIN, Math.min(LANE_HEIGHT_MAX, Math.round(px)))
}
function readLaneHeight(): number {
  try {
    const stored = Number(localStorage.getItem(LANE_HEIGHT_KEY))
    return stored ? clampLaneHeight(stored) : 80
  } catch {
    return 80
  }
}
const laneHeight = ref(readLaneHeight())
function setLaneHeight(px: number): void {
  laneHeight.value = clampLaneHeight(px)
  try {
    localStorage.setItem(LANE_HEIGHT_KEY, String(laneHeight.value))
  } catch {
    // Private mode: the height lasts until the page is closed.
  }
}

const tempoBpm = (): number => store.project.bpm || 120
const tempoMap = computed(() => normalizeTempoMap(tempoBpm(), store.project.tempoMap))
/** The bar a second falls in under the tempo map. */
function barAt(timeSec: number): number { return barAtTime(tempoBpm(), tempoMap.value, timeSec) }
/** The second a bar starts at under the tempo map. */
function barStart(bar: number): number { return barStartTime(tempoBpm(), tempoMap.value, bar) }
/** Snaps a time to the bar line under it (floor) or to the nearer bar line (round). */
function snapBar(timeSec: number, mode: 'floor' | 'round' = 'floor'): number {
  const bar = barAt(Math.max(0, timeSec))
  const start = barStart(bar)
  if (mode === 'floor') return start
  const next = barStart(bar + 1)
  return timeSec - start <= next - timeSec ? start : next
}

/** Every bar the ruler shows: its index, its start and its tempo. Labels stay 56 px apart (using the fastest bar). */
const barLayout = computed(() => {
  const pps = store.project.pxPerSecond
  const maxT = timelineWidthPx.value / pps
  const bpm = tempoBpm()
  const map = tempoMap.value
  const fastest = Math.max(bpm, ...map.map((c) => c.bpm))
  const shortestBar = (60 / fastest) * 4
  let labelEvery = 1
  while (labelEvery * shortestBar * pps < 56 && labelEvery < 1024) labelEvery *= 2
  const bars: { bar: number; t: number; bpm: number }[] = []
  let t = 0
  let bar = 0
  while (t <= maxT + 1e-6 && bar < 8192) {
    bars.push({ bar, t, bpm: tempoAtBar(bpm, map, bar) })
    bar += 1
    t = barStartTime(bpm, map, bar)
  }
  return { bars, labelEvery, shortestBar }
})

/** How many grid lines a bar gets: the finest subdivision whose lines stay 20 px apart. */
const barSubdivision = computed(() => {
  const px = barLayout.value.shortestBar * store.project.pxPerSecond
  return px >= 320 ? 16 : px >= 160 ? 8 : px >= 80 ? 4 : 1
})

const selectedLane = computed(() => {
  if (store.selectedLaneId) {
    return store.project.lanes.find(l => l.id === store.selectedLaneId)
  }
  if (store.selectedClipId) {
    return store.project.lanes.find(l => l.clips.some(c => c.id === store.selectedClipId))
  }
  return null
})

const selectedLaneLevel = computed(() => {
  if (!selectedLane.value) return { peak: 0, clipping: false }
  const idx = store.project.lanes.findIndex(l => l.id === selectedLane.value!.id)
  return laneLevels.value[idx] || { peak: 0, clipping: false }
})

/** Distance between labelled ruler marks in time mode; also the major grid step there. */
const rulerStepSec = computed(() => {
  const pps = store.project.pxPerSecond
  if (rulerMode.value === 'bars') return barLayout.value.shortestBar * barLayout.value.labelEvery
  return pps < 20 ? 10 : pps < 60 ? 5 : 1
})

const rulerMarks = computed<{ t: number; label: string; tempo?: number }[]>(() => {
  const pps = store.project.pxPerSecond
  const maxT = timelineWidthPx.value / pps
  const marks: { t: number; label: string; tempo?: number }[] = []
  if (rulerMode.value === 'bars') {
    const { bars, labelEvery } = barLayout.value
    for (const item of bars) {
      const isChange = item.bar > 0 && tempoMap.value.some((c) => c.bar === item.bar)
      if (item.bar % labelEvery !== 0 && !isChange) continue
      marks.push({ t: item.t, label: String(item.bar + 1), ...(isChange ? { tempo: item.bpm } : {}) })
    }
    return marks
  }
  const step = rulerStepSec.value
  for (let i = 0; i * step <= maxT; i++) {
    const t = i * step
    marks.push({ t, label: formatTime(t) })
  }
  return marks
})

const gridStepSec = computed(() => {
  const pps = store.project.pxPerSecond
  if (rulerMode.value === 'time') {
    for (const step of [0.1, 0.25, 0.5, 1, 5, 10]) if (step * pps >= 16) return step
    return 10
  }
  return barLayout.value.shortestBar / barSubdivision.value
})

/** The grid the lanes draw: bar and beat lines from the tempo map (or plain seconds in time mode). */
const gridLines = computed<{ t: number; major: boolean }[]>(() => {
  const pps = store.project.pxPerSecond
  const maxT = timelineWidthPx.value / pps
  const out: { t: number; major: boolean }[] = []
  if (rulerMode.value === 'time') {
    const step = gridStepSec.value
    const major = rulerStepSec.value
    for (let i = 0; i * step <= maxT && out.length < 4000; i += 1) {
      const t = i * step
      out.push({ t, major: Math.abs(t / major - Math.round(t / major)) < 1e-6 })
    }
    return out
  }
  const sub = barSubdivision.value
  const bpm = tempoBpm()
  const map = tempoMap.value
  for (const bar of barLayout.value.bars) {
    const len = barStartTime(bpm, map, bar.bar + 1) - bar.t
    for (let k = 0; k < sub; k += 1) out.push({ t: bar.t + (k * len) / sub, major: k === 0 })
    if (out.length > 4000) break
  }
  return out
})

// Track header (w-56) plus the ml-3 gap before time 0 on the ruler and lanes.
const TIMELINE_ORIGIN_PX = 236

/** Scrolls the timeline so the playhead is on screen, a third of the way in. */
function revealPlayhead(): void {
  const el = timelineScrollEl.value
  if (!el) return
  const x = TIMELINE_ORIGIN_PX + store.playheadSec * store.project.pxPerSecond
  const viewStart = el.scrollLeft + TIMELINE_ORIGIN_PX
  const viewEnd = el.scrollLeft + el.clientWidth
  if (x < viewStart + 16 || x > viewEnd - 16) {
    el.scrollLeft = Math.max(0, x - TIMELINE_ORIGIN_PX - (el.clientWidth - TIMELINE_ORIGIN_PX) / 3)
  }
}

/** During playback: when the playhead leaves the view, turn the page so it
 * is back near the left edge. Only if it was on screen a frame ago, so
 * scrolling away to look at another part of the song is not undone. Paging
 * (rather than scrolling every frame) keeps repaints to one per screen. */
function followPlayhead(prevSec: number): void {
  const el = timelineScrollEl.value
  if (!el) return
  const pps = store.project.pxPerSecond
  const viewStart = el.scrollLeft
  const viewEnd = el.scrollLeft + el.clientWidth - TIMELINE_ORIGIN_PX
  const inView = (x: number) => x >= viewStart && x <= viewEnd
  const x = store.playheadSec * pps
  if (inView(prevSec * pps) && !inView(x)) el.scrollLeft = Math.max(0, x - 24)
}

/** Zooms by `factor` keeping the playhead at the same place on screen. */
function zoomAroundPlayhead(factor: number): void {
  const el = timelineScrollEl.value
  const screenX = store.playheadSec * store.project.pxPerSecond - (el?.scrollLeft ?? 0)
  store.setZoom(store.project.pxPerSecond * factor)
  void nextTick(() => {
    if (!el) return
    el.scrollLeft = Math.max(0, store.playheadSec * store.project.pxPerSecond - screenX)
    revealPlayhead()
  })
}

function onRulerClick(evt: MouseEvent): void {
  const rect = (evt.currentTarget as HTMLElement).getBoundingClientRect()
  const x = evt.clientX - rect.left
  seek(Math.max(0, x / store.project.pxPerSecond))
}

const snapCandidates = computed<number[]>(() => {
  const edges = [0]
  for (const lane of store.project.lanes) {
    for (const clip of lane.clips) {
      edges.push(clip.timelineStart, clip.timelineStart + clipDuration(clip, store.project.bpm))
    }
  }
  // The tempo map's bars and beats: a clip can land on any of them.
  const { bars } = barLayout.value
  if (bars.length <= 2000) {
    const bpm = tempoBpm()
    const map = tempoMap.value
    for (const bar of bars) {
      edges.push(bar.t)
      if (bars.length <= 600) {
        const len = barStartTime(bpm, map, bar.bar + 1) - bar.t
        for (let k = 1; k < 4; k += 1) edges.push(bar.t + (len * k) / 4)
      }
    }
  }
  return edges
})

const masterAsChannel = computed<ChannelSettings>({
  get: () => ({ ...store.project.master, pan: 0, muted: false, solo: false }),
  set: (v) => {
    const { pan: _pan, muted: _muted, solo: _solo, ...rest } = v
    // Live value; the strip's commit event records the undo step on release.
    store.updateMasterSettings(rest, false)
  },
})

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function onAddLaneClick(): void {
  pickerOpenForNewLane.value = true
}

async function onPickForNewLane(payload: { sourceUrl: string; sourceLabel: string; asStems?: boolean }): Promise<void> {
  pickerOpenForNewLane.value = false
  let buffer = buffers.value.get(payload.sourceUrl)
  if (!buffer) {
    try {
      buffer = await decodeStem(payload.sourceUrl)
    } catch (e) {
      // The library entry's file is gone or does not decode: say so instead
      // of the click silently doing nothing.
      store.error = e instanceof Error ? e.message : String(e)
      return
    }
    buffers.value.set(payload.sourceUrl, buffer)
  }
  store.error = null
  const lane = store.addLane()
  store.renameLane(lane.id, payload.sourceLabel)

  // Auto-detect BPM
  const detectedBpm = await detectBpm(buffer)

  const clip: Clip = {
    id: crypto.randomUUID(),
    sourceUrl: payload.sourceUrl,
    sourceLabel: payload.sourceLabel,
    timelineStart: 0,
    trimStart: 0,
    trimEnd: buffer.duration,
    originalBpm: detectedBpm || store.project.bpm || 120,
  }
  store.addClip(lane.id, clip)
  // "As stems": the same split as the lane's own button (instant when the stems exist, Demucs otherwise).
  if (payload.asStems) void splitLane(lane.id)
}

let unmounted = false
// Set when Save on a new project is about to rewrite the URL from /editor/new
// to /editor/<id>: that is the same project, so the id watcher must not reload
// it (which would re-decode every source and wipe the undo history). Holds the
// id so it can only skip that exact route, and only while the store still has
// that project.
let skipIdLoad: string | null = null

async function doSave(): Promise<void> {
  const wasNew = store.projectId == null
  const ok = await store.save()
  if (ok) {
    // AI variants thrown away before this save are no longer reachable by undo from a saved state.
    const used = new Set(store.project.lanes.flatMap((l) => l.clips.map((c) => c.sourceUrl).filter((u): u is string => !!u)))
    void aiParts.purgeDiscarded(used)
  }
  // save() returns false when another project was opened meanwhile; the route
  // check covers a navigation that has started but not loaded yet.
  if (ok && wasNew && store.projectId != null && props.id === 'new' && !unmounted) {
    skipIdLoad = String(store.projectId)
    await router.replace(`/editor/${store.projectId}`)
  }
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

async function doExport(): Promise<void> {
  exporting.value = true
  exportCancel.value = false
  exportError.value = null
  exportedOk.value = false
  try {
    // Render warped clips from their stretched buffers, not the source stand-in
    // used while a stretch (after a Warp or BPM change) is still running. One
    // at a time: each stretch is a full-length offline render.
    await stretchAll()
    const clips = store.project.lanes.flatMap((lane) => lane.clips)
    const bpm = store.project.bpm || 120
    const unstretched = clips.some((c) => c.sourceUrl && buffers.value.has(c.sourceUrl)
      && stretchFactor(c, bpm) !== 1 && !buffers.value.has(warpKey(c, bpm)))
    if (unstretched) throw new Error(t('editor.exportStretchFailed'))
    const fmt = exportFormat.value
    // What the export covers: the whole project, one lane, or one section as its own shorter project.
    const scoped = fmt === 'sections' ? { project: store.project, label: '' } : scopeProject(store.project as unknown as Record<string, unknown>, scopeOf(exportScope.value))
    const exportProject = scoped.project as unknown as TimelineProject
    const exportName = `${store.projectName || 'project'}${scoped.label}`
    if (fmt === 'musicxml') {
      // The score of the notes, as a MusicXML file any notation app opens.
      const xml = projectToMusicXml(exportProject, exportName)
      downloadBlob(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }), `${exportName}.musicxml`)
      exportedKind.value = 'daw'
      exportedOk.value = true
      return
    }
    if (fmt === 'midi') {
      // The notes only: a Standard MIDI File of every MIDI lane, with the project's tempo.
      const bytes = projectToMidi(exportProject)
      downloadBlob(new Blob([bytes], { type: 'audio/midi' }), `${exportName}.mid`)
      exportedKind.value = 'daw'
      exportedOk.value = true
      return
    }
    if (fmt === 'stems' || fmt === 'dawproject') {
      const out = await exportForDaw(fmt, exportProject, buffers.value, engine.render, exportName,
        (bpm, files) => t('editor.dawReadme', { name: exportName, bpm, files: files.join('\n') }),
        (done, total) => { exportProgress.value = `${done}/${total}` })
      downloadBlob(out.blob, out.fileName)
      exportedKind.value = 'daw'
      exportedOk.value = true
      return
    }
    // The last render is kept with a signature of what made it: a second export of an unchanged project reuses it.
    const signature = renderSignature(exportProject)
    let raw: AudioBuffer
    let reused = false
    // A windowed source plays window by window; an export needs all of them.
    const pendingWindows = await loadAllWindows()
    if (pendingWindows.length > 0) {
      const next = new Map(buffers.value)
      for (const item of pendingWindows) next.set(item.key, item.buffer)
      buffers.value = next
    }
    if (lastRenderCache !== null && lastRenderCache.signature === signature) {
      raw = lastRenderCache.buffer
      reused = true
    } else {
      const renderStarted = performance.now()
      raw = await engine.render(exportProject, buffers.value, projectDuration(exportProject), {
        onProgress: (fraction) => { exportProgress.value = `${Math.round(fraction * 100)}%` },
        isCancelled: () => exportCancel.value,
      })
      lastRenderCache = { signature, buffer: raw }
      lastRender.value = { ms: Math.round(performance.now() - renderStarted), format: fmt, at: Date.now(), reused: false }
    }
    if (reused) lastRender.value = { ms: 0, format: fmt, at: Date.now(), reused: true }
    const rendered = exportLoudness.value === 'off'
      ? raw
      : normalizeToLufs(raw, exportLoudness.value === 'streaming' ? -14 : -9).buffer
    // The tags a WAV carries: title, artist, date, tempo (and key when the Theory drawer has read it), software.
    const wavMeta = {
      title: exportName,
      artist: settingsStore.artist || undefined,
      date: new Date().toISOString().slice(0, 10),
      comment: `BPM ${store.project.bpm || 120}${theory.value?.key ? ` · ${theory.value.key.name} ${theory.value.key.mode}` : ''}`,
      software: 'ACRYLDAW',
    }
    if (fmt === 'sections' && store.project.sections && store.project.sections.length > 0) {
      // One WAV per named part, in a ZIP: the batch a person hands to a collaborator or checks part by part.
      const files: { name: string; data: Uint8Array }[] = []
      for (const [i, section] of [...store.project.sections].sort((a, b) => a.startSec - b.startSec).entries()) {
        const start = Math.max(0, Math.floor(section.startSec * rendered.sampleRate))
        const end = Math.min(rendered.length, Math.ceil(section.endSec * rendered.sampleRate))
        const length = Math.max(1, end - start)
        const part = new AudioBuffer({ length, numberOfChannels: rendered.numberOfChannels, sampleRate: rendered.sampleRate })
        for (let c = 0; c < rendered.numberOfChannels; c += 1) {
          part.copyToChannel(rendered.getChannelData(c).subarray(start, end), c)
        }
        const bytes = new Uint8Array(await encodeWav(part, { ...wavMeta, title: `${wavMeta.title} — ${section.name}` }).arrayBuffer())
        const safe = section.name.replace(/[\/:*?"<>|]+/g, ' ').trim() || `Section ${i + 1}`
        files.push({ name: `${String(i + 1).padStart(2, '0')} ${safe}.wav`, data: bytes })
      }
      const blob = makeZip(files)
      downloadBlob(blob, `${store.projectName || 'project'}-sections.zip`)
      exportedKind.value = 'daw'
      exportedOk.value = true
      return
    }
    // The encode runs in a worker (falling back to the chunked main-thread encoder), so the page stays responsive.
    const offThread = await encodeOffThread(fmt === 'wav' ? 'wav' : 'mp3', rendered, 192, wavMeta)
    const blob = offThread ?? (fmt === 'wav' ? await encodeWavAsync(rendered, undefined, wavMeta) : await encodeMp3Async(rendered, 192, undefined, wavMeta))
    downloadBlob(blob, `${exportName}.${fmt}`)

    await tracksApi.saveTrack(
      { model: 'editor', title: exportName, lyrics: '', params: { project_export: true, project_id: store.projectId } },
      blob,
      fmt,
    )
    exportedKind.value = 'mix'
    exportedOk.value = true
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    exportError.value = message === 'cancelled' ? t('editor.exportCancelled') : message
  } finally {
    exporting.value = false
    exportProgress.value = ''
    exportCancel.value = false
  }
}

// Only the most recent load() may write buffers or clear the loading state
// (same idea as seekToken in useTimelineEngine).
let loadToken = 0

// ---- Clips whose track is in the library's trash: they still play, until the trash forgets the track (30 days) ----
/** Trashed tracks by id: their titles, for the banner. Loaded with the project and after a restore. */
const trashed = ref<Map<number, string>>(new Map())
const TRACK_ID_IN_URL = /\/api\/tracks\/(\d+)\/(?:audio|stems\/)/
function trackIdOf(url: string | undefined): number | null {
  const m = url ? TRACK_ID_IN_URL.exec(url) : null
  return m ? Number(m[1]) : null
}
/** The project's trashed sources: the track ids and their titles, once each. */
const trashedSources = computed(() => {
  const ids = new Set<number>()
  for (const c of store.project.lanes.flatMap((l) => l.clips)) {
    const id = trackIdOf(c.sourceUrl)
    if (id != null && trashed.value.has(id)) ids.add(id)
  }
  return [...ids].map((id) => ({ id, title: trashed.value.get(id) || t('library.untitled') }))
})
const trashedClipIds = computed(() => new Set(store.project.lanes.flatMap((l) => l.clips)
  .filter((c) => { const id = trackIdOf(c.sourceUrl); return id != null && trashed.value.has(id) }).map((c) => c.id)))
// the clips mark themselves (TimelineClip injects this)
provide('editor:trashedClipIds', trashedClipIds)
async function loadTrashed(): Promise<void> {
  try {
    trashed.value = new Map((await tracksApi.listTrash()).map((x) => [x.id, x.title]))
  } catch {
    trashed.value = new Map() // no banner rather than a wrong one
  }
}
const restoring = ref(false)
const restoreError = ref('')
async function restoreTrashed(): Promise<void> {
  restoring.value = true
  restoreError.value = ''
  try {
    await tracksApi.bulkTracks(trashedSources.value.map((x) => x.id), 'restore')
    await loadTrashed()
  } catch (e) {
    restoreError.value = e instanceof Error ? e.message : String(e)
  } finally {
    restoring.value = false
  }
}

async function load(options?: { keepPrevious?: boolean }): Promise<void> {
  const token = ++loadToken
  externalChange.value = false
  resetWindowPlans()
  void loadTrashed()
  pause()
  engine.teardown()
  loadingAudio.value = true
  try {
    if (props.id === 'new') {
      store.newProject()
    } else {
      await store.loadProject(Number(props.id), options)
      if (token !== loadToken) return
      // The fetch failed: store.error is shown above the editor. Whatever
      // project was in the store before stays as it was (undecoded, so it does
      // not play); do not treat it as the project this URL asked for.
      if (store.error) return
    }
    // A project with a piano clip needs its samples in memory before Play (the render waits for them itself).
    if (store.project.lanes.some((lane) => lane.clips.some((clip) => clip.instrument === 'piano'))) void loadPianoSamples()
    const decoded = await engine.decodeAll(store.project)
    if (token !== loadToken) return
    buffers.value = decoded
    engine.ensureGraph(store.project.lanes.map((l) => l.id))
    engine.applySettings(store.project)
    // Stretches the project watcher started on load went into the map that
    // was just replaced, so warped clips would play unstretched until the
    // next edit. Build them for this map.
    void stretchAll()
  } catch (e) {
    if (token === loadToken) store.error = e instanceof Error ? e.message : String(e)
  } finally {
    if (token === loadToken) loadingAudio.value = false
  }
}

/** Whether a source's audio is already in the buffer map: the whole file (its url) or a decoded range (`url#from`). */
function hasSourceBuffer(url: string): boolean {
  if (buffers.value.has(url)) return true
  for (const key of buffers.value.keys()) if (key.startsWith(`${url}#`)) return true
  return false
}

async function onDropAudio(laneId: string, payload: { file: File; timelineStart: number }): Promise<void> {
  // A dropped .mid/.midi becomes a MIDI clip on the lane, at the bar under the pointer — no upload, no engine.
  if (/\.(mid|midi)$/i.test(payload.file.name)) {
    try {
      const parsed = parseMidiBytes(await payload.file.arrayBuffer())
      if (parsed.notes.length === 0) {
        store.error = t('editor.midiEmpty')
        return
      }
      const at = store.project.snapEnabled ? Math.max(0, snapBar(payload.timelineStart, 'round')) : Math.max(0, payload.timelineStart)
      const baseName = payload.file.name.replace(/\.(mid|midi)$/i, '')
      const tracks = (parsed.tracks ?? []).filter((track) => track.notes.length > 0)
      // An empty project takes the file's starting tempo, so the grid and its notes agree. Note times are already in
      // seconds (the parser follows the file's tempo changes), so they stay where they were written.
      const emptyProject = store.project.lanes.every((lane) => lane.clips.length === 0)
      if (emptyProject && parsed.tempoBpm >= 40 && parsed.tempoBpm <= 240) {
        store.project.bpm = parsed.tempoBpm
      }
      // A file with several tracks gets a lane per track: the dropped lane takes the first, the rest are added under it.
      const first = tracks.length > 1 ? tracks : null
      if (first === null) {
        store.addClip(laneId, {
          id: crypto.randomUUID(),
          type: 'midi',
          sourceLabel: baseName,
          timelineStart: at,
          trimStart: 0,
          trimEnd: parsed.durationSec,
          instrument: 'triangle',
          notes: parsed.notes,
        })
        store.selectedLaneId = laneId
        return
      }
      let firstLaneId = laneId
      first.forEach((track, i) => {
        const target = i === 0
          ? (store.project.lanes.find((l) => l.id === laneId) ?? null)
          : null
        const lane = target ?? store.addLane()
        if (target === null) store.renameLane(lane.id, track.name || `${baseName} ${i + 1}`)
        if (i === 0) firstLaneId = lane.id
        store.addClip(lane.id, {
          id: crypto.randomUUID(),
          type: 'midi',
          sourceLabel: track.name || `${baseName} ${i + 1}`,
          timelineStart: at,
          trimStart: 0,
          trimEnd: parsed.durationSec,
          instrument: 'triangle',
          notes: track.notes,
        })
      })
      store.selectedLaneId = firstLaneId
      return
    } catch (e) {
      store.error = e instanceof Error ? e.message : String(e)
      return
    }
  }
  try {
    const uploaded = await tracksApi.uploadTrack(payload.file)
    let buffer = buffers.value.get(uploaded.audio_url)
    if (!buffer) {
      buffer = await decodeStem(uploaded.audio_url)
      buffers.value.set(uploaded.audio_url, buffer)
    }

    // Auto-detect BPM
    const detectedBpm = await detectBpm(buffer)

    const clip: Clip = {
      id: crypto.randomUUID(),
      type: 'audio',
      sourceUrl: uploaded.audio_url,
      sourceLabel: uploaded.title || payload.file.name,
      timelineStart: payload.timelineStart,
      trimStart: 0,
      trimEnd: buffer.duration,
      originalBpm: detectedBpm || store.project.bpm || 120,
    }
    const isFirstClip = store.totalDuration === 0
    store.error = null
    store.addClip(laneId, clip)
    
    if (isFirstClip) {
      setTimeout(fitZoom, 50)
    }
  } catch (e) {
    store.error = e instanceof Error ? e.message : String(e)
  }
}

function onToggleWarp(laneId: string, payload: { clipId: string; enabled: boolean }): void {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  if (!lane) return
  const clip = lane.clips.find((c) => c.id === payload.clipId)
  if (!clip) return
  
  if (payload.enabled && !clip.originalBpm) {
    clip.originalBpm = 120
  }
  clip.warpEnabled = payload.enabled
  store.snapshot()
}

function onToggleMute(laneId: string, payload: { clipId: string; enabled: boolean }): void {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  if (!lane) return
  const clip = lane.clips.find((c) => c.id === payload.clipId)
  if (!clip) return
  clip.muted = payload.enabled
  store.snapshot()
  if (store.playing) seek(store.playheadSec) // reschedule without the clip, same transport clock
}

function onToggleSolo(laneId: string, payload: { clipId: string; enabled: boolean }): void {
  const lane = store.project.lanes.find((l) => l.id === laneId)
  if (!lane) return
  const clip = lane.clips.find((c) => c.id === payload.clipId)
  if (!clip) return
  clip.solo = payload.enabled
  store.snapshot()
  if (store.playing) seek(store.playheadSec)
}

watch(
  () => props.id,
  () => {
    const skip = skipIdLoad
    skipIdLoad = null
    if (skip != null && props.id === skip && store.projectId === Number(skip)) return
    void load()
  },
  { immediate: true },
)

watch(
  () => store.project,
  async () => {
    engine.ensureGraph(store.project.lanes.map((l) => l.id))
    engine.applySettings(store.project)
    
    for (const lane of store.project.lanes) {
      for (const clip of lane.clips) {
        if (!clip.sourceUrl) continue
        
        if (!hasSourceBuffer(clip.sourceUrl)) {
          try {
            // A long WAV is decoded only for the range its clips use (loadSourceBuffer), like the initial load.
            const clipsOfUrl = store.project.lanes.flatMap((l) => l.clips).filter((c) => c.sourceUrl === clip.sourceUrl)
            const loaded = await loadSourceBuffers(clip.sourceUrl, clipsOfUrl)
            if (!hasSourceBuffer(clip.sourceUrl)) for (const item of loaded) buffers.value.set(item.key, item.buffer)
          } catch {}
        }
        
        await ensureStretched(clip)
      }
    }
  },
  { deep: true },
)

// Stretched buffers being built, by buffer key. The project watcher fires on
// every edit and export waits for them too, so each key gets one job. A job
// remembers the buffer map it writes to: a job started for the map that a
// load() has since replaced is not reused for the new one.
const pendingStretches = new Map<string, { map: Map<string, AudioBuffer>; job: Promise<void> }>()

function ensureStretched(clip: Clip): Promise<void> {
  const bpm = store.project.bpm || 120
  const originalBpm = clip.originalBpm
  if (!clip.sourceUrl || !clip.warpEnabled || !originalBpm || originalBpm === bpm) return Promise.resolve()
  const key = warpKey(clip, bpm)
  if (buffers.value.has(key)) return Promise.resolve()
  const pending = pendingStretches.get(key)
  if (pending && pending.map === buffers.value) return pending.job
  const map = buffers.value
  // A long source may have been decoded only by the range its clips use (a buffer under `<url>#<from>`); a warp needs
  // the whole source, so fetch it now when the plain buffer is missing.
  const job = (async (): Promise<AudioBuffer | null> => {
    let baseBuf = map.get(clip.sourceUrl!)
    if (!baseBuf) {
      try {
        baseBuf = await decodeStem(clip.sourceUrl!)
      } catch (e) {
        console.error('Stretch source failed', e)
        return null
      }
      if (map === buffers.value) map.set(clip.sourceUrl!, baseBuf)
    }
    // A stretch kept from an earlier visit answers at once; the offline stretch is only for a miss.
    return getCachedWarp(key, baseBuf.sampleRate)
      .then((cached) => {
        if (cached) {
          if (map === buffers.value) {
            map.set(key, cached)
            if (store.playing) seek(store.playheadSec)
          }
          return null
        }
        return timeStretchBuffer(baseBuf, bpm / originalBpm).then((stretched) => {
          void putCachedWarp(key, stretched)
          return stretched
        })
      })
  })()
    .then((stretched) => {
      if (!stretched) return
      // A project loaded in the meantime has its own map; leave it alone.
      if (map !== buffers.value) return
      map.set(key, stretched)
      // Playback scheduled the source stand-in; switch to the stretched buffer now.
      if (store.playing) seek(store.playheadSec)
    })
    .catch((e) => { console.error('Stretch failed', e) })
    .finally(() => { if (pendingStretches.get(key)?.job === job) pendingStretches.delete(key) })
  pendingStretches.set(key, { map, job })
  return job
}

/** Builds the stretched buffers of every warped clip, one at a time. */
async function stretchAll(): Promise<void> {
  for (const clip of store.project.lanes.flatMap((lane) => lane.clips)) await ensureStretched(clip)
}

// ---- copy and paste a clip: Ctrl+C takes the selected clip, Ctrl+V puts a fresh copy at the playhead ----
const clipClipboard = ref<{ clip: Clip; laneId: string } | null>(null)
function copySelectedClip(): boolean {
  const id = store.selectedClipId
  if (!id) return false
  for (const lane of store.project.lanes) {
    const clip = lane.clips.find((c) => c.id === id)
    if (!clip) continue
    // A plain copy: the store's objects are reactive proxies, which structuredClone refuses.
    clipClipboard.value = { clip: { ...clip, notes: clip.notes?.map((n) => ({ ...n })) }, laneId: lane.id }
    return true
  }
  return false
}
function pasteClipboard(): boolean {
  const board = clipClipboard.value
  if (!board) return false
  const lane = store.project.lanes.find((l) => l.id === store.selectedLaneId)
    ?? store.project.lanes.find((l) => l.id === board.laneId)
    ?? store.project.lanes[0]
  if (!lane) return false
  const bar = ((60 / (store.project.bpm || 120)) * 4)
  const at = store.project.snapEnabled ? Math.max(0, Math.round(store.playheadSec / bar) * bar) : Math.max(0, store.playheadSec)
  const copy: Clip = {
    ...board.clip,
    notes: board.clip.notes?.map((n) => ({ ...n })),
    id: crypto.randomUUID(),
    timelineStart: at,
  }
  store.addClip(lane.id, copy)
  store.selectedClipId = copy.id
  store.selectedLaneId = lane.id
  return true
}

/** Snaps the selected MIDI clip's notes to the grid: the shared tool for the Q key and the agent's daw_quantize. */
function quantizeSelected(): boolean {
  const id = store.selectedClipId
  if (!id) return false
  for (const lane of store.project.lanes) {
    const clip = lane.clips.find((c) => c.id === id)
    if (!clip) continue
    if (clip.type !== 'midi' || !clip.notes?.length) return false
    const step = ((60 / (store.project.bpm || 120)) * 4) / 16
    clip.notes = quantizeNotes(clip.notes, step)
    store.snapshot()
    return true
  }
  return false
}

function onKeydown(e: KeyboardEvent) {
  // A modal dialog (help, library picker) owns the keyboard while it is open.
  if (document.querySelector('[aria-modal="true"]')) return

  // Ctrl+S saves the project (also from the name field) instead of opening
  // the browser's Save Page dialog.
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyS') {
    e.preventDefault()
    if (!store.saving) void doSave()
    return
  }

  const tag = (e.target as HTMLElement)?.tagName?.toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

  // "?" opens the shortcut sheet.
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    showHotkeys.value = true
    return
  }

  // Playhead and zoom. A focused clip handles its own arrow keys (nudge/trim)
  // and stops them before they get here.
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      seek(e.key === 'Home' ? 0 : store.totalDuration)
      revealPlayhead()
      return
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const step = gridStepSec.value * (e.shiftKey ? 4 : 1)
      seek(Math.max(0, store.playheadSec + (e.key === 'ArrowLeft' ? -step : step)))
      revealPlayhead()
      return
    }
    if (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') {
      e.preventDefault()
      zoomAroundPlayhead(e.key === '-' || e.key === '_' ? 1 / 1.25 : 1.25)
      return
    }
  }

  // ────── DAW Hotkeys ──────
  if (e.key === 'Escape') {
    tool.value = 'select'
    store.clearSelection()
    return
  }
  // By physical key, so the tools work on any keyboard layout.
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    const picked = TOOLS.find((x) => e.code === 'Key' + x.key)
    if (picked) {
      e.preventDefault()
      tool.value = picked.id
      return
    }
  }
  if (e.key === ' ') {
    e.preventDefault()
    store.playing ? pause() : play()
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (store.selectedClipId) {
      e.preventDefault()
      store.removeClip(store.selectedClipId)
    }
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    if (store.selectedClipId) {
      e.preventDefault()
      for (const lane of store.project.lanes) {
        const clip = lane.clips.find(c => c.id === store.selectedClipId)
        if (clip) {
          const dur = clipDuration(clip, store.project.bpm)
          // Copy every field (fades, mute/solo, MIDI notes and instrument), not a hand-picked subset.
          const newClip: Clip = {
            ...clip,
            notes: clip.notes?.map((n) => ({ ...n })),
            id: crypto.randomUUID(),
            timelineStart: clip.timelineStart + dur,
          }
          store.addClip(lane.id, newClip)
          store.selectedClipId = newClip.id
          break
        }
      }
    }
    return
  }
  // Copy the selected clip, and paste a copy of it at the playhead.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyC') {
    if (copySelectedClip()) e.preventDefault()
    return
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyV') {
    if (pasteClipboard()) e.preventDefault()
    return
  }
  // Quantize the selected MIDI clip to the grid (sixteenth notes of the project's tempo).
  if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyQ') {
    if (quantizeSelected()) e.preventDefault()
    return
  }
  if (!e.ctrlKey && !e.metaKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'ы')) {
    e.preventDefault()
    // The selected clip, or with nothing selected every clip under the playhead.
    const ids = store.project.lanes.flatMap((l) => l.clips).filter((c) => !store.selectedClipId || c.id === store.selectedClipId).map((c) => c.id)
    let splitOccurred = false
    for (const id of ids) {
      if (store.splitClip(id, store.playheadSec)) splitOccurred = true
    }

    if (splitOccurred) {
      store.commitSnapshot()
    }
    return
  }
  // ─────────────────────────

  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    store.undo()
  } else if (
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
    ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
  ) {
    e.preventDefault()
    store.redo()
  }
}

function onTimelineWheel(e: WheelEvent) {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -5 : 5
    store.setZoom(store.project.pxPerSecond + delta)
  } else if (e.altKey) {
    e.preventDefault()
    setLaneHeight(laneHeight.value + (e.deltaY > 0 ? -16 : 16))
  }
}

let isPanning = false
let panClearsSelection = false
/** Pointer travel below this still counts as a click, not a pan. */
const PAN_CLICK_SLOP_PX = 4
let panStartX = 0
let panStartY = 0
let panScrollStartX = 0
let panScrollStartY = 0

function onTimelinePointerDown(e: PointerEvent) {
  const target = e.target as HTMLElement
  const isInteractive = target.closest('button, input, select, canvas, .cursor-ew-resize, .track-header, .ruler')
  
  // Middle click (1), Shift+Left click, or Left click on empty background
  if (e.button === 1 || (e.button === 0 && e.shiftKey) || (e.button === 0 && !isInteractive)) {
    if (timelineScrollEl.value) {
      const rect = timelineScrollEl.value.getBoundingClientRect()
      // Exclude clicks on the native scrollbar area
      if (e.clientX > rect.right - 14 || e.clientY > rect.bottom - 14) return
    }
    
    e.preventDefault()
    // A plain click (not a pan) on empty timeline drops the selection, so
    // Delete, S and Ctrl+D stop acting on a clip that may have scrolled out of
    // view. Decided on release so dragging to scroll keeps the selected track
    // and its channel strip.
    panClearsSelection = e.button === 0 && !e.shiftKey && !isInteractive
    isPanning = true
    panStartX = e.clientX
    panStartY = e.clientY
    panScrollStartX = timelineScrollEl.value?.scrollLeft || 0
    panScrollStartY = timelineScrollEl.value?.scrollTop || 0
    window.addEventListener('pointermove', onPanMove)
    window.addEventListener('pointerup', onPanEnd)
  }
}

function onPanMove(e: PointerEvent) {
  if (!isPanning || !timelineScrollEl.value) return
  const dx = e.clientX - panStartX
  const dy = e.clientY - panStartY
  timelineScrollEl.value.scrollLeft = panScrollStartX - dx
  timelineScrollEl.value.scrollTop = panScrollStartY - dy
}

function onPanEnd(e: PointerEvent) {
  const moved = Math.abs(e.clientX - panStartX) > PAN_CLICK_SLOP_PX || Math.abs(e.clientY - panStartY) > PAN_CLICK_SLOP_PX
  if (panClearsSelection && !moved) store.clearSelection()
  panClearsSelection = false
  isPanning = false
  window.removeEventListener('pointermove', onPanMove)
  window.removeEventListener('pointerup', onPanEnd)
}

function fitZoom() {
  if (!timelineScrollEl.value || store.totalDuration <= 0) return
  const availableWidth = timelineScrollEl.value.clientWidth - 260 // 224px for track header + padding
  const newZoom = Math.max(10, Math.min(200, availableWidth / (store.totalDuration + 1)))
  store.setZoom(newZoom)
}

watch(loadingAudio, (loading) => {
  if (!loading && store.totalDuration > 0) {
    // Small delay to ensure DOM is updated and container has width
    setTimeout(fitZoom, 50)
  }
})

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (store.dirty) {
    e.preventDefault()
    e.returnValue = ''
  }
}

// ---- the project may be edited elsewhere (the agent's tools write it, or another window): look for a newer updated_at
async function checkExternalChange(): Promise<void> {
  if (props.id === 'new' || store.projectId == null || store.loading || store.saving || externalChange.value || document.hidden) return
  try {
    const rows = await projectsApi.listProjects()
    const row = rows.find((p) => p.id === store.projectId)
    if (!row) return
    const server = Date.parse(row.updated_at)
    const mine = Date.parse(store.updatedAt || '')
    if (Number.isFinite(server) && (!Number.isFinite(mine) || server > mine)) externalChange.value = true
  } catch {
    // offline or the engine is down: try again on the next tick
  }
}
async function reloadExternalChange(): Promise<void> {
  externalChange.value = false
  // The version you had stays one undo step back: Ctrl+Z (or Undo) brings it back; saving then restores it on the server.
  await load({ keepPrevious: true })
}
async function keepLocalChanges(): Promise<void> {
  externalChange.value = false
  try {
    const rows = await projectsApi.listProjects()
    const row = rows.find((p) => p.id === store.projectId)
    if (row) store.updatedAt = row.updated_at
  } catch {
    // keep the banner away for this session; the next save overwrites the server anyway
    store.updatedAt = new Date().toISOString()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
  externalTimer = setInterval(() => { void checkExternalChange() }, 3000)
})

onBeforeUnmount(() => {
  unmounted = true
  stopTicking()
  if (externalTimer !== null) clearInterval(externalTimer)
  engine.teardown()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
})

onBeforeRouteLeave((_to, _from, next) => {
  if (store.dirty) {
    const confirmLeave = window.confirm(t('editor.confirmLeave'))
    if (!confirmLeave) {
      next(false)
      return
    }
  }
  next()
})
</script>

<template>
  <div dir="ltr" class="flex min-h-0 w-full flex-1 flex-col gap-3 px-3 py-3 sm:px-4">
    <!-- Top toolbar -->
    <div class="flex flex-wrap items-center gap-3 shrink-0">
      <router-link to="/editor" class="text-xs text-text-dim hover:underline">{{ t('editor.backToProjects') }}</router-link>
      <div class="flex items-center gap-1.5">
        <input
          :value="store.projectName"
          class="rounded-lg border border-border bg-panel-2 px-2 py-1 text-sm text-text"
          @input="store.setProjectName(($event.target as HTMLInputElement).value)"
        />
        <span v-if="store.dirty" class="text-xs font-bold text-accent" :title="t('editor.unsavedTitle')">●</span>
      </div>
      <button
        type="button"
        class="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
        :class="store.dirty ? 'accent-gradient text-white shadow-md shadow-accent1/20' : 'border border-border text-text hover:bg-panel'"
        :disabled="store.saving"
        @click="doSave"
      >
        <SaveIcon class="h-3.5 w-3.5 shrink-0" />
        {{ store.saving ? t('editor.saving') : t('common.save') }}
      </button>
      <button
        type="button" class="rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-text"
        :title="t('editor.saveTemplateTitle')" @click="saveAsTemplate"
      >{{ t('editor.saveTemplate') }}</button>
      <span v-if="templateSaved" role="status" class="text-xs text-status-done">{{ templateSaved }}</span>

      <!-- Undo / Redo controls -->
      <div class="flex items-center gap-1 border-l border-border/60 pl-2">
        <button
          type="button"
          class="flex items-center gap-1.5 rounded border border-border px-2 py-1 text-xs text-text hover:bg-panel disabled:opacity-40"
          :disabled="!store.canUndo"
          :title="t('editor.undoTitle')"
          @click="store.undo()"
        >
          <UndoIcon class="h-3.5 w-3.5 shrink-0" />
          {{ t('editor.undoBtn') }}
        </button>
        <button
          type="button"
          class="flex items-center gap-1.5 rounded border border-border px-2 py-1 text-xs text-text hover:bg-panel disabled:opacity-40"
          :disabled="!store.canRedo"
          :title="t('editor.redoTitle')"
          @click="store.redo()"
        >
          <RedoIcon class="h-3.5 w-3.5 shrink-0" />
          {{ t('editor.redoBtn') }}
        </button>
      </div>

      <!-- Help and the shortcut sheet -->
      <button
        type="button"
        class="flex h-7 w-7 items-center justify-center rounded-full border border-border/60 bg-panel text-text-dim hover:bg-border/50 hover:text-text transition-all ml-1"
        :title="t('editor.help.title')"
        :aria-label="t('editor.help.title')"
        @click="showHelpModal = true"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><path d="M12 17h.01"></path></svg>
      </button>
      <button
        type="button"
        class="flex h-7 w-7 items-center justify-center rounded-full border border-border/60 bg-panel text-text-dim hover:bg-border/50 hover:text-text transition-all"
        :title="t('editor.hotkeys.buttonTitle')"
        :aria-label="t('editor.hotkeys.buttonTitle')"
        @click="showHotkeys = true"
      >
        <KeyboardIcon class="h-3.5 w-3.5" />
      </button>

      <!-- Export controls -->
      <div class="ml-auto flex min-w-0 flex-wrap items-center gap-2 border-l border-border/60 pl-3">
        <select
          v-model="exportScope" class="min-w-0 max-w-[12rem] rounded-lg border border-border bg-panel-2 px-2 py-1 text-xs text-text"
          :title="t('editor.scopeTitle')" :aria-label="t('editor.scopeTitle')"
        >
          <option value="all">{{ t('editor.scopeAll') }}</option>
          <option v-if="store.project.loopRegion" value="loop">{{ t('editor.scopeLoop') }}</option>
          <option v-if="store.selectedClipId" value="selection">{{ t('editor.scopeSelection') }}</option>
          <optgroup v-if="sections.length" :label="t('editor.scopeSections')">
            <option v-for="s in sections" :key="s.id" :value="`section:${s.id}`">{{ s.name }}</option>
          </optgroup>
          <optgroup v-if="store.project.lanes.length" :label="t('editor.scopeLanes')">
            <option v-for="l in store.project.lanes" :key="l.id" :value="`lane:${l.id}`">{{ l.name }}</option>
          </optgroup>
        </select>
        <select
          v-model="exportLoudness" class="min-w-0 rounded-lg border border-border bg-panel-2 px-2 py-1 text-xs text-text"
          :title="t('editor.loudnessTitle')" :aria-label="t('editor.loudnessTitle')"
        >
          <option value="off">{{ t('editor.loudnessOff') }}</option>
          <option value="streaming">{{ t('editor.loudnessStreaming') }}</option>
          <option value="club">{{ t('editor.loudnessClub') }}</option>
        </select>
        <select v-model="exportFormat" class="min-w-0 max-w-[14rem] rounded-lg border border-border bg-panel-2 px-2 py-1 text-xs text-text">
          <option value="wav">WAV</option>
          <option value="midi">MIDI (notes)</option>
          <option value="musicxml">MusicXML (score)</option>
          <option value="mp3">MP3</option>
          <option value="stems">{{ t('editor.exportStems') }}</option>
          <option value="dawproject">{{ t('editor.exportDawproject') }}</option>
          <option value="sections">{{ t('editor.exportSections') }}</option>
        </select>
        <button
          v-if="exporting" type="button"
          class="rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-text"
          @click="exportCancel = true"
        >{{ t('editor.cancelExport') }}</button>
        <button
          type="button"
          class="accent-gradient flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white shadow-md shadow-accent1/20 transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
          :disabled="exporting"
          @click="doExport"
        >
          <ExportIcon class="h-3.5 w-3.5 shrink-0" />
          {{ exporting ? `${t('editor.exporting')} ${exportProgress}` : t('editor.export') }}
        </button>
      </div>
    </div>

    <p v-if="store.loading || loadingAudio" class="text-xs text-text-dim">{{ t('common.loading') }}</p>
    <p v-if="store.error" class="rounded-lg bg-status-failed/10 p-2 text-xs text-status-failed">{{ store.error }}</p>

    <template v-if="!store.loading && !loadingAudio">
      <!-- The same project was edited elsewhere: the agent's tools or another window -->
      <div
        v-if="externalChange"
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-queued/50 bg-status-queued/10 px-3 py-2 text-xs text-text"
        role="status"
      >
        <span>{{ t('editor.externalChange') }}</span>
        <span class="flex items-center gap-2">
          <button type="button" class="rounded-md border border-border px-2 py-1 text-xs text-text hover:bg-panel-2" @click="keepLocalChanges">{{ t('editor.externalKeep') }}</button>
          <button type="button" class="accent-gradient rounded-md px-2.5 py-1 text-xs font-medium text-white" @click="reloadExternalChange">{{ t('editor.externalReload') }}</button>
        </span>
      </div>

      <!-- Playback toolbar -->
      <div class="flex flex-wrap items-center gap-3 rounded-lg border border-border/50 bg-panel/70 backdrop-blur-md p-2 shadow-sm shrink-0 z-30">
        <!-- Write / Mix: one screen, one job (the console lives in Mix) -->
        <div class="seg" role="radiogroup" :aria-label="t('editor.mode')">
          <button type="button" role="radio" :aria-checked="editorMode === 'write'" :title="t('editor.modeWriteTitle')" @click="setEditorMode('write')">{{ t('editor.modeWrite') }}</button>
          <button type="button" role="radio" :aria-checked="editorMode === 'mix'" :title="t('editor.modeMixTitle')" @click="setEditorMode('mix')">{{ t('editor.modeMix') }}</button>
        </div>
        <button
          type="button"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full accent-gradient text-white shadow-md shadow-accent1/30 transition-all duration-200 hover:scale-110 active:scale-95"
          :aria-label="store.playing ? t('editor.pause') : t('editor.play')"
          :title="store.playing ? t('editor.pause') : t('editor.play')"
          @click="store.playing ? pause() : play()"
        >
          <PlayIcon v-if="!store.playing" class="w-[13px] h-[13px]" />
          <PauseIcon v-else class="w-[13px] h-[13px]" />
        </button>
        <!-- the readout: the one place the Winamp LCD idea survives — monospace, tabular, a quiet well -->
        <span class="flex shrink-0 items-baseline gap-1 rounded-md border border-border/70 bg-panel-2 px-2 py-1 font-mono text-sm tabular-nums leading-none text-text">
          <span>{{ formatTime(store.playheadSec) }}</span>
          <span class="text-[11px] text-text-dim">/ {{ formatTime(store.totalDuration) }}</span>
        </span>
        <template v-if="editorMode === 'write'">
        <label class="flex items-center gap-2 text-xs text-text-dim">
          {{ t('editor.zoom') }}
          <input
            type="range"
            min="10"
            max="200"
            :aria-label="t('editor.zoom')"
            :value="store.project.pxPerSecond"
            @input="store.setZoom(Number(($event.target as HTMLInputElement).value))"
          />
          <button v-if="moreOpen" type="button" class="flex items-center gap-1 px-1.5 py-0.5 rounded border border-border text-[11px] hover:bg-panel transition-colors active:scale-95" :title="t('editor.fitZoomTitle')" @click="fitZoom"><FitIcon class="h-3 w-3 shrink-0" />{{ t('editor.fitZoom') }}</button>
        </label>

        <label class="flex items-center gap-2 text-xs text-text-dim border-l border-border/60 pl-3">
          {{ t('editor.bpm') }}
          <input
            type="number"
            min="20"
            max="999"
            class="w-14 rounded border border-border bg-panel-2 px-1 py-0.5"
            :value="store.project.bpm || 120"
            @change="store.setBpm(Number(($event.target as HTMLInputElement).value))"
          />
        </label>
        
        <label v-if="moreOpen" class="flex items-center gap-1.5 text-xs text-text-dim" :title="t('editor.trackHeight')">
          <TrackHeightIcon class="h-3.5 w-3.5 shrink-0" />
          <input
            type="range"
            class="w-16"
            :min="LANE_HEIGHT_MIN"
            :max="LANE_HEIGHT_MAX"
            step="8"
            :aria-label="t('editor.trackHeight')"
            :value="laneHeight"
            @input="setLaneHeight(Number(($event.target as HTMLInputElement).value))"
          />
        </label>

        <div class="seg" role="group" :aria-label="t('editor.tools.label')">
          <button
            v-for="x in TOOLS"
            :key="x.id"
            type="button"
            class="flex items-center"
            :aria-pressed="tool === x.id"
            :aria-label="t(`editor.tools.${x.id}`)"
            :title="`${t(`editor.tools.${x.id}`)} (${x.key})`"
            @click="tool = x.id"
          >
            <component :is="x.icon" class="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
        <div v-if="moreOpen" class="seg" role="group" :aria-label="t('editor.rulerTitle')">
          <button type="button" class="tabular-nums" :title="t('editor.rulerTitle')" :aria-pressed="rulerMode === 'time'" @click="rulerMode !== 'time' && toggleRulerMode()">0:00</button>
          <button type="button" class="tabular-nums" :title="t('editor.rulerTitle')" :aria-pressed="rulerMode === 'bars'" @click="rulerMode !== 'bars' && toggleRulerMode()">1 | 2</button>
        </div>
        <button
          type="button"
          class="tg"
          :aria-pressed="store.project.snapEnabled"
          :title="t('editor.snapTitle')"
          @click="store.toggleSnap()"
        >
          <MagnetIcon class="h-3.5 w-3.5 shrink-0" />
          {{ t('editor.snap') }}
        </button>
        <button
          type="button"
          class="tg"
          :aria-pressed="!!store.project.loopRegion?.enabled"
          :title="t('editor.loopTitle')"
          @click="store.toggleLoop()"
        >
          <LoopIcon class="h-3.5 w-3.5 shrink-0" />
          {{ t('editor.loop') }}
        </button>
        <button
          v-if="moreOpen"
          type="button"
          class="tg"
          :aria-pressed="!!store.project.rippleEdit"
          :title="t('editor.rippleTitle')"
          @click="store.toggleRipple()"
        >{{ t('editor.ripple') }}</button>
        <button
          v-if="moreOpen"
          type="button" class="tg" :aria-pressed="automationOpen" :title="t('editor.automationTitle')"
          @click="automationOpen = !automationOpen"
        >{{ t('editor.automation') }}</button>
        <button
          v-if="moreOpen"
          type="button" class="tg" :aria-pressed="pianoRollOpen" :disabled="!selectedMidiClip" :title="t('editor.pianoRollTitle')"
          @click="togglePianoRoll"
        >{{ t('editor.notesButton') }}</button>
        <button
          v-if="moreOpen"
          type="button" class="tg" :disabled="!selectedMidiClip" :title="t('editor.scoreTitle')"
          @click="openScore"
        >{{ t('editor.scoreButton') }}</button>
        <div v-if="moreOpen" class="relative">
          <button
            type="button" class="tg" :disabled="!referenceClip && !referenceLoop" :aria-expanded="referenceMenuOpen" :title="t('editor.referenceTitle')"
            @click="referenceMenuOpen = !referenceMenuOpen"
          >{{ referenceBusy ? t('editor.referenceRendering') : t('editor.reference') }}</button>
          <div v-if="referenceMenuOpen" class="absolute left-0 top-full z-40 mt-1 w-72 rounded-lg border border-border bg-panel p-1 shadow-xl" role="menu">
            <template v-if="referenceClip">
              <p class="px-2 py-1 text-[11px] text-text-dim">{{ t('editor.referenceHint') }}</p>
              <button v-for="engine in REFERENCE_ENGINES" :key="engine" type="button" role="menuitem"
                class="block w-full rounded-md px-2 py-1.5 text-left text-xs text-text hover:bg-panel-2"
                @click="sendReference(engine)"
              >{{ t(`editor.referenceTo.${engine}`) }}</button>
            </template>
            <template v-if="referenceLoop">
              <p class="px-2 pb-1 pt-2 text-[11px] text-text-dim">{{ t('editor.referenceLoopHint') }}</p>
              <button v-for="engine in REFERENCE_ENGINES" :key="`loop-${engine}`" type="button" role="menuitem"
                class="block w-full rounded-md px-2 py-1.5 text-left text-xs text-text hover:bg-panel-2"
                @click="sendLoopReference(engine)"
              >{{ t(`editor.referenceLoopTo.${engine}`) }}</button>
            </template>
          </div>
        </div>
        <button
          v-if="moreOpen"
          type="button"
          class="tg"
          :aria-pressed="libraryOpen"
          @click="toggleLibrary"
        >{{ t('editor.library') }}</button>
        <button
          v-if="moreOpen"
          type="button"
          class="tg"
          :aria-pressed="theoryOpen"
          @click="toggleTheory"
        >{{ t('editor.theory') }}</button>
        <button v-if="moreOpen" type="button" class="tg" :aria-pressed="diagOpen" @click="diagOpen = !diagOpen">{{ t('editor.diagnostics') }}</button>
        <button v-if="moreOpen" type="button" class="tg" :aria-pressed="rollOpen" :title="t('editor.rollTitle')" @click="rollOpen = !rollOpen">{{ t('editor.roll') }}</button>
        <button v-if="moreOpen" type="button" class="tg" :aria-pressed="recordOpen" :title="t('editor.recordTitle')" @click="openRecord">{{ t('editor.record') }}</button>
        <button v-if="moreOpen" type="button" class="tg" :disabled="!compReady" :title="t('editor.compTitle')" @click="compSelected">{{ t('editor.comp') }}</button>
        <button v-if="moreOpen" type="button" class="tg" :aria-pressed="tempoOpen" :title="t('editor.tempoMapTitle')" @click="openTempo">{{ t('editor.tempoMap') }}</button>
        <!-- one More per area: everything that is not one of the seven controls at rest -->
        <button
          type="button" class="tg" :aria-expanded="moreOpen" :aria-pressed="moreOpen" :title="t('editor.moreTitle')"
          @click="moreOpen = !moreOpen"
        >{{ t('editor.more') }}</button>

        </template>
        <div v-if="moreOpen" class="ml-auto flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
          <!-- Stereo Master Meter -->
          <div class="flex flex-col gap-1.5 w-28" :title="t('editor.masterLevels')" role="group" :aria-label="t('editor.masterLevels')">
            <!-- Left Channel -->
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-bold text-text-dim w-2 text-right" aria-hidden="true">L</span>
              <div
                class="flex-1 h-1.5 rounded-full overflow-hidden bg-panel-2 shadow-inner relative border border-border/50"
                role="meter"
                :aria-label="t('editor.meterLeft')"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="meterPercent(masterLevel.peakL)"
              >
                <div 
                  class="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-accent1 to-accent2 transition-all duration-75 shadow-[0_0_8px_var(--color-accent1)]"
                  :style="{ width: Math.min(100, Math.pow(masterLevel.peakL, 0.5) * 100) + '%' }"
                ></div>
              </div>
            </div>
            <!-- Right Channel -->
            <div class="flex items-center gap-1.5">
              <span class="text-[11px] font-bold text-text-dim w-2 text-right" aria-hidden="true">R</span>
              <div
                class="flex-1 h-1.5 rounded-full overflow-hidden bg-panel-2 shadow-inner relative border border-border/50"
                role="meter"
                :aria-label="t('editor.meterRight')"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="meterPercent(masterLevel.peakR)"
              >
                <div 
                  class="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-accent1 to-accent2 transition-all duration-75 shadow-[0_0_8px_var(--color-accent1)]"
                  :style="{ width: Math.min(100, Math.pow(masterLevel.peakR, 0.5) * 100) + '%' }"
                ></div>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95"
            :class="showAiPanel ? 'border-accent1 bg-accent1/10 text-accent1' : 'border-accent1/50 text-text hover:bg-panel'"
            :aria-pressed="showAiPanel"
            :title="t('aiPart.buttonTitle')"
            @click="toggleAiPanel"
          >
            <SparklesIcon class="h-3.5 w-3.5 shrink-0" />
            {{ t('aiPart.button') }}
          </button>
          <button
            type="button"
            class="flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95"
            :class="showSfxPanel ? 'border-accent1 bg-accent1/10 text-accent1' : 'border-accent1/50 text-text hover:bg-panel'"
            :aria-pressed="showSfxPanel"
            :title="t('sfx.buttonTitle')"
            @click="toggleSfxPanel"
          >
            <SampleIcon class="h-3.5 w-3.5 shrink-0" />
            {{ t('sfx.button') }}
          </button>
          <button type="button" class="flex items-center gap-1.5 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-medium text-text hover:bg-panel transition-all duration-200 active:scale-95" @click="onAddLaneClick">
            <PlusIcon class="h-3.5 w-3.5 shrink-0" />
            {{ t('editor.addTrack') }}
          </button>
        </div>
      </div>


      <!-- Work area: the timeline, with the AI arranger and the mixer docked above, beside or under it
           (drag a panel by its grip). The panels are teleported into these targets below. -->
      <div ref="workAreaEl" class="relative flex min-h-0 flex-1 gap-3">
        <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <div id="editor-dock-top" class="contents"></div>
          <!-- some clips play tracks that are in the library's trash: one click puts them back -->
          <div
            v-if="trashedSources.length"
            class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-status-queued/40 bg-status-queued/10 px-3 py-2 text-xs text-text"
            role="status"
          >
            <span class="min-w-0 flex-1">{{ t('editor.trashedSources', { n: trashedClipIds.size, names: trashedSources.map((x) => `«${x.title}»`).join(', ') }, trashedClipIds.size) }}</span>
            <span v-if="restoreError" class="text-status-failed" role="alert">{{ restoreError }}</span>
            <button
              type="button" class="shrink-0 rounded-md border border-status-queued/60 px-2.5 py-1 font-medium hover:bg-status-queued/15 disabled:opacity-50"
              :disabled="restoring" @click="restoreTrashed"
            >{{ t('editor.restoreFromTrash') }}</button>
          </div>
          <!-- Timeline Container -->
          <div 
            ref="timelineScrollEl"
            role="region" :aria-label="t('editor.timelineRegion')"
            class="min-h-[14rem] flex-1 overflow-x-auto rounded-xl border border-border/60 bg-gradient-to-b from-panel-2/80 to-panel-2 shadow-inner lg:overflow-auto"
            @wheel="onTimelineWheel"
            @pointerdown="onTimelinePointerDown"
          >
            <div class="min-w-max min-h-full flex flex-col relative">
              <!-- Sections: the parts of the song, above the bars they name -->
              <div class="flex border-b border-border/60 bg-panel/70 sticky top-0 z-20">
                <div class="w-56 shrink-0 border-r border-border/60 bg-panel-2/90 sticky left-0 z-30 flex items-center justify-between gap-2 px-2">
                  <span class="text-[10px] font-medium tracking-wide text-text-dim uppercase">{{ t('editor.sections') }}</span>
                  <span class="flex items-center gap-1">
                    <button
                      type="button" class="rounded border border-border px-1.5 text-[10px] leading-4 text-text-dim hover:text-text hover:border-accent1/60"
                      :title="t('editor.chartTitle')" :aria-label="t('editor.chartTitle')" @click="openChart"
                    >{{ t('editor.chartButton') }}</button>
                    <button
                      type="button" class="rounded border border-border px-1.5 text-xs leading-4 text-text-dim hover:text-text hover:border-accent1/60"
                      :title="t('editor.addSection')" :aria-label="t('editor.addSection')" @click="addSection"
                    >+</button>
                  </span>
                </div>
                <div class="relative h-7 flex-1 ml-3" :style="{ minWidth: timelineWidthPx + 'px' }">
                  <div
                    v-for="s in sections" :key="s.id"
                    class="absolute inset-y-0.5 flex items-center overflow-hidden rounded-sm border px-1.5"
                    :class="selectedSectionId === s.id ? 'border-accent1/70 bg-accent1/15 text-text' : 'border-border/70 bg-panel-2/60 text-text-dim hover:bg-panel-2'"
                    :style="{ left: s.startSec * store.project.pxPerSecond + 'px', width: ((s.endSec - s.startSec) * store.project.pxPerSecond - 2) + 'px' }"
                    :title="`${s.name} · ${Math.max(1, barAt(s.endSec) - barAt(s.startSec))} bars`"
                  >
                    <input
                      v-if="renamingSectionId === s.id"
                      v-model="sectionDraft" type="text" autofocus
                      class="w-full min-w-0 rounded bg-bg px-1 text-xs text-text outline-none"
                      @keydown.enter.prevent="commitRename" @keydown.esc.prevent="renamingSectionId = null" @blur="commitRename"
                    >
                    <button v-else type="button" class="w-full min-w-0 truncate text-left text-[11px] font-medium" @click="onSectionClick(s)" @dblclick="startRename(s)">{{ s.name }}</button>
                    <button
                      v-if="selectedSectionId === s.id" type="button" class="ms-1 shrink-0 text-xs font-semibold text-text-dim hover:text-text"
                      :aria-label="t('editor.muteSection')" :aria-pressed="store.project.lanes.every((l) => s.overrides?.[l.id]?.muted)"
                      :title="t('editor.muteSection')" @click.stop="toggleSectionMute(s)"
                    >M</button>
                    <button
                      v-if="selectedSectionId === s.id" type="button" class="ms-1 shrink-0 text-xs text-text-dim hover:text-text"
                      :aria-label="t('editor.duplicateSection')" :title="t('editor.duplicateSection')" @click.stop="duplicateSection(s)"
                    >⧉</button>
                    <button
                      v-if="selectedSectionId === s.id" type="button" class="ms-1 shrink-0 text-xs text-text-dim hover:text-status-failed"
                      :aria-label="t('editor.removeSection')" :title="t('editor.removeSection')" @click.stop="removeSection(s)"
                    >×</button>
                  </div>
                  <span v-if="!sections.length" class="absolute inset-y-0 left-1 flex items-center text-[11px] text-text-dim">{{ t('editor.noSections') }}</span>
                </div>
              </div>
              <!-- Timeline Ruler -->
              <div class="flex border-b border-border/60 bg-panel/60 backdrop-blur-md sticky top-7 z-20">
                <!-- Left empty corner (above track headers) -->
                <!-- the selected track's colours; with none selected the corner stays quiet (the hint is its tooltip) -->
                <div
                  class="w-56 shrink-0 border-r border-border/60 bg-panel-2/90 sticky left-0 z-30 flex items-center justify-center gap-1.5 px-2"
                  :title="selectedLane ? undefined : t('editor.selectTrackToPickColor')"
                >
                  <template v-if="selectedLane">
                    <button
                      v-for="c in TRACK_COLORS"
                      :key="c.id"
                      class="w-2.5 h-2.5 rounded-full transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent1 focus-visible:ring-offset-2 focus-visible:ring-offset-panel-2 hover:scale-125"
                      :class="selectedLane.colorId === c.id ? 'scale-125 ring-1 ring-white shadow-sm' : 'opacity-60 hover:opacity-100'"
                      :style="{ backgroundColor: c.baseHex, boxShadow: selectedLane.colorId === c.id ? `0 0 6px ${c.baseHex}80` : '' }"
                      :title="c.name"
                      :aria-label="c.name"
                      :aria-pressed="selectedLane.colorId === c.id"
                      @click="store.updateLaneColor(selectedLane!.id, c.id)"
                    ></button>
                  </template>
                </div>
                <!-- Ruler Area -->
                <div
                  class="relative h-6 flex-1 cursor-pointer ml-3 ruler"
                  :style="{ minWidth: timelineWidthPx + 'px' }"
                  @click="onRulerClick"
                >
                  <div
                    v-for="mark in rulerMarks"
                    :key="mark.t"
                    class="absolute top-0 bottom-0 border-l border-border/40 pl-1 text-[11px] tabular-nums text-text-dim"
                    :style="{ left: mark.t * store.project.pxPerSecond + 'px' }"
                  >
                    {{ mark.label }}<span v-if="mark.tempo" class="ms-1 rounded bg-accent1/15 px-1 text-[10px] text-accent1-text">♩={{ mark.tempo }}</span>
                  </div>
                  <div
                    v-if="store.project.loopRegion?.enabled"
                    class="absolute top-0 bottom-0 z-10 bg-status-done/20 group cursor-grab"
                    :style="{ 
                      left: store.project.loopRegion.start * store.project.pxPerSecond + 'px',
                      width: (store.project.loopRegion.end - store.project.loopRegion.start) * store.project.pxPerSecond + 'px'
                    }"
                    @pointerdown="onLoopPointerDown('move', $event)"
                  >
                    <!-- Drag handles -->
                    <div
                      class="absolute top-0 bottom-0 left-0 w-1.5 cursor-ew-resize bg-status-done/50 hover:bg-status-done focus-visible:bg-status-done focus-visible:outline-2 focus-visible:outline-white"
                      role="slider"
                      tabindex="0"
                      :aria-label="t('editor.loopStart')"
                      :aria-valuemin="0"
                      :aria-valuemax="Number(store.project.loopRegion.end.toFixed(2))"
                      :aria-valuenow="Number(store.project.loopRegion.start.toFixed(2))"
                      @keydown="onLoopKeydown('start', $event)"
                      @pointerdown="onLoopPointerDown('start', $event)"
                    ></div>
                    <div
                      class="absolute top-0 bottom-0 right-0 w-1.5 cursor-ew-resize bg-status-done/50 hover:bg-status-done focus-visible:bg-status-done focus-visible:outline-2 focus-visible:outline-white"
                      role="slider"
                      tabindex="0"
                      :aria-label="t('editor.loopEnd')"
                      :aria-valuemin="Number(store.project.loopRegion.start.toFixed(2))"
                      :aria-valuemax="Number(Math.max(store.totalDuration, store.project.loopRegion.end).toFixed(2))"
                      :aria-valuenow="Number(store.project.loopRegion.end.toFixed(2))"
                      @keydown="onLoopKeydown('end', $event)"
                      @pointerdown="onLoopPointerDown('end', $event)"
                    ></div>
                  </div>
                  <div
                    class="absolute top-0 bottom-0 z-20 w-[2px] bg-accent1 shadow-[0_0_8px_var(--color-accent1)] pointer-events-none"
                    role="slider" :aria-label="t('editor.playhead')" :aria-valuemin="0"
                    :aria-valuemax="Number(store.totalDuration.toFixed(2))" :aria-valuenow="Number(store.playheadSec.toFixed(2))"
                    :style="{ left: store.playheadSec * store.project.pxPerSecond + 'px' }"
                  >
                    <div class="absolute -top-1 -left-1.5 h-3.5 w-3.5 rounded-full bg-accent1 shadow-[0_0_12px_var(--color-accent1)]"></div>
                  </div>
                </div>
              </div>

              <TimelineLane
                v-for="(lane, idx) in store.project.lanes"
                :key="lane.id"
                :lane="lane"
                :selected="selectedLane?.id === lane.id"
                :px-per-second="store.project.pxPerSecond"
                :buffers="buffers"
                :snap-candidates="snapCandidates"
                :grid-step-sec="gridStepSec"
                :major-step-sec="Math.max(rulerStepSec, gridStepSec)"
                :grid-lines="gridLines"
                :snap-enabled="store.project.snapEnabled"
                :tool="tool"
                :height-px="laneHeight + (automationOpen ? 64 : 0)"
                :selected-clip-id="store.selectedClipId"
                :width-px="timelineWidthPx"
                :level="laneLevels[idx] ?? SILENT_LEVEL"
                :can-split="features.has('demucs') && splittableTrackId(lane) != null"
                :split="splits[lane.id] ?? null"
                @split-stems="splitLane(lane.id)"
                @cancel-split="cancelSplit(lane.id)"
                @update:settings="(v) => store.updateLaneSettings(lane.id, v, false)"
                @rename="(name) => store.renameLane(lane.id, name)"
                @move-clip="(p) => store.updateClip(p.clipId, { timelineStart: p.timelineStart })"
                @trim-clip="(p) => store.updateClip(p.clipId, { trimStart: p.trimStart, trimEnd: p.trimEnd, timelineStart: p.timelineStart })"
                @fade-clip="(p) => store.updateClip(p.clipId, { fadeInDuration: p.fadeInDuration, fadeOutDuration: p.fadeOutDuration })"
                @drag-end="store.commitSnapshot()"
                @drop-audio="(p) => onDropAudio(lane.id, p)"
                @drop-track="(p) => onDropTrack(lane.id, p)"
                :automation-open="automationOpen"
                @set-automation="(pts) => onSetAutomation(lane.id, pts)"
                @select-lane="store.selectedLaneId = lane.id"
                @select-clip="(id) => { store.selectedClipId = id; store.selectedLaneId = lane.id; }"
                @remove-clip="(id) => store.removeClip(id)"
                @cut-clip="onCutClip"
                @erase-clip="(p) => store.eraseClipRange(p.clipId, p.from, p.to)"
                @remove-lane="store.removeLane(lane.id)"
                @toggle-warp="(payload) => onToggleWarp(lane.id, payload)"
                @toggle-mute="(payload) => onToggleMute(lane.id, payload)"
                @toggle-solo="(payload) => onToggleSolo(lane.id, payload)"
                @update-color="(colorId) => store.updateLaneColor(lane.id, colorId)"
              />

              <!-- An empty project says what to do next, instead of showing only a ruler. -->
              <div
                v-if="totalClips === 0"
                class="mx-3 mt-3 rounded-xl border border-dashed border-border bg-panel/40 p-5 text-center"
              >
                <p class="text-sm font-medium text-text">{{ t('editor.emptyTitle') }}</p>
                <p class="mx-auto mt-1 max-w-md text-xs leading-5 text-text-dim">{{ t('editor.emptyText') }}</p>
                <div class="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button type="button" class="tg" @click="addEmptyLane">+ {{ t('editor.emptyAddTrack') }}</button>
                  <button type="button" class="tg" @click="toggleLibrary">{{ t('editor.emptyLibrary') }}</button>
                  <a :href="docsUrl" target="_blank" rel="noopener" class="text-xs text-accent1-text underline-offset-2 hover:underline">{{ t('editor.emptyDocs') }} →</a>
                </div>
              </div>

              <!-- Spacer to prevent the last track from touching the scrollbar -->
              <div class="h-8 shrink-0 w-full"></div>
            </div>
          </div>
          <div id="editor-dock-bottom" class="contents"></div>
          <p v-if="exportError" class="rounded-lg bg-status-failed/10 p-2 text-xs text-status-failed">{{ exportError }}</p>
          <p v-if="exportedOk" class="rounded-lg bg-panel-2 p-2 text-xs text-text-dim">{{ exportedKind === 'daw' ? t('editor.exportedForDaw') : t('editor.exportedAsNewTrack') }}</p>
        </div>
        <div v-show="rightDockUsed" id="editor-dock-right" class="flex min-h-0 w-[26rem] shrink-0 flex-col gap-3 overflow-y-auto"></div>

        <!-- The selected MIDI clip in the staff editor (the ABC model the score workspace uses) -->
        <Teleport to="body">
          <div
            v-if="scoreOpen" class="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            role="dialog" aria-modal="true" :aria-label="t('editor.scoreDialog')"
          >
            <div class="flex h-[86vh] w-[min(96vw,84rem)] flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-2xl">
              <div class="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
                <strong class="text-sm font-semibold text-text">{{ t('editor.scoreDialog') }} · {{ selectedMidiClip?.sourceLabel || t('editor.pianoRollUntitled') }}</strong>
                <div class="flex items-center gap-2">
                  <span v-if="scoreError" class="text-xs text-status-failed">{{ scoreError }}</span>
                  <button type="button" class="rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-text" @click="scoreOpen = false">{{ t('common.cancel') }}</button>
                  <button type="button" class="accent-gradient rounded-lg px-3 py-1 text-xs font-medium text-white" @click="applyScore">{{ t('editor.scoreApply') }}</button>
                </div>
              </div>
              <div class="min-h-0 flex-1 overflow-auto">
                <ScoreEditor v-model="scoreAbc" />
              </div>
            </div>
          </div>
        </Teleport>

        <!-- A pasted lead-sheet chart -->
        <Teleport to="body">
          <div
            v-if="chartOpen" class="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            role="dialog" aria-modal="true" :aria-label="t('editor.chartTitle')"
          >
            <div class="w-[min(94vw,40rem)] rounded-xl border border-border bg-panel shadow-2xl">
              <div class="flex items-center justify-between border-b border-border px-4 py-2">
                <strong class="text-sm font-semibold text-text">{{ t('editor.chartTitle') }}</strong>
                <button type="button" class="rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-text" @click="chartOpen = false">{{ t('common.cancel') }}</button>
              </div>
              <div class="space-y-3 p-4">
                <p class="text-xs leading-5 text-text-dim">{{ t('editor.chartHint') }}</p>
                <label class="flex items-center gap-2 text-xs text-text-dim">
                  {{ t('editor.chartBacking') }}
                  <select v-model="chartStyle" class="rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text">
                    <option v-for="style in CHART_STYLES" :key="style" :value="style">{{ t(`editor.chartStyles.${style}`) }}</option>
                  </select>
                </label>
                <textarea
                  v-model="chartText" rows="7" spellcheck="false"
                  class="w-full rounded-lg border border-border bg-panel-2 p-2 font-mono text-xs text-text outline-none focus:border-accent1"
                  placeholder="[A] | Fmaj7 Dm7 | Gm7 C7 | % |"
                />
                <p v-if="chartError" class="text-xs text-status-failed">{{ chartError }}</p>
                <div class="flex justify-end">
                  <button
                    type="button" class="accent-gradient rounded-lg px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
                    :disabled="chartBusy" @click="applyChart"
                  >{{ t('editor.chartCreate') }}</button>
                </div>
              </div>
            </div>
          </div>
        </Teleport>

        <!-- Tempo map: changes at bar boundaries -->
        <Teleport to="body">
          <div
            v-if="tempoOpen" class="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            role="dialog" aria-modal="true" :aria-label="t('editor.tempoMap')"
          >
            <div class="w-[min(94vw,34rem)] rounded-xl border border-border bg-panel shadow-2xl">
              <div class="flex items-center justify-between border-b border-border px-4 py-2">
                <strong class="text-sm font-semibold text-text">{{ t('editor.tempoMap') }}</strong>
                <button type="button" class="rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-text" @click="tempoOpen = false">{{ t('common.cancel') }}</button>
              </div>
              <div class="space-y-3 p-4">
                <p class="text-xs leading-5 text-text-dim">{{ t('editor.tempoMapHint') }}</p>
                <p v-if="tempoDraft.length === 0" class="text-xs text-text-dim">{{ t('editor.tempoMapEmpty') }}</p>
                <div v-for="(change, index) in tempoDraft" :key="index" class="flex items-center gap-2 text-xs text-text">
                  <span class="text-text-dim">{{ t('editor.tempoMapBar') }}</span>
                  <input type="number" min="1" v-model.number="change.bar" class="w-16 rounded-md border border-border bg-panel-2 px-2 py-1 text-text" />
                  <span class="text-text-dim">♩=</span>
                  <input type="number" min="20" max="999" v-model.number="change.bpm" class="w-20 rounded-md border border-border bg-panel-2 px-2 py-1 text-text" />
                  <span class="text-text-dim">{{ t('editor.tempoMapBpm') }}</span>
                  <label class="flex items-center gap-1 text-[11px] text-text-dim" :title="t('editor.tempoRampTitle')">
                    <input type="checkbox" v-model="change.ramp" /> {{ t('editor.tempoRamp') }}
                  </label>
                  <button type="button" class="ms-auto rounded px-1.5 text-text-dim hover:text-text" :aria-label="t('common.remove')" @click="removeTempoChange(index)">✕</button>
                </div>
                <label class="flex items-start gap-2 text-xs leading-5 text-text">
                  <input type="checkbox" v-model="tempoRetime" class="mt-0.5" />
                  <span>{{ t('editor.tempoRetime') }}<span class="block text-[11px] text-text-dim">{{ t('editor.tempoRetimeHint') }}</span></span>
                </label>
                <div class="flex justify-between gap-2">
                  <button type="button" class="rounded-md border border-border px-2 py-1 text-xs text-text hover:bg-panel-2" @click="addTempoChange">{{ t('editor.tempoMapAdd') }}</button>
                  <button type="button" class="accent-gradient rounded-md px-3 py-1 text-xs font-medium text-white" @click="applyTempoMap">{{ t('editor.tempoMapApply') }}</button>
                </div>
              </div>
            </div>
          </div>
        </Teleport>

        <!-- The piano roll of the selected MIDI clip -->
        <div v-if="pianoRollOpen && selectedMidiClip" class="fixed bottom-4 left-1/2 z-40 w-[min(62rem,92vw)] -translate-x-1/2 shadow-2xl">
          <MidiNoteEditor :clip="selectedMidiClip" :bpm="store.project.bpm || 120" :playhead="() => store.playheadSec" @close="pianoRollOpen = false" @apply="applyMidiNotes" @instrument="applyMidiInstrument" @transpose="transposeSelectedMidi" />
        </div>

        <!-- Drop zones while a panel is dragged by its grip -->
        <div v-if="draggingPanel" class="pointer-events-none absolute inset-0 z-40" aria-hidden="true">
          <div
            v-for="z in DROP_ZONES"
            :key="z.side"
            class="absolute flex items-center justify-center rounded-xl border-2 border-dashed text-sm font-medium transition-colors"
            :class="dropSide === z.side ? 'border-accent1 bg-accent1/15 text-text' : 'border-border/70 bg-bg/50 text-text-dim'"
            :style="z.style"
          >
            {{ t(`editor.dock.${z.side}`) }}
          </div>
        </div>
      </div>

      <Teleport v-if="aiPanelMounted" defer :to="`#editor-dock-${placeOf('ai')}`">
        <AiPartPanel v-show="showAiPanel" :dock="placeOf('ai')" :buffers="buffers" @play-from="playFrom" @close="showAiPanel = false" @guide="showArrangerGuide = true">
          <template #handle>
            <DockHandle :side="docks.ai" :label="t('editor.dock.moveArranger')" @move="(side) => (docks.ai = side)" @drag-start="(e) => onDockDragStart('ai', e)" />
          </template>
        </AiPartPanel>
      </Teleport>
      <Teleport v-if="sfxPanelMounted" defer :to="`#editor-dock-${placeOf('sfx')}`">
        <SfxPanel v-show="showSfxPanel" :dock="placeOf('sfx')" :buffers="buffers" @play-from="playFrom" @close="showSfxPanel = false">
          <template #handle>
            <DockHandle :side="docks.sfx" :label="t('editor.dock.moveSfx')" @move="(side) => (docks.sfx = side)" @drag-start="(e) => onDockDragStart('sfx', e)" />
          </template>
        </SfxPanel>
      </Teleport>
      <Teleport defer :to="`#editor-dock-${placeOf('mixer')}`">
        <!-- Channel Strip Panel: the mixer with its effects -->
        <div
          v-show="mixerOpen"
          class="flex w-full gap-2 rounded-lg border border-border/60 bg-panel/70 p-3 shadow-sm backdrop-blur-md"
          :class="placeOf('mixer') === 'right' ? 'shrink-0 flex-col' : 'items-start overflow-x-hidden lg:max-h-[42svh] lg:min-h-[7rem] lg:overflow-y-auto'"
        >
          <DockHandle class="self-start" :side="docks.mixer" :label="t('editor.dock.moveMixer')" @move="(side) => (docks.mixer = side)" @drag-start="(e) => onDockDragStart('mixer', e)" />
          <div class="flex min-w-0 flex-1 gap-4" :class="placeOf('mixer') === 'right' ? 'flex-col' : 'items-start'">
            <!-- Left sidebar (Channel Strip) -->
            <div class="flex-1 min-w-0 flex flex-col gap-2">
              <!-- Presets: a chain saved once, applied to the channel that is selected -->
              <div v-if="selectedLane" class="flex min-w-0 items-center gap-1.5">
                <select
                  :value="presetId" class="min-w-0 flex-1 rounded-lg border border-border bg-panel-2 px-2 py-1 text-xs text-text"
                  :aria-label="t('editor.presets')" @change="presetId = ($event.target as HTMLSelectElement).value; applyPreset(presetId)"
                >
                  <option value="">{{ t('editor.presets') }}</option>
                  <option v-for="p in presets" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
                <button type="button" class="shrink-0 rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-text" :title="t('editor.savePreset')" @click="saveCurrentAsPreset">{{ t('editor.savePreset') }}</button>
                <button
                  type="button" class="tg shrink-0" :aria-pressed="sectionMix" :disabled="!selectedSectionId"
                  :title="t('editor.sectionMixHint')" @click="sectionMix = !sectionMix"
                >{{ t('editor.sectionMix') }}</button>
                <button
                  v-if="presetId && !presets.find((p) => p.id === presetId)?.builtIn" type="button"
                  class="shrink-0 rounded-lg border border-border px-2 py-1 text-xs text-text-dim hover:text-status-failed"
                  :aria-label="t('editor.deletePreset')" @click="deletePreset(presetId)"
                >×</button>
              </div>
              <ChannelStrip
                v-if="selectedLane"
                :model-value="selectedLane.settings"
                :label="(selectedLane?.name || '') + ' ' + t('editor.settings')"
                show-pan-mute-solo
                show-meter
                :level="selectedLaneLevel.peak || 0"
                :clipping="selectedLaneLevel.clipping || false"
                @update:model-value="onLaneVolumeChange"
                @commit="store.commitSnapshot()"
                @reset="store.updateLaneSettings(selectedLane!.id, defaultChannelSettings())"
              />
              <div v-else class="flex h-24 items-center justify-center rounded-xl border border-border/50 bg-panel-2/30 p-4 text-xs text-text-dim text-center w-full">
                {{ t('editor.selectTrackToEdit') }}
              </div>
            </div>
      
            <!-- Master Channel -->
            <div class="flex-1 min-w-0">
              <ChannelStrip
                :model-value="masterAsChannel"
                :label="t('editor.master')"
                @update:model-value="(v) => (masterAsChannel = v)"
                @commit="store.commitSnapshot()"
                @reset="store.updateMasterSettings(defaultMasterSettings())"
              />
            </div>
          </div>
        </div>
      </Teleport>
    </template>

    <LibraryPicker v-if="pickerOpenForNewLane" @pick="onPickForNewLane" @close="pickerOpenForNewLane = false" />
    <EditorHelpModal
      :show="showHelpModal"
      @close="showHelpModal = false"
      @open-guide="showHelpModal = false; showArrangerGuide = true"
      @open-hotkeys="showHelpModal = false; showHotkeys = true"
    />
    <EditorHotkeysModal :show="showHotkeys" @close="showHotkeys = false" />
    <AiArrangerGuide :open="showArrangerGuide" @close="showArrangerGuide = false" />

    <!-- Diagnostics: what the project holds, and what the audio thread is doing -->
    <aside
      v-if="diagOpen"
      class="fixed bottom-4 right-4 top-24 z-40 flex w-72 flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-xl"
      role="dialog" :aria-label="t('editor.diagnostics')"
    >
      <div class="flex items-center justify-between border-b border-border px-3 py-2">
        <span class="text-xs font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.diagnostics') }}</span>
        <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="diagOpen = false">✕</button>
      </div>
      <dl class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2 text-xs">
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagState') }}</dt><dd class="font-mono text-text">{{ diag.state }}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagRate') }}</dt><dd class="font-mono text-text">{{ diag.sampleRate }} Hz</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagLatency') }}</dt><dd class="font-mono text-text">{{ diag.baseLatencyMs }} ms</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagLanes') }}</dt><dd class="font-mono text-text">{{ diag.lanes }}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagClips') }}</dt><dd class="font-mono text-text">{{ diag.clips }}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagNotes') }}</dt><dd class="font-mono text-text">{{ diag.midiNotes }}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagSections') }}</dt><dd class="font-mono text-text">{{ diag.sections }}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagDuration') }}</dt><dd class="font-mono text-text">{{ diag.seconds }} s</dd></div>
        <div v-if="diag.lastRender" class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagLastRender') }}</dt><dd class="font-mono text-text">{{ diag.lastRender.ms }} ms · {{ diag.lastRender.format }}{{ diag.lastRender.reused ? ' · ' + t('editor.diagReused') : '' }}</dd></div>
        <div class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagDecoded') }}</dt><dd class="font-mono text-text">{{ diag.decodedMb }} MB · {{ diag.decodedSeconds }} s · {{ diag.decodedBuffers }}</dd></div>
        <div v-if="diag.heapMb !== null" class="flex justify-between gap-2"><dt class="text-text-dim">{{ t('editor.diagHeap') }}</dt><dd class="font-mono text-text">{{ diag.heapMb }} / {{ diag.heapLimitMb }} MB</dd></div>
        <p v-if="diag.decodedMb > 512" class="mt-2 rounded-md border border-status-queued/50 bg-status-queued/10 px-2 py-1.5 text-[11px] leading-4 text-text">{{ t('editor.diagDecodedWarn', { mb: diag.decodedMb }) }}</p>
      </dl>
    </aside>
    <RollView v-if="rollOpen" @close="rollOpen = false" />
    <RecordPanel
      v-if="recordOpen"
      :lanes="store.project.lanes.map((l) => ({ id: l.id, name: l.name }))"
      :default-lane-id="store.selectedLaneId"
      :playhead="() => store.playheadSec"
      :start-playback="() => { if (!store.playing) void play() }"
      :take-name="takeName"
      @close="recordOpen = false"
      @take="onTakeRecorded"
    />
    <!-- The theory drawer: the project's analysis, the circle of fifths and Identify -->
    <TheoryDrawer
      v-if="theoryOpen"
      :project="store.project"
      :analysis="theory"
      :loading="theoryLoading"
      :error="theoryError"
      @close="theoryOpen = false"
      @refresh="refreshTheory"
    />

    <!-- The library drawer: a rack on the right, one click to place a track on a lane -->
    <aside
      v-if="libraryOpen"
      class="fixed bottom-4 right-4 top-24 z-40 flex w-80 flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-xl"
      role="dialog" :aria-label="t('editor.library')"
    >
      <div class="flex items-center justify-between border-b border-border px-3 py-2">
        <span class="text-xs font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.library') }}</span>
        <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="libraryOpen = false">✕</button>
      </div>
      <p class="px-3 py-2 text-[11px] leading-4 text-text-dim">{{ t('editor.libraryHint') }}</p>
      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <p v-if="libraryLoading" class="px-2 py-3 text-xs text-text-dim">{{ t('common.loading') }}</p>
        <button
          v-for="track in libraryTracks" :key="track.id" type="button"
          class="mb-1 flex w-full items-center gap-2 rounded-md border border-border/70 bg-panel-2/60 px-2 py-2 text-left hover:border-accent1/60"
          :title="track.title" draggable="true"
          @dragstart="($event.dataTransfer as DataTransfer).setData('application/x-acryldaw-track', JSON.stringify(track))"
          @click="addLibraryTrack(track)"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-xs font-medium text-text">{{ track.title }}</span>
            <span class="block text-[11px] text-text-dim">{{ track.duration_ms ? Math.round(track.duration_ms / 1000) + ' s' : track.model }}</span>
          </span>
          <span class="shrink-0 text-[11px] text-accent1-text">+ lane</span>
        </button>
        <p v-if="!libraryLoading && !libraryTracks.length" class="px-2 py-3 text-xs text-text-dim">{{ t('editor.libraryEmpty') }}</p>
      </div>
    </aside>
  </div>
</template>
