<script setup lang="ts">
import { ref, computed } from 'vue'
import { clampAutomation, type AutomationPoint } from '../../audio/automation'
import { useI18n } from 'vue-i18n'
import type { ChannelSettings } from '../../audio/mixerEngine'
import { clipBuffer } from '../../audio/timelineTypes'
import type { Clip, EditorTool, TimelineLane } from '../../audio/timelineTypes'
import TimelineClip from './TimelineClip.vue'
import SplitStemsIcon from '../shared/icons/SplitStemsIcon.vue'
import UploadIcon from '../shared/icons/UploadIcon.vue'
import { TRACK_COLORS } from '../../utils/trackColors'

const props = defineProps<{
  lane: TimelineLane
  selected: boolean
  pxPerSecond: number
  buffers: Map<string, AudioBuffer>
  snapCandidates: number[]
  gridStepSec: number
  /** Bar and beat lines from the tempo map (when given, the grid is drawn line by line instead of a CSS pattern). */
  gridLines?: { t: number; major: boolean }[]
  /** Step of the labelled ruler marks: those grid lines are drawn stronger. */
  majorStepSec: number
  snapEnabled: boolean
  tool: EditorTool
  /** Track height in px (the editor's vertical zoom). */
  heightPx: number
  selectedClipId: string | null
  widthPx: number
  level: { peak: number; clipping: boolean; peakL: number; peakR: number }
  /** The lane plays one whole library track, so it can be split into stems. */
  canSplit?: boolean
  /** A split in progress or failed (EditorPage polls Demucs). */
  split?: { status: 'queued' | 'running' | 'failed'; error: string | null } | null
  /** Show the volume automation strip under the clips. */
  automationOpen?: boolean
}>()

const theme = computed(() => TRACK_COLORS.find(c => c.id === props.lane.colorId) || TRACK_COLORS[0])

const emit = defineEmits<{
  'update:settings': [settings: ChannelSettings]
  rename: [name: string]
  moveClip: [payload: { clipId: string; timelineStart: number }]
  trimClip: [payload: { clipId: string; trimStart: number; trimEnd: number; timelineStart: number }]
  fadeClip: [payload: { clipId: string; fadeInDuration?: number; fadeOutDuration?: number }]
  toggleWarp: [payload: { clipId: string; enabled: boolean }]
  toggleMute: [payload: { clipId: string; enabled: boolean }]
  toggleSolo: [payload: { clipId: string; enabled: boolean }]
  updateColor: [colorId: string]
  dragEnd: []
  selectClip: [clipId: string]
  removeClip: [clipId: string]
  cutClip: [payload: { clipId: string; time: number }]
  eraseClip: [payload: { clipId: string; from: number; to: number }]
  removeLane: []
  dropAudio: [payload: { file: File; timelineStart: number }]
  dropTrack: [payload: { track: { id: number; title: string; audio_url: string; duration_ms: number | null }; timelineStart: number }]
  setAutomation: [points: AutomationPoint[]]
  selectLane: []
  splitStems: []
  cancelSplit: []
}>()

const { t } = useI18n()

const isDragOver = ref(false)

function onDrop(e: DragEvent) {
  isDragOver.value = false
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = Math.max(0, e.clientX - rect.left)
  const timelineStart = Math.max(0, x / props.pxPerSecond)
  // A track dragged from the editor's library drawer: dropped on the bar under the pointer.
  const dragged = e.dataTransfer?.getData('application/x-acryldaw-track')
  if (dragged) {
    try {
      const track = JSON.parse(dragged) as { id: number; title: string; audio_url: string; duration_ms: number | null }
      emit('dropTrack', { track, timelineStart })
    } catch {
      // not ours; ignore
    }
    return
  }
  const file = e.dataTransfer?.files?.[0]
  if (!file) return
  emit('dropAudio', { file, timelineStart })
}

import { useEditorStore } from '../../stores/editor'

const store = useEditorStore()

// Keyboard focus anywhere in the header selects the track, which is what
// brings up its channel strip. Mouse clicks on M/S/x keep not selecting it.
// ---- volume automation strip: click adds a point, drag moves it, double-click removes it ----
const automationStrip = ref<SVGSVGElement | null>(null)
const automationDraft = ref<AutomationPoint[] | null>(null)
const automationDragging = ref<number | null>(null)
const automationPoints = computed<AutomationPoint[]>(() =>
  (automationDraft.value ?? [...(props.lane.automation ?? [])]).slice().sort((a, b) => a.timeSec - b.timeSec),
)
const AUTOMATION_HEIGHT = 64
function automationY(value: number): number {
  return Math.round(AUTOMATION_HEIGHT - Math.min(1, Math.max(0, value)) * AUTOMATION_HEIGHT)
}
const automationPolyline = computed(() => {
  const pts = automationPoints.value
  if (pts.length === 0) return ''
  const first = pts[0]!
  const last = pts[pts.length - 1]!
  return [
    `0,${automationY(first.value)}`,
    ...pts.map((p) => `${p.timeSec * props.pxPerSecond},${automationY(p.value)}`),
    `${props.widthPx},${automationY(last.value)}`,
  ].join(' ')
})
function automationAtEvent(e: MouseEvent | PointerEvent): AutomationPoint {
  const rect = automationStrip.value?.getBoundingClientRect()
  if (!rect) return { timeSec: 0, value: 1 }
  const x = Math.min(Math.max(0, e.clientX - rect.left), rect.width)
  const y = Math.min(Math.max(0, e.clientY - rect.top), rect.height)
  return { timeSec: Math.round((x / props.pxPerSecond) * 1000) / 1000, value: Math.round(clampAutomation(1 - y / AUTOMATION_HEIGHT) * 100) / 100 }
}
function onAutomationClick(e: MouseEvent): void {
  const point = automationAtEvent(e)
  const next = [...automationPoints.value, point].sort((a, b) => a.timeSec - b.timeSec)
  emit('setAutomation', next)
}
function onAutomationPointerDown(index: number, e: PointerEvent): void {
  e.preventDefault()
  automationDraft.value = automationPoints.value.map((p) => ({ ...p }))
  automationDragging.value = index
}
function onAutomationPointerMove(e: PointerEvent): void {
  if (automationDragging.value === null || !automationDraft.value) return
  const point = automationAtEvent(e)
  automationDraft.value = automationDraft.value.map((p, i) => (i === automationDragging.value ? point : p))
}
function onAutomationPointerUp(): void {
  if (automationDraft.value) emit('setAutomation', automationDraft.value)
  automationDraft.value = null
  automationDragging.value = null
}
function removeAutomationPoint(index: number): void {
  emit('setAutomation', automationPoints.value.filter((_, i) => i !== index))
}

function onHeaderFocus(e: FocusEvent): void {
  const el = e.target as HTMLElement
  const isTextInput = el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text'
  if (isTextInput || el.matches(':focus-visible')) emit('selectLane')
}

function bufferFor(clip: Clip): { buffer: AudioBuffer; sf: number; fromSec: number } | null {
  return clipBuffer(clip, store.project.bpm, props.buffers)
}
/** The recording's length in source seconds (a ranged buffer starts at its fromSec, a stretched one is shorter by sf). */
function sourceDurationFor(clip: Clip): number | undefined {
  const chosen = bufferFor(clip)
  return chosen ? chosen.buffer.duration * chosen.sf + chosen.fromSec : undefined
}
</script>

<template>
  <div class="flex shrink-0 border-b border-border/40 group hover:bg-white/[0.02] transition-colors" :style="{ minHeight: heightPx + 'px' }">
    <div 
      class="w-56 min-w-0 shrink-0 flex flex-col justify-center gap-1.5 overflow-hidden border-r p-1.5 transition-colors cursor-pointer track-header sticky left-0 z-10 bg-panel-2"
      :class="selected ? '' : 'border-border/40'"
      @click="emit('selectLane')"
      @focusin="onHeaderFocus"
    >
      <div v-if="selected" class="absolute left-0 top-0 bottom-0 w-1 shadow-lg" :style="{ backgroundColor: theme.baseHex, boxShadow: `0 0 10px ${theme.baseHex}` }"></div>
      
      <!-- Row 1: Name, Mute, Solo -->
      <div class="flex items-center gap-1">
        <!-- the header is narrow: the whole name is in the tooltip -->
        <input
          :value="lane.name"
          :title="lane.name"
          :placeholder="t('timeline.trackNamePlaceholder')"
          class="flex-1 min-w-0 rounded border border-transparent bg-panel/50 px-1 py-0.5 text-xs font-medium text-text focus:border-accent1/50 focus:bg-panel focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent1 focus-visible:outline-offset-1 transition-colors"
          @input="emit('rename', ($event.target as HTMLInputElement).value)"
          @change="emit('dragEnd')"
        />
        <button
          type="button"
          class="w-5 h-5 flex items-center justify-center rounded text-[11px] font-medium transition-all active:scale-95"
          :class="lane.settings.muted ? 'bg-status-failed text-white shadow-[0_0_8px_var(--color-status-failed)]' : 'bg-panel text-text-dim hover:text-white'"
          :aria-pressed="!!lane.settings.muted"
          :aria-label="t('timeline.muteTrack')"
          :title="t('timeline.muteTrack')"
          @click.stop="emit('update:settings', { ...lane.settings, muted: !lane.settings.muted }); emit('dragEnd')"
        >
          M
        </button>
        <button
          type="button"
          class="w-5 h-5 flex items-center justify-center rounded text-[11px] font-medium transition-all active:scale-95"
          :class="lane.settings.solo ? 'accent-gradient text-white shadow-[0_0_8px_var(--color-accent1)]' : 'bg-panel text-text-dim hover:text-white'"
          :aria-pressed="!!lane.settings.solo"
          :aria-label="t('timeline.soloTrack')"
          :title="t('timeline.soloTrack')"
          @click.stop="emit('update:settings', { ...lane.settings, solo: !lane.settings.solo }); emit('dragEnd')"
        >
          S
        </button>
        <button
          v-if="canSplit && (!split || split.status === 'failed')"
          type="button"
          class="w-5 h-5 flex items-center justify-center rounded bg-panel text-text-dim transition-all hover:text-white active:scale-95"
          :aria-label="t('timeline.splitStems')"
          :title="t('timeline.splitStems')"
          @click.stop="emit('splitStems')"
        >
          <SplitStemsIcon class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- Row 3 while splitting into stems (or when it failed) -->
      <div v-if="split" class="flex items-center gap-1.5 px-0.5 text-[11px]" :class="split.status === 'failed' ? 'text-status-failed' : 'text-text-dim'" role="status">
        <span v-if="split.status !== 'failed'" class="inline-block h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-accent1 border-t-transparent" aria-hidden="true"></span>
        <span class="min-w-0 flex-1 truncate" :title="split.error ?? undefined">
          {{ split.status === 'failed' ? t('timeline.splitFailed') : split.status === 'queued' ? t('timeline.splitQueued') : t('timeline.splitRunning') }}
        </span>
        <button
          type="button"
          class="shrink-0 hover:text-text"
          :aria-label="split.status === 'failed' ? t('timeline.splitDismiss') : t('timeline.splitCancel')"
          :title="split.status === 'failed' ? t('timeline.splitDismiss') : t('timeline.splitCancel')"
          @click.stop="emit('cancelSplit')"
        >✕</button>
      </div>

      <!-- Row 2: Vol, Range, Delete -->
      <div class="flex items-center gap-1.5 px-0.5">
        <span class="text-[11px] text-text-dim font-bold tracking-wider">{{ t('timeline.volume') }}</span>
        <input
          type="range"
          min="0" max="1.5" step="0.01"
          :value="lane.settings.volume"
          :aria-label="t('timeline.trackVolume', { name: lane.name })"
          @input="emit('update:settings', { ...lane.settings, volume: Number(($event.target as HTMLInputElement).value) })"
          @change="emit('dragEnd')"
          class="flex-1 min-w-0 h-1 bg-panel-2 rounded-full appearance-none accent-accent1"
          @click.stop
        />
        <button
          type="button"
          class="w-4 h-4 flex items-center justify-center text-[11px] text-status-failed/60 hover:text-status-failed transition-colors ml-1"
          :aria-label="t('timeline.removeTrack')"
          :title="t('timeline.removeTrack')"
          @click.stop="emit('removeLane')"
        >
          ✕
        </button>
      </div>
    </div>

    <div
      class="relative isolate flex-1 overflow-hidden transition-colors ml-3"
      :class="isDragOver ? 'bg-accent1/10 ring-2 ring-inset ring-accent1' : ''"
      :style="{ minWidth: widthPx + 'px' }"
      @dragover.prevent="isDragOver = true"
      @dragleave="isDragOver = false"
      @drop.prevent="onDrop"
    >
      <!-- Grid: the tempo map's bars and beats when given, else the plain pattern -->
      <div v-if="gridLines && gridLines.length" class="pointer-events-none absolute inset-0 w-full overflow-hidden">
        <div
          v-for="(line, index) in gridLines" :key="index" class="absolute inset-y-0 w-px"
          :style="{ left: line.t * pxPerSecond + 'px', backgroundColor: line.major ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)' }"
        ></div>
      </div>
      <div
        v-else
        class="pointer-events-none absolute inset-0 w-full"
        :style="{
          backgroundSize: `${majorStepSec * pxPerSecond}px 100%, ${gridStepSec * pxPerSecond}px 100%`,
          backgroundImage: 'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px)'
        }"
      ></div>

      <!-- Drop hint overlay -->
      <div v-if="isDragOver" class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
        <span class="flex items-center gap-2 rounded-lg bg-accent1/80 px-4 py-2 text-sm font-medium text-white shadow-lg">
          <UploadIcon class="h-4 w-4 shrink-0" />
          {{ t('timeline.dropHint') }}
        </span>
      </div>
      <TimelineClip
        v-for="clip in lane.clips"
        :key="clip.id"
        :clip="clip"
        :px-per-second="pxPerSecond"
        :buffer="bufferFor(clip)?.buffer ?? null"
        :buffer-stretch="bufferFor(clip)?.sf ?? 1"
        :buffer-from="bufferFor(clip)?.fromSec ?? 0"
        :source-duration="clip.sourceUrl ? sourceDurationFor(clip) : undefined"
        :snap-candidates="snapCandidates"
        :grid-step-sec="gridStepSec"
        :snap-enabled="snapEnabled"
        :selected="selectedClipId === clip.id"
        :tool="tool"
        :height-px="heightPx"
        :lane-name="lane.name"
        :theme="theme"
        @move="(timelineStart) => emit('moveClip', { clipId: clip.id, timelineStart })"
        @trim="(payload) => emit('trimClip', { clipId: clip.id, ...payload })"
        @fade="(payload) => emit('fadeClip', { clipId: clip.id, ...payload })"
        @toggle-warp="(enabled) => emit('toggleWarp', { clipId: clip.id, enabled })"
        @toggle-mute="(enabled) => emit('toggleMute', { clipId: clip.id, enabled })"
        @toggle-solo="(enabled) => emit('toggleSolo', { clipId: clip.id, enabled })"
        @drag-end="emit('dragEnd')"
        @select="emit('selectClip', clip.id)"
        @remove="emit('removeClip', clip.id)"
        @cut="(time) => emit('cutClip', { clipId: clip.id, time })"
        @erase="(range) => emit('eraseClip', { clipId: clip.id, ...range })"
      />
      <!-- Volume automation strip: click to add a point, drag a point to move it, double-click to remove it. -->
      <svg
        v-if="automationOpen"
        ref="automationStrip"
        class="absolute inset-x-0 bottom-0 z-10 w-full cursor-crosshair border-t border-border/60 bg-black/30"
        :height="AUTOMATION_HEIGHT"
        :width="widthPx"
        :aria-label="t('timeline.automation')"
        @click.stop="onAutomationClick"
        @pointermove="onAutomationPointerMove"
        @pointerup="onAutomationPointerUp"
        @pointerleave="onAutomationPointerUp"
      >
        <polyline
          v-if="automationPoints.length > 0"
          :points="automationPolyline" fill="none" stroke="var(--color-accent1, #e0a252)" stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
        <line v-else x1="0" :y1="AUTOMATION_HEIGHT / 2" :x2="widthPx" :y2="AUTOMATION_HEIGHT / 2" stroke="var(--color-border, #36322c)" stroke-dasharray="4 4" />
        <circle
          v-for="(point, index) in automationPoints" :key="index"
          :cx="point.timeSec * pxPerSecond" :cy="automationY(point.value)" r="5"
          fill="var(--color-accent1, #e0a252)" stroke="var(--color-panel, #1a1816)" stroke-width="2"
          class="cursor-ns-resize"
          @pointerdown.stop="onAutomationPointerDown(index, $event)"
          @pointermove="onAutomationPointerMove"
          @pointerup.stop="onAutomationPointerUp"
          @dblclick.stop="removeAutomationPoint(index)"
          @click.stop
        />
      </svg>
    </div>
  </div>
</template>
