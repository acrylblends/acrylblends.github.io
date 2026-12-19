/**
 * A take recorded from the microphone: the captured channel chunks joined into one buffer, the duration it stands
 * for. Import-free, so a test and the Record panel ask the same helper.
 */
export function concatRecordedChunks(chunks: readonly Float32Array[]): Float32Array {
  let total = 0
  for (const chunk of chunks) total += chunk.length
  const out = new Float32Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

export function recordedSeconds(samples: Float32Array, sampleRate: number): number {
  return sampleRate > 0 ? samples.length / sampleRate : 0
}

/** A file name for a take: `Take 14-05-23.wav`. */
export function takeFileName(now: Date = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0')
  return `Take ${two(now.getHours())}-${two(now.getMinutes())}-${two(now.getSeconds())}.wav`
}
