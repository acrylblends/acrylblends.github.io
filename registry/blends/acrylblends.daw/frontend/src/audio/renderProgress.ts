/**
 * When an offline render should pause to report progress: `steps - 1` suspend times evenly across the render's
 * duration. The render suspends the OfflineAudioContext there (Web Audio's own pacing), reports the fraction and
 * resumes — or stops when the person cancels. Exported so the arithmetic has a test.
 */
export function progressTimes(durationSec: number, steps = 8): number[] {
  if (!(durationSec > 0) || !(steps >= 2)) return []
  return Array.from({ length: steps - 1 }, (_, i) => (durationSec * (i + 1)) / steps)
}
