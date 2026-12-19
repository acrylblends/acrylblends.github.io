/**
 * The clips a play or a render schedules, from the project as the editor holds it: skipped clips are left out (muted,
 * or not solo when something is soloed), audio clips resolve to the buffer that carries their stretch factor, and
 * overlapping clips in a lane get automatic crossfades. Import-free so a node test can measure it.
 */
export interface ScheduleNoteLike {
  note: number
  startSec: number
  durationSec: number
  velocity: number
  channel: number
}

export interface ScheduleClipLike {
  laneIndex: number
  type?: 'audio' | 'midi'
  buffer?: AudioBuffer
  notes?: ScheduleNoteLike[]
  timelineStart: number
  trimStart: number
  trimEnd: number
  fadeInDuration?: number
  fadeOutDuration?: number
  stretchFactor?: number
  instrument?: string
}

interface ClipInput {
  type?: string
  muted?: boolean
  solo?: boolean
  sourceUrl?: string
  warpEnabled?: boolean
  originalBpm?: number
  timelineStart: number
  trimStart: number
  trimEnd: number
  fadeInDuration?: number
  fadeOutDuration?: number
  notes?: ScheduleNoteLike[]
  instrument?: string
}

interface ProjectInput {
  bpm?: number
  lanes: { clips: ClipInput[] }[]
}

const stretchFactorOf = (clip: ClipInput, projectBpm: number): number =>
  clip.warpEnabled && clip.originalBpm ? clip.originalBpm / (projectBpm || 120) : 1

export function scheduleClips(project: ProjectInput, buffers: Map<string, AudioBuffer>): ScheduleClipLike[] {
  const clips: ScheduleClipLike[] = []
  const anySolo = project.lanes.some((lane) => lane.clips.some((c) => c.solo))
  project.lanes.forEach((lane, laneIndex) => {
    const laneClips: ScheduleClipLike[] = []
    for (const clip of lane.clips) {
      if (clip.muted) continue
      if (anySolo && !clip.solo) continue
      const stretchFactor = stretchFactorOf(clip, project.bpm ?? 120)
      if (clip.type === 'midi') {
        laneClips.push({
          laneIndex, type: 'midi', notes: clip.notes || [], timelineStart: clip.timelineStart, trimStart: clip.trimStart, trimEnd: clip.trimEnd,
          fadeInDuration: clip.fadeInDuration, fadeOutDuration: clip.fadeOutDuration, stretchFactor, instrument: clip.instrument,
        })
        continue
      }
      // The source's buffers: the whole file, the stretched one, or the ranged windows (`<url>#<fromSec>`) — a
      // windowed source schedules one piece per decoded window, so its played parts fill in as the windows arrive.
      const projectBpm = project.bpm ?? 120
      const stretched = clip.sourceUrl && stretchFactorOf(clip, projectBpm) !== 1
        ? buffers.get(`${clip.sourceUrl}_warp_${clip.originalBpm}_${projectBpm}`)
        : undefined
      const whole = clip.sourceUrl ? buffers.get(clip.sourceUrl) : undefined
      if (stretched) {
        laneClips.push({
          laneIndex, type: 'audio', buffer: stretched, timelineStart: clip.timelineStart, trimStart: clip.trimStart, trimEnd: clip.trimEnd,
          fadeInDuration: clip.fadeInDuration, fadeOutDuration: clip.fadeOutDuration, stretchFactor: stretchFactorOf(clip, projectBpm),
        })
      } else if (whole) {
        laneClips.push({
          laneIndex, type: 'audio', buffer: whole, timelineStart: clip.timelineStart, trimStart: clip.trimStart, trimEnd: clip.trimEnd,
          fadeInDuration: clip.fadeInDuration, fadeOutDuration: clip.fadeOutDuration, stretchFactor: 1,
        })
      } else if (clip.sourceUrl) {
        const windows: { buffer: AudioBuffer; from: number }[] = []
        for (const [key, buffer] of buffers) {
          if (!key.startsWith(`${clip.sourceUrl}#`)) continue
          const from = Number(key.slice(clip.sourceUrl.length + 1))
          if (Number.isFinite(from) && from >= 0) windows.push({ buffer, from })
        }
        windows.sort((a, b) => a.from - b.from)
        for (const window of windows) {
          // The window covers source seconds [from, from + its length]; the clip uses [trimStart, trimEnd).
          const from = window.from
          const to = from + window.buffer.duration
          const a = Math.max(clip.trimStart, from)
          const b = Math.min(clip.trimEnd, to)
          if (b - a <= 1e-6) continue
          const atClipStart = a <= clip.trimStart + 1e-6
          const atClipEnd = b >= clip.trimEnd - 1e-6
          laneClips.push({
            laneIndex, type: 'audio', buffer: window.buffer,
            timelineStart: clip.timelineStart + (a - clip.trimStart),
            trimStart: a - from, trimEnd: b - from,
            // The fades belong to the clip's own edges, not to the seams between windows.
            fadeInDuration: atClipStart ? clip.fadeInDuration : undefined,
            fadeOutDuration: atClipEnd ? clip.fadeOutDuration : undefined,
            stretchFactor: 1,
          })
        }
      }
    }
    laneClips.sort((a, b) => a.timelineStart - b.timelineStart)
    for (let i = 0; i < laneClips.length - 1; i++) {
      const c1 = laneClips[i]!
      const c2 = laneClips[i + 1]!
      const c1End = c1.timelineStart + (c1.trimEnd - c1.trimStart) * (c1.stretchFactor || 1.0)
      if (c1End > c2.timelineStart) {
        const overlap = c1End - c2.timelineStart
        if (c1.fadeOutDuration == null) c1.fadeOutDuration = overlap
        if (c2.fadeInDuration == null) c2.fadeInDuration = overlap
      }
    }
    clips.push(...laneClips)
  })
  return clips
}
