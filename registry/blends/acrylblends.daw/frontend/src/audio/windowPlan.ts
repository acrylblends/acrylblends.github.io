/**
 * Windowed playback's arithmetic: a long used range is decoded in windows of WINDOW_SEC seconds; the playhead asks
 * for the windows inside a look-ahead, and never twice for the same one. Import-free, so a test and the decoder
 * ask the same functions.
 */
export const WINDOW_SEC = 30
/** How far ahead of the playhead the next windows are fetched. */
export const WINDOW_AHEAD_SEC = 20

export interface WindowPlan {
  url: string
  fromSec: number
  toSec: number
  windowSec: number
  /** Nominal window starts already decoded (or being decoded). */
  loaded: Set<number>
}

export interface WindowSpan {
  start: number
  end: number
}

/** The windows covering [fromSec, toSec): start, end pairs of at most windowSec each. */
export function windowStarts(fromSec: number, toSec: number, windowSec = WINDOW_SEC): WindowSpan[] {
  const out: WindowSpan[] = []
  const span = Math.max(1, windowSec)
  let start = Math.max(0, fromSec)
  const end = Math.max(start, toSec)
  while (start < end - 1e-9 && out.length < 4096) {
    const next = Math.min(end, start + span)
    out.push({ start, end: next })
    start = next
  }
  return out
}

/** The windows the playhead needs now or within the look-ahead, skipping the loaded ones. */
export function windowsNeeded(plan: WindowPlan, playheadSec: number, aheadSec = WINDOW_AHEAD_SEC): WindowSpan[] {
  const horizon = playheadSec + aheadSec
  return windowStarts(plan.fromSec, plan.toSec, plan.windowSec).filter((window) => (
    window.end > playheadSec && window.start <= horizon && !plan.loaded.has(window.start)
  ))
}

/** The start of the window a time falls in (for the section of a plan a clip covers). */
export function windowStartAt(timeSec: number, fromSec: number, windowSec = WINDOW_SEC): number {
  const offset = timeSec - fromSec
  if (offset <= 0) return Math.max(0, fromSec)
  return fromSec + Math.floor(offset / windowSec) * windowSec
}
