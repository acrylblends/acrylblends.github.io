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

function chosenBuffer(clip: ClipInput, projectBpm: number, buffers: Map<string, AudioBuffer>): { buffer: AudioBuffer; sf: number; fromSec: number } | null {
  if (!clip.sourceUrl) return null
  const sf = stretchFactorOf(clip, projectBpm)
  if (sf !== 1) {
    const stretched = buffers.get(`${clip.sourceUrl}_warp_${clip.originalBpm}_${projectBpm || 120}`)
    if (stretched) return { buffer: stretched, sf, fromSec: 0 }
  }
  const source = buffers.get(clip.sourceUrl)
  if (source) return { buffer: source, sf: 1, fromSec: 0 }
  // A long source decoded by its used range: stored under `<url>#<fromSec>` (rangeDecode.ts)
  for (const [key, buffer] of buffers) {
    if (!key.startsWith(`${clip.sourceUrl}#`)) continue
    const from = Number(key.slice(clip.sourceUrl.length + 1))
    if (Number.isFinite(from) && from >= 0) return { buffer, sf: 1, fromSec: from }
  }
  return null
}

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
      const chosen = chosenBuffer(clip, project.bpm ?? 120, buffers)
      if (chosen) {
        // A range-decoded buffer starts at `fromSec` of the source: offsets into it are the trims minus that.
        const from = chosen.fromSec
        laneClips.push({
          laneIndex, type: 'audio', buffer: chosen.buffer, timelineStart: clip.timelineStart,
          trimStart: Math.max(0, clip.trimStart - from), trimEnd: Math.max(0, clip.trimEnd - from),
          fadeInDuration: clip.fadeInDuration, fadeOutDuration: clip.fadeOutDuration, stretchFactor: chosen.sf,
        })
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
