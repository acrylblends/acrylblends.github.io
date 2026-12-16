/**
 * Volume automation: a curve of points over time, per lane. A point's value multiplies the lane's volume (as its
 * section override does); between points the curve is linear, before the first point it holds the first value, after
 * the last it holds the last. No points means 1 (no automation). Pure: the engine schedules it, the editor draws it.
 */
export interface AutomationPoint {
  timeSec: number
  value: number
}

/** A value bound to a sensible range, the way a fader is. */
export function clampAutomation(value: number): number {
  return Math.min(1.5, Math.max(0, Number.isFinite(value) ? value : 1))
}

/** The automation multiplier at a time. */
export function automationAt(points: readonly AutomationPoint[] | undefined, atSec: number): number {
  if (!points || points.length === 0) return 1
  const sorted = [...points].sort((a, b) => a.timeSec - b.timeSec)
  const first = sorted[0]!
  if (atSec <= first.timeSec) return clampAutomation(first.value)
  const last = sorted[sorted.length - 1]!
  if (atSec >= last.timeSec) return clampAutomation(last.value)
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i]!
    const b = sorted[i + 1]!
    if (atSec >= a.timeSec && atSec <= b.timeSec) {
      const span = b.timeSec - a.timeSec
      if (span <= 0) return clampAutomation(b.value)
      const t = (atSec - a.timeSec) / span
      return clampAutomation(a.value + (clampAutomation(b.value) - clampAutomation(a.value)) * t)
    }
  }
  return 1
}
