/**
 * Thin orchestration layer around audio/timelineEngine.ts. Deliberately a
 * plain factory function (not a module-level singleton, not Pinia state) -
 * each call creates its own closures over the live Web Audio graph/playback
 * handle, so this must be instantiated once per EditorPage mount and torn
 * down in onBeforeUnmount, exactly mirroring MixerModal.vue's local
 * `let graph`/`let playback` pattern. Keeping this out of the Pinia store
 * (stores/editor.ts) is deliberate: a store update via HMR would otherwise
 * silently orphan connected AudioNodes with no disconnect() ever firing.
 */
import { getSharedAudioCtx } from './audioPlayback'
import { disconnectChannel, getChannelLevel, getReverbImpulse } from '../audio/mixerEngine'
import {
  applyLaneSettings,
  applyMasterSettings,
  buildLaneChannel,
  buildTimelineGraph,
  disconnectTimelineGraph,
  effectiveLaneGain,
  renderTimeline,
  type RenderOptions,
  scheduleTimeline,
} from '../audio/timelineEngine'
import type { ScheduledClip, TimelineGraph, TimelinePlaybackHandle } from '../audio/timelineEngine'
import { scheduleClips } from '../audio/scheduleClips'
import { loadSourceBuffers } from '../audio/rangeDecode'
import type { Clip, TimelineProject } from '../audio/timelineTypes'

export function useTimelineEngine() {
  let graph: TimelineGraph | null = null
  /** Lane id for each entry of graph.lanes, in the same order. */
  let graphLaneIds: string[] = []
  /** Scheduled passes: the one playing and, while looping, the next one. */
  let passes: TimelinePlaybackHandle[] = []
  let seekToken = 0

  /**
   * Brings graph.lanes in line with the project's lanes. Channels are kept per
   * lane id and the master is built once, so adding, removing or reordering a
   * lane during playback leaves the sources already playing on their route.
   * Only the channels of removed lanes are torn down.
   */
  function ensureGraph(laneIds: string[]): TimelineGraph {
    const ctx = getSharedAudioCtx()
    if (!graph) {
      graph = buildTimelineGraph(ctx, 0, getReverbImpulse(ctx.sampleRate))
      graphLaneIds = []
    }
    if (laneIds.length === graphLaneIds.length && laneIds.every((id, i) => id === graphLaneIds[i])) return graph
    const g = graph
    const byId = new Map(graphLaneIds.map((id, i) => [id, g.lanes[i]]))
    g.lanes = laneIds.map((id) => {
      const ch = byId.get(id)
      if (!ch) return buildLaneChannel(g, getReverbImpulse(ctx.sampleRate))
      byId.delete(id) // a repeated id gets its own channel
      return ch
    })
    for (const ch of byId.values()) disconnectChannel(ch)
    graphLaneIds = [...laneIds]
    return g
  }

  function applySettings(project: TimelineProject): void {
    if (!graph) return
    const anySolo = project.lanes.some((l) => l.settings.solo)
    project.lanes.forEach((lane, i) => applyLaneSettings(graph!, i, lane.settings, effectiveLaneGain(lane.settings, anySolo)))
    applyMasterSettings(graph, project.master)
  }

  /**
   * Decodes every source the project references. A source that 404s or does
   * not decode is left out of the map (and logged) instead of failing the whole
   * load, so a project with one deleted track still opens; the clip shows as
   * missing and the rest plays.
   */
  async function decodeAll(project: TimelineProject): Promise<Map<string, AudioBuffer>> {
    // One entry per source: all the clips that use it, so a long WAV can be decoded only for the range they need.
    const byUrl = new Map<string, Clip[]>()
    for (const lane of project.lanes) {
      for (const clip of lane.clips) {
        if (!clip.sourceUrl) continue
        const list = byUrl.get(clip.sourceUrl)
        if (list) list.push(clip)
        else byUrl.set(clip.sourceUrl, [clip])
      }
    }
    const entries = [...byUrl.entries()]
    const results = await Promise.allSettled(entries.map(([url, clips]) => loadSourceBuffers(url, clips)))
    const buffers = new Map<string, AudioBuffer>()
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') for (const loaded of r.value) buffers.set(loaded.key, loaded.buffer)
      else console.warn(`editor: could not load ${entries[i]![0]}`, r.reason)
    })
    return buffers
  }

  const toScheduledClips = (project: TimelineProject, buffers: Map<string, AudioBuffer>): ScheduledClip[] => scheduleClips(project, buffers) as unknown as ScheduledClip[]

  /**
   * Schedules playback from `fromSec`, cut at `untilSec` (a loop's end). Resolves
   * with the context time the audio starts at (the transport clock's
   * reference), or null when a newer play/seek/stop superseded this call.
   */
  async function play(project: TimelineProject, buffers: Map<string, AudioBuffer>, fromSec: number, onEnded: () => void, untilSec = Infinity): Promise<number | null> {
    const g = ensureGraph(project.lanes.map((l) => l.id))
    const token = ++seekToken
    await (g.ctx as AudioContext).resume()
    if (token !== seekToken || !graph) return null // superseded by a newer play/seek, or torn down meanwhile
    stopPasses()
    applySettings(project)
    const startAt = (graph.ctx as AudioContext).currentTime + 0.05
    passes = [scheduleTimeline(graph, toScheduledClips(project, buffers), fromSec, startAt, onEnded, untilSec, { laneSettings: project.lanes.map((l) => l.settings), laneIds: project.lanes.map((l) => l.id), sections: project.sections, laneAutomations: project.lanes.map((l) => l.automation) })]
    return startAt
  }

  /**
   * Schedules one more loop pass ([fromSec, untilSec) of the timeline) to start
   * at `ctxStartTime`, the moment the pass before it ends, so the wrap has no gap.
   * Keeps the two newest passes; older ones have finished by then.
   */
  function queuePass(project: TimelineProject, buffers: Map<string, AudioBuffer>, fromSec: number, untilSec: number, ctxStartTime: number): void {
    if (!graph) return
    passes.push(scheduleTimeline(graph, toScheduledClips(project, buffers), fromSec, ctxStartTime, () => {}, untilSec, { laneSettings: project.lanes.map((l) => l.settings), laneIds: project.lanes.map((l) => l.id), sections: project.sections, laneAutomations: project.lanes.map((l) => l.automation) }))
    while (passes.length > 2) passes.shift()!.stop()
  }

  function stopPasses(): void {
    for (const p of passes) p.stop()
    passes = []
  }

  function stop(): void {
    seekToken++ // invalidate any in-flight play()
    stopPasses()
  }

  function teardown(): void {
    stop()
    if (graph) disconnectTimelineGraph(graph)
    graph = null
    graphLaneIds = []
  }

  async function render(project: TimelineProject, buffers: Map<string, AudioBuffer>, totalDurationSec: number, options?: RenderOptions): Promise<AudioBuffer> {
    const sampleRate = getSharedAudioCtx().sampleRate
    const clips = toScheduledClips(project, buffers)
    const laneSettings = project.lanes.map((l) => l.settings)
    return renderTimeline(clips, laneSettings, project.master, totalDurationSec, sampleRate, { laneIds: project.lanes.map((l) => l.id), sections: project.sections, laneAutomations: project.lanes.map((l) => l.automation) }, options)
  }

  function getLaneLevel(laneIndex: number): { peak: number; clipping: boolean; peakL: number; peakR: number } {
    if (!graph || !graph.lanes[laneIndex]) return { peak: 0, clipping: false, peakL: 0, peakR: 0 }
    return getChannelLevel(graph.lanes[laneIndex])
  }

  function getMasterLevel(): { peak: number; clipping: boolean; peakL: number; peakR: number } {
    if (!graph) return { peak: 0, clipping: false, peakL: 0, peakR: 0 }
    return getChannelLevel(graph.master)
  }

  return { ensureGraph, applySettings, decodeAll, toScheduledClips, play, queuePass, stop, teardown, render, getLaneLevel, getMasterLevel }
}
