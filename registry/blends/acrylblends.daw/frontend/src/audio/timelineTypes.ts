import type { ChannelSettings, MasterSettings } from './mixerEngine'
import type { MidiNote } from './miniMidiPlayer'
import type { AutomationPoint } from './automation'

export type ClipType = 'audio' | 'midi'

export interface Clip {
  id: string
  type?: ClipType
  sourceUrl?: string
  sourceLabel: string
  /** Position on the global timeline, in seconds. */
  timelineStart: number
  /** Offset into the source audio where playback of this clip begins, in seconds. */
  trimStart: number
  /** Offset into the source audio where playback of this clip ends, in seconds. */
  trimEnd: number
  fadeInDuration?: number
  fadeOutDuration?: number
  warpEnabled?: boolean
  originalBpm?: number
  notes?: MidiNote[]
  instrument?: 'sawtooth' | 'square' | 'sine' | 'triangle' | 'piano'
  muted?: boolean
  solo?: boolean
}

/** What a click on a clip does: move and trim it, cut it in two, or erase a piece of it. */
export type EditorTool = 'select' | 'knife' | 'eraser'

export interface TimelineLane {
  id: string
  name: string
  clips: Clip[]
  settings: ChannelSettings
  colorId?: string
  /** Volume automation points for this lane, in timeline seconds (value multiplies the lane volume). */
  automation?: AutomationPoint[]
}

/**
 * A named span of the song: Intro, Verse, Chorus. It owns no clips — a section moves the clips that start inside it
 * — and it can carry a loop and, later, its own mix overrides.
 */
export interface SectionOverride {
  /** Relative to the lane's own volume: 1 is the channel as it is, 0.5 is half. */
  volume?: number
  /** Silent for this span, whatever the lane's own level. */
  muted?: boolean
}

export interface Section {
  id: string
  name: string
  startSec: number
  endSec: number
  /** Per-lane mix for this span only, keyed by lane id; a lane without one plays at its usual volume. */
  overrides?: Record<string, SectionOverride>
}

import type { TempoChange } from '../utils/tempoMap'

export interface TimelineProject {
  version: 1
  lanes: TimelineLane[]
  master: MasterSettings
  pxPerSecond: number
  bpm: number
  snapEnabled: boolean
  loopRegion?: { start: number; end: number; enabled: boolean }
  sections?: Section[]
  /** Ripple edit: deleting a clip closes the gap by moving the later clips on that lane left. */
  rippleEdit?: boolean
  /** Tempo changes at bar boundaries (4/4): the grid, the sections and the MIDI export follow them; clips stay in seconds. */
  tempoMap?: TempoChange[]
}

/**
 * Ratio between stretched (timeline) seconds and source seconds for a clip.
 * A warped clip's stretched buffer has length `source / (projectBpm / originalBpm)`,
 * so every source-domain value (trimStart, trimEnd, note times) is multiplied by
 * `originalBpm / projectBpm` to land in the stretched domain. This is the single
 * place that formula lives; the drawing code, snapping, split/duplicate and the
 * playback/render engine must all go through it so they cannot disagree.
 */
export function stretchFactor(clip: Pick<Clip, 'warpEnabled' | 'originalBpm'>, projectBpm: number = 120): number {
  if (clip.warpEnabled && clip.originalBpm) {
    return clip.originalBpm / (projectBpm || 120)
  }
  return 1.0
}

/** Key of a clip's time-stretched buffer (for the current project BPM) in the editor's buffer map. */
export function warpKey(clip: Pick<Clip, 'sourceUrl' | 'originalBpm'>, projectBpm: number = 120): string {
  return `${clip.sourceUrl}_warp_${clip.originalBpm}_${projectBpm || 120}`
}

/**
 * The buffer to play or draw for an audio clip, with the stretch factor that
 * buffer actually carries. Offsets into it are `source seconds * sf`.
 *
 * Right after Warp is turned on or the BPM changes, the stretched buffer is
 * still being built. Until it exists this returns the source buffer with
 * sf = 1, so trims, waveforms and playback address the source in its own
 * time instead of applying the new ratio to a buffer that was never stretched.
 */
export function clipBuffer(
  clip: Pick<Clip, 'sourceUrl' | 'warpEnabled' | 'originalBpm' | 'trimStart'>,
  projectBpm: number,
  buffers: Map<string, AudioBuffer>,
): { buffer: AudioBuffer; sf: number; fromSec: number } | null {
  if (!clip.sourceUrl) return null
  const sf = stretchFactor(clip, projectBpm)
  if (sf !== 1) {
    const stretched = buffers.get(warpKey(clip, projectBpm))
    if (stretched) return { buffer: stretched, sf, fromSec: 0 }
  }
  const source = buffers.get(clip.sourceUrl)
  if (source) return { buffer: source, sf: 1, fromSec: 0 }
  // A long source decoded by its used range or in windows: stored under `<url>#<fromSec>` (see rangeDecode.ts).
  // Prefer the window that covers the clip's start; otherwise the earliest one (the drawing clamps what is missing).
  let earliest: { buffer: AudioBuffer; fromSec: number } | null = null
  for (const [key, buffer] of buffers) {
    if (!key.startsWith(`${clip.sourceUrl}#`)) continue
    const from = Number(key.slice(clip.sourceUrl.length + 1))
    if (!Number.isFinite(from) || from < 0) continue
    const trimStart = Number(clip.trimStart) || 0
    if (trimStart >= from - 1e-6 && trimStart <= from + buffer.duration + 1e-6) return { buffer, sf: 1, fromSec: from }
    if (!earliest || from < earliest.fromSec) earliest = { buffer, fromSec: from }
  }
  return earliest ? { buffer: earliest.buffer, sf: 1, fromSec: earliest.fromSec } : null
}

export function clipDuration(clip: Clip, projectBpm: number = 120): number {
  return (clip.trimEnd - clip.trimStart) * stretchFactor(clip, projectBpm)
}

export function clipEnd(clip: Clip, projectBpm: number = 120): number {
  return clip.timelineStart + clipDuration(clip, projectBpm)
}

export function projectDuration(project: TimelineProject): number {
  let max = 0
  for (const lane of project.lanes) {
    for (const clip of lane.clips) {
      max = Math.max(max, clipEnd(clip, project.bpm))
    }
  }
  return max
}
