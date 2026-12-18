/**
 * The falling-note roll from ACRYL Composer, as pure arithmetic: lanes are the twelve pitch classes (C = 0), time
 * runs upward from the playhead at the bottom, and a bar is a note of the project's MIDI clips inside the window.
 * Import-free, so a test and the Roll view ask the same functions.
 */
export const ROLL_SLOTS = 12
/** How many seconds of music the roll shows at once. */
export const ROLL_WINDOW_SECONDS = 4

export interface RollItem {
  /** 0–11, the pitch class (C = 0). */
  lane: number
  /** Seconds from the start of the project. */
  start: number
  duration: number
}

/** The lane of a MIDI note: 0–11, C = 0 (60, 72, … are all lane 0). */
export function rollLaneOf(pitch: number): number {
  return ((((Math.round(pitch) % 12) + 12) % 12) | 0)
}

/** The vertical centre of a lane, in CSS pixels. */
export function rollLaneCenter(lane: number, width: number, slots = ROLL_SLOTS): number {
  return ((lane + 0.5) * width) / slots
}

/** The width of one lane, in CSS pixels. */
export function rollLaneWidth(width: number, slots = ROLL_SLOTS): number {
  return width / slots
}

/** Where a moment sits on the roll: the playhead at the bottom (`now`), the future above it. */
export function rollYForTime(time: number, now: number, height: number, windowSeconds = ROLL_WINDOW_SECONDS): number {
  return height - ((time - now) / windowSeconds) * height
}

/** The notes worth drawing: still sounding, or starting inside the window. */
export function rollVisible(items: readonly RollItem[], now: number, windowSeconds = ROLL_WINDOW_SECONDS): RollItem[] {
  return items.filter((item) => item.start + item.duration > now && item.start <= now + windowSeconds)
}

/** The bars to draw, in CSS pixels: `{ lane, x, y, width, height, sounding }`. */
export function rollBarsFor(
  items: readonly RollItem[],
  now: number,
  width: number,
  height: number,
  windowSeconds = ROLL_WINDOW_SECONDS,
  slots = ROLL_SLOTS,
): { lane: number; x: number; y: number; width: number; height: number; sounding: boolean }[] {
  const lane = rollLaneWidth(width, slots)
  const out: { lane: number; x: number; y: number; width: number; height: number; sounding: boolean }[] = []
  for (const item of rollVisible(items, now, windowSeconds)) {
    const top = rollYForTime(Math.min(item.start + item.duration, now + windowSeconds), now, height, windowSeconds)
    const bottom = rollYForTime(Math.max(item.start, now), now, height, windowSeconds)
    const y = Math.max(0, Math.min(top, bottom))
    const h = Math.max(4, Math.abs(bottom - top))
    out.push({
      lane: item.lane,
      x: rollLaneCenter(item.lane, width, slots) - lane * 0.35,
      y,
      width: lane * 0.7,
      height: Math.min(h, height - y),
      sounding: item.start <= now && item.start + item.duration > now,
    })
  }
  return out
}

/** The lanes sounding at `now` — what lights up under the roll. */
export function rollSoundingLanes(items: readonly RollItem[], now: number): Set<number> {
  const lanes = new Set<number>()
  for (const item of items) if (item.start <= now && item.start + item.duration > now) lanes.add(item.lane)
  return lanes
}

/** The moment the last note ends. */
export function rollEndsAt(items: readonly RollItem[]): number {
  let end = 0
  for (const item of items) end = Math.max(end, item.start + item.duration)
  return end
}

interface RollProject {
  lanes?: {
    clips?: {
      type?: string
      timelineStart?: number
      notes?: { note?: number; startSec?: number; durationSec?: number }[]
    }[]
  }[]
}

/** Every MIDI note of a project as roll items, at its place on the timeline. */
export function rollItemsFromProject(project: RollProject): RollItem[] {
  const out: RollItem[] = []
  for (const lane of project.lanes ?? []) {
    for (const clip of lane.clips ?? []) {
      if (clip.type !== 'midi' || !Array.isArray(clip.notes)) continue
      const base = Number(clip.timelineStart ?? 0)
      for (const note of clip.notes) {
        const start = base + Number(note.startSec ?? 0)
        if (start < 0 && start + Number(note.durationSec ?? 0) <= 0) continue
        out.push({
          lane: rollLaneOf(Number(note.note ?? 60)),
          start: Math.max(0, start),
          duration: Math.max(0.05, Number(note.durationSec ?? 0.1)),
        })
      }
    }
  }
  return out
}
