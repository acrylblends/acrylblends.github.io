/**
 * Ripple editing: take a clip out and the clips after it on the same lane move left by its length, closing the gap.
 *
 * Pure so the store (which has a project around it) and the tests can both call it. Clips before the removed one stay
 * where they are; the shift never takes a clip below zero.
 */
export interface RippleClip {
  id: string
  timelineStart: number
}

export function rippleAfterRemoval<T extends RippleClip>(clips: readonly T[], removedStart: number, removedDuration: number): T[] {
  if (!(removedDuration > 0)) return clips.map((c) => c)
  return clips.map((clip) =>
    clip.timelineStart >= removedStart ? { ...clip, timelineStart: Math.max(0, clip.timelineStart - removedDuration) } : clip,
  )
}
