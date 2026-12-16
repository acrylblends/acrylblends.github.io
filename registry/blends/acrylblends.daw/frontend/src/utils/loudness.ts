/**
 * Loudness-normalised export: bring the whole mix to a target (streaming −14 LUFS, club −9).
 *
 * The studio has no BS.1770 meter; it measures RMS across both channels and estimates integrated loudness the same
 * way the engine's analyser does (RMS − 3 dB). The gain is applied to the rendered buffer, then a soft ceiling keeps
 * the peaks from clipping, so the file measures close to the target and does not distort.
 */
export interface LoudnessResult {
  buffer: AudioBuffer
  /** The estimate before the gain, in LUFS-like units. */
  measured: number
  /** How much was applied, in dB. */
  gainDb: number
}

/** RMS of both channels together, in dBFS; null for a silent buffer. */
export function rmsDb(buffer: AudioBuffer): number | null {
  let sum = 0
  let count = 0
  for (let c = 0; c < buffer.numberOfChannels; c += 1) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i]
    count += data.length
  }
  if (count === 0 || sum === 0) return null
  return 10 * Math.log10(sum / count)
}

/** The studio's loudness estimate: RMS with the same −3 dB offset the analyser uses. */
export function estimateLufs(buffer: AudioBuffer): number | null {
  const db = rmsDb(buffer)
  return db === null ? null : db - 3
}

/** A copy of the mix scaled to the target, with a soft ceiling at −0.5 dBFS. */
export function normalizeToLufs(buffer: AudioBuffer, target: number): LoudnessResult {
  const measured = estimateLufs(buffer) ?? target
  const gainDb = Math.max(-24, Math.min(24, target - measured))
  const gain = 10 ** (gainDb / 20)
  const ctx = new OfflineAudioContext(2, buffer.length, buffer.sampleRate)
  const out = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate)
  const ceiling = 0.94
  for (let c = 0; c < buffer.numberOfChannels; c += 1) {
    const src = buffer.getChannelData(c)
    const dst = out.getChannelData(c)
    for (let i = 0; i < src.length; i += 1) {
      const v = src[i] * gain
      // tanh above the ceiling: musical when a peak overshoots, rather than a hard clip
      dst[i] = Math.abs(v) <= ceiling ? v : Math.sign(v) * (ceiling + (1 - ceiling) * Math.tanh((Math.abs(v) - ceiling) / (1 - ceiling)))
    }
  }
  return { buffer: out, measured: Math.round(measured * 10) / 10, gainDb: Math.round(gainDb * 10) / 10 }
}
