<script setup lang="ts">
/**
 * Sheet: a MusicXML viewer and piano player. A score-partwise file is drawn as staff notation with its chord symbols
 * and section marks (abcjs), and Play sounds it on the sampled Salamander piano — with a cursor and a highlight that
 * follow the music — or on the plain synth. "Open in the editor" puts the notes on a piano lane.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { createProject } from '../../api/projects'
import { getSharedAudioCtx } from '../../composables/audioPlayback'
import { defaultChannelSettings, defaultMasterSettings } from '../../audio/mixerEngine'
import { loadPianoSamples } from '../../audio/sampledPiano'
import { playSampledPianoNotes } from '../../audio/sampledPianoPlayback'
import { playPianoNotes, type PianoPlayback } from '../../audio/pianoSynth'
import { scoreToAbc } from '../../audio/score/write'
import type { TimelineProject } from '../../audio/timelineTypes'
import { parseMusicXml, type ParsedMusicXml } from '../../utils/musicxmlImport'
import { musicXmlToScore } from '../../utils/musicxmlScore'
import { musicXmlFromMxl } from '../../utils/mxl'
import { sectionLabels, sheetNotes, sheetTotalSec } from '../../utils/sheetMusicXml'
import { TRACK_COLORS } from '../../utils/trackColors'

const { t } = useI18n()
const router = useRouter()

const fileInput = ref<HTMLInputElement | null>(null)
const sheetEl = ref<HTMLDivElement | null>(null)
const sheetWrap = ref<HTMLDivElement | null>(null)
const fileName = ref('')
const parsed = ref<ParsedMusicXml | null>(null)
const abc = ref('')
const error = ref('')
const loading = ref(false)
const dropping = ref(false)
const opening = ref(false)

const tempoPct = ref(100)
const elapsed = ref(0)
const playing = ref(false)
const loadingPiano = ref(false)
const sound = ref<'piano' | 'synth'>('piano')

const totalSec = computed(() => (parsed.value ? sheetTotalSec(parsed.value, tempoPct.value / 100) : 0))
const sections = computed(() => (parsed.value ? sectionLabels(parsed.value) : []))
const elapsedLabel = computed(() => clock(elapsed.value))
const totalLabel = computed(() => clock(totalSec.value))

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// ---- abcjs: drawing, timing and the cursor ----
interface SheetTiming {
  milliseconds: number
  left?: number
  top?: number
  height?: number
  elements?: HTMLElement[][]
  measureStart?: boolean
  measureNumber?: number
}
let abcjs: typeof import('abcjs') | null = null
let visual: unknown = null
let timings: SheetTiming[] = []
let highlighted: HTMLElement[] = []
let cursorEl: HTMLDivElement | null = null
let renderTimer: ReturnType<typeof setTimeout> | null = null
let ro: ResizeObserver | null = null

/** Drop the empty Ins voice from the ABC (its header, its body blocks) and the voice names off the staff. */
function withoutVoice(source: string, voice: string): string {
  const out: string[] = []
  let skip = false
  for (const line of source.split('\n')) {
    if (/^V:/i.test(line)) {
      const target = new RegExp(`^V:\\s*${voice}\\b`, 'i').test(line)
      if (target) {
        // a declaration line (`V: Ins clef=...`) is dropped alone; a body block (`V: Ins`) also skips its lines
        if (!/clef=/.test(line)) skip = true
        continue
      }
      skip = false
      out.push(line.replace(/\s+(?:s?nm|name)="[^"]*"/g, ''))
      continue
    }
    // a comment line (the section marks) always ends a skipped block
    if (/^\s*%/.test(line)) { skip = false; out.push(line); continue }
    if (!skip) out.push(line)
  }
  return out.join('\n')
}

/** Put a rehearsal mark above the first bar of its section as an ABC annotation (`"^Intro"`). */
function annotateSections(source: string, labels: string[]): string {
  if (labels.length === 0) return source
  const lines = source.split('\n')
  let nextLabel = 0
  for (let i = 0; i < lines.length && nextLabel < labels.length; i += 1) {
    if (!lines[i]!.trimStart().startsWith('% ')) continue
    let j = i + 1
    while (j < lines.length && !/^V:\s*Vocal\b/i.test(lines[j]!)) j += 1
    if (j >= lines.length) break
    // the vocal block: V: Vocal, maybe an M: line, then the music
    let k = j + 1
    if (k < lines.length && lines[k]!.trimStart().startsWith('M:')) k += 1
    const label = labels[nextLabel]!.replace(/["\r\n]/g, "'")
    if (k < lines.length) lines[k] = `"^${label}"` + lines[k]
    nextLabel += 1
    i = k
  }
  return lines.join('\n')
}

async function renderSheet(): Promise<void> {
  const el = sheetEl.value
  if (!el || abc.value === '') return
  if (!abcjs) abcjs = (await import('abcjs')).default as unknown as typeof import('abcjs')
  const width = Math.max(360, Math.round((sheetWrap.value?.clientWidth ?? 860) - 36))
  try {
    el.innerHTML = ''
    const tunes = (await Promise.resolve(abcjs.renderAbc(el, abc.value.replace(/\r/g, '').replace(/\n[ \t]*(?=\n)/g, ''), {
      add_classes: true,
      foregroundColor: '#1b2030',
      selectionColor: '#c2410c',
      staffwidth: width,
      paddingtop: 16,
      paddingbottom: 16,
      paddingleft: 4,
      paddingright: 4,
      wrap: { preferredMeasuresPerLine: 4, minSpacing: 1.6, maxSpacing: 2.8 },
      clickListener: (elem: unknown) => onNoteClick(elem as { currentTrackMilliseconds?: number }),
    }))) as unknown as unknown[]
    visual = tunes?.[0] ?? null
    buildTimings()
    attachCursor(el)
    highlightAt(elapsed.value * 1000)
  } catch (e) {
    error.value = (e instanceof Error ? e.message : String(e)) || t('sheet.readFailed')
  }
}

function buildTimings(): void {
  timings = []
  if (!abcjs || visual === null) return
  try {
    const qpm = Math.max(20, (parsed.value?.tempo ?? 120) * (tempoPct.value / 100))
    const runner = new abcjs.TimingCallbacks(visual as never, { qpm })
    timings = ((runner as unknown as { noteTimings?: SheetTiming[] }).noteTimings ?? []) as SheetTiming[]
  } catch {
    timings = []
  }
}

function attachCursor(el: HTMLElement): void {
  cursorEl = document.createElement('div')
  cursorEl.className = 'sheet-cursor'
  cursorEl.style.cssText = 'position:absolute;width:3px;border-radius:2px;background:#d9531e;pointer-events:none;display:none;z-index:4;box-shadow:0 0 6px rgba(217,83,30,.45)'
  el.appendChild(cursorEl)
  drawMeasureNumbers(el)
}

let labelEls: HTMLElement[] = []
/** The measure number at the start of each system, the way a printed score numbers its lines. */
function drawMeasureNumbers(el: HTMLElement): void {
  for (const n of labelEls) n.remove()
  labelEls = []
  let lastTop = Number.NaN
  for (const t of timings) {
    if (t.measureStart !== true || t.top === undefined || t.left === undefined) continue
    if (!Number.isNaN(lastTop) && Math.abs(t.top - lastTop) < 2) continue
    lastTop = t.top
    const label = document.createElement('div')
    label.textContent = String((t.measureNumber ?? 0) + 1)
    label.style.cssText = 'position:absolute;left:2px;top:' + Math.max(0, t.top - 2) + 'px;font:11px/1.2 ui-sans-serif,system-ui;color:#6b7280;pointer-events:none'
    el.appendChild(label)
    labelEls.push(label)
  }
}

function highlightAt(ms: number): void {
  for (const node of highlighted) node.classList.remove('sheet-note-on')
  highlighted = []
  if (cursorEl !== null) cursorEl.style.display = 'none'
  if (timings.length === 0) return
  let lo = 0
  let hi = timings.length - 1
  let idx = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (timings[mid]!.milliseconds <= ms) { idx = mid; lo = mid + 1 } else hi = mid - 1
  }
  // an ANSI line
  if (idx < 0) return
  const now = timings[idx]!.milliseconds
  let first = idx
  while (first > 0 && timings[first - 1]!.milliseconds === now) first -= 1
  for (let i = first; i <= idx; i += 1) {
    const time = timings[i]!
    for (const group of time.elements ?? []) for (const node of group) { node.classList.add('sheet-note-on'); highlighted.push(node) }
    if (cursorEl !== null && time.left !== undefined && time.top !== undefined) {
      cursorEl.style.display = 'block'
      cursorEl.style.left = `${time.left}px`
      cursorEl.style.top = `${time.top}px`
      cursorEl.style.height = `${time.height ?? 40}px`
    }
  }
  const wrap = sheetWrap.value
  const time = timings[idx]!
  if (wrap !== null && time.top !== undefined) {
    if (time.top < wrap.scrollTop + 40 || time.top > wrap.scrollTop + wrap.clientHeight - 80) {
      wrap.scrollTop = Math.max(0, time.top - wrap.clientHeight / 3)
    }
  }
}

function onNoteClick(elem: { currentTrackMilliseconds?: number }): void {
  const ms = Number(elem?.currentTrackMilliseconds)
  if (!Number.isFinite(ms)) return
  seekTo(ms / 1000)
}

// ---- opening a file ----
function scheduleRender(): void {
  if (renderTimer !== null) clearTimeout(renderTimer)
  renderTimer = setTimeout(() => void renderSheet(), 180)
}

async function readFile(file: File): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const buffer = await file.arrayBuffer()
    const head = new Uint8Array(buffer.slice(0, 4))
    const isZip = head[0] === 0x50 && head[1] === 0x4b
    const text = isZip ? await musicXmlFromMxl(buffer) : new TextDecoder().decode(buffer)
    await loadXml(text, file.name)
  } catch (e) {
    parsed.value = null
    abc.value = ''
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

async function loadXml(text: string, name: string): Promise<void> {
  stop()
  const p = parseMusicXml(text)
  const built = musicXmlToScore(text)
  let source = scoreToAbc(built.score).replace(/^Q:.*\n/m, '')
  // the tempo is shown in the page, so the sheet needs no Q: mark over the first bar
  if (built.score.voices.ins.length === 0) source = withoutVoice(source, 'Ins')
  source = annotateSections(source, p.sections.map((section) => section.name))
  parsed.value = p
  abc.value = source
  fileName.value = name
  tempoPct.value = 100
  elapsed.value = 0
  error.value = ''
  await nextTick()
  await renderSheet()
}

function onFileInput(event: Event): void {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) void readFile(file)
}
function onDrop(event: DragEvent): void {
  dropping.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) void readFile(file)
}

// ---- playing ----
let playback: PianoPlayback | null = null
let raf = 0

function stop(): void {
  if (playback !== null) { playback.stop(); playback = null }
  if (raf !== 0) { cancelAnimationFrame(raf); raf = 0 }
  playing.value = false
}

function tick(): void {
  if (!playing.value) return
  const ctx = getSharedAudioCtx()
  const start = playback?.startedAt ?? ctx.currentTime
  elapsed.value = Math.max(0, Math.min(totalSec.value || Infinity, ctx.currentTime - start))
  highlightAt(elapsed.value * 1000)
  raf = requestAnimationFrame(tick)
}

async function play(fromSec = elapsed.value): Promise<void> {
  if (!parsed.value) return
  stop()
  if (sound.value === 'piano') {
    loadingPiano.value = true
    try { await loadPianoSamples() } finally { loadingPiano.value = false }
  }
  const notes = sheetNotes(parsed.value, tempoPct.value / 100)
  if (fromSec >= totalSec.value - 0.05) fromSec = 0
  playing.value = true
  const startAt = getSharedAudioCtx().currentTime + 0.1
  const onEnded = (): void => { playing.value = false; elapsed.value = totalSec.value; if (raf !== 0) { cancelAnimationFrame(raf); raf = 0 } }
  playback = sound.value === 'piano'
    ? playSampledPianoNotes(notes, fromSec, onEnded, startAt)
    : playPianoNotes(notes, fromSec, onEnded, startAt)
  raf = requestAnimationFrame(tick)
}

function seekTo(seconds: number): void {
  const to = Math.max(0, Math.min(totalSec.value, seconds))
  if (playing.value) void play(to)
  else { elapsed.value = to; highlightAt(to * 1000) }
}

function restart(): void {
  stop()
  elapsed.value = 0
  highlightAt(0)
}

// ---- open in the editor ----
async function openInEditor(): Promise<void> {
  if (!parsed.value || opening.value) return
  stop()
  opening.value = true
  try {
    const p = parsed.value
    const endSec = sheetTotalSec(p)
    const notes = sheetNotes(p)
    const lane = {
      id: crypto.randomUUID(),
      name: 'Piano',
      clips: [{
        id: crypto.randomUUID(), type: 'midi' as const, sourceLabel: p.title ?? 'Sheet', timelineStart: 0, trimStart: 0, trimEnd: endSec,
        fadeInDuration: 0, fadeOutDuration: 0, instrument: 'piano' as const, notes,
      }],
      settings: defaultChannelSettings(),
      colorId: TRACK_COLORS[0]!.id,
    }
    const barSec = (60 / (p.tempo || 120)) * 4
    const project: TimelineProject = {
      version: 1, lanes: [lane], master: defaultMasterSettings(), pxPerSecond: 60, bpm: p.tempo || 120, snapEnabled: true,
      ...(p.sections.length > 0
        ? { sections: p.sections.map((section, index) => ({
          id: crypto.randomUUID(), name: section.name,
          startSec: section.bar * barSec,
          endSec: (p.sections[index + 1]?.bar ?? p.bars) * barSec,
        })) }
        : {}),
    }
    const created = await createProject(p.title ?? fileName.value.replace(/\.(musicxml|xml|mxl)$/i, ''), project)
    await router.push(`/editor/${created.id}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    opening.value = false
  }
}

watch(tempoPct, () => {
  if (playing.value) stop()
  elapsed.value = 0
  buildTimings()
  highlightAt(0)
})
watch(sound, () => { if (playing.value) stop() })
watch(abc, scheduleRender)

onMounted(() => {
  if (sheetWrap.value) {
    ro = new ResizeObserver(scheduleRender)
    ro.observe(sheetWrap.value)
  }
})
onBeforeUnmount(() => {
  stop()
  ro?.disconnect()
  if (renderTimer !== null) clearTimeout(renderTimer)
})
</script>

<template>
  <div class="space-y-5">
    <header>
      <h1 class="text-2xl font-semibold text-text">{{ t('sheet.title') }}</h1>
      <p class="mt-1 max-w-4xl text-sm leading-6 text-text-dim">{{ t('sheet.subtitle') }}</p>
    </header>

    <section
      class="rounded-xl border border-dashed p-4 transition-colors"
      :class="dropping ? 'border-accent1 bg-accent1/5' : 'border-border bg-panel'"
      @dragover.prevent="dropping = true"
      @dragleave.prevent="dropping = false"
      @drop.prevent="onDrop"
    >
      <div class="flex flex-wrap items-center gap-3">
        <input ref="fileInput" type="file" accept=".musicxml,.xml,.mxl" class="hidden" :aria-label="t('sheet.open')" @change="onFileInput" />
        <button
          type="button" class="accent-gradient rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-opacity disabled:opacity-50"
          :disabled="loading" @click="fileInput?.click()"
        >{{ loading ? t('sheet.reading') : t('sheet.open') }}</button>
        <span class="text-xs text-text-dim">{{ t('sheet.dropHint') }}</span>
        <span v-if="fileName" class="ms-auto max-w-[50%] truncate text-xs text-text-dim" :title="fileName">{{ fileName }}</span>
      </div>
      <p v-if="error" class="mt-2 text-xs text-status-failed">{{ error }}</p>
    </section>

    <template v-if="parsed">
      <section class="rounded-xl border border-border bg-panel p-4">
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 class="text-lg font-semibold text-text">{{ parsed.title || fileName }}</h2>
          <span class="text-xs text-text-dim">{{ t('sheet.meta', { tempo: parsed.tempo, key: parsed.key, bars: parsed.bars, notes: parsed.notes.length }) }}</span>
        </div>
        <p v-if="sections.length > 0" class="mt-1 text-[11px] leading-5 text-text-dim">
          <span v-for="(section, i) in sections" :key="i" class="me-3 whitespace-nowrap">{{ section.name }} · {{ t('sheet.barN', { n: section.bar }) }}</span>
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button" class="rounded-lg border border-accent1 px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-accent1/10 disabled:opacity-40"
            @click="playing ? stop() : void play()"
          >{{ playing ? t('sheet.stop') : t('sheet.play') }}</button>
          <button type="button" class="rounded-lg border border-border px-2.5 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text" @click="restart">{{ t('sheet.restart') }}</button>
          <label class="flex items-center gap-2 text-xs text-text-dim">
            {{ t('sheet.tempo') }}
            <input v-model.number="tempoPct" type="range" min="50" max="150" step="5" class="w-28 accent-accent1" :aria-label="t('sheet.tempo')" />
            <span class="tabular-nums text-text">{{ tempoPct }}%</span>
          </label>
          <span class="flex items-center gap-1 text-xs text-text-dim">
            {{ t('harmony.sound') }}
            <button type="button" class="rounded-md border px-2 py-0.5 text-xs" :class="sound === 'piano' ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'" :aria-pressed="sound === 'piano'" @click="sound = 'piano'">{{ t('harmony.soundPiano') }}</button>
            <button type="button" class="rounded-md border px-2 py-0.5 text-xs" :class="sound === 'synth' ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'" :aria-pressed="sound === 'synth'" @click="sound = 'synth'">{{ t('harmony.soundSynth') }}</button>
          </span>
          <span v-if="loadingPiano" class="text-[11px] text-text-dim">{{ t('sheet.loadingPiano') }}</span>
          <span class="tabular-nums text-xs text-text-dim">{{ elapsedLabel }} / {{ totalLabel }}</span>
          <button
            type="button" class="ms-auto rounded-lg border border-border px-2.5 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text disabled:opacity-40"
            :disabled="opening" @click="openInEditor"
          >{{ t('sheet.openEditor') }}</button>
        </div>
      </section>

      <section ref="sheetWrap" class="relative overflow-auto rounded-xl border border-border p-4" style="max-height: 72vh; background: #f7f3e8">
        <div ref="sheetEl" class="relative min-h-[160px]"></div>
      </section>
    </template>

    <p v-else class="text-xs text-text-dim">{{ t('sheet.dropHint') }}</p>
  </div>
</template>

<style>
.sheet-note-on path, .sheet-note-on rect, .sheet-note-on ellipse, .sheet-note-on circle, .sheet-note-on polygon { fill: #c2410c !important; stroke: #c2410c !important; }
.sheet-note-on text { fill: #c2410c !important; }
</style>
