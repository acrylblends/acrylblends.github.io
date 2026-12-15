/* A sampled piano: the Salamander Grand Piano, decoded into Web Audio buffers and pitch-shifted between samples.
 *
 * Samples sit every three semitones (A0, C1, D#1, F#1, A1, …), which is the usual trade: 30 files instead of 88, and
 * at most 1.5 semitones of shift, which is inaudible on a piano. If a sample is missing the nearest one covers it.
 */

/** The sample files, by MIDI note. */
export const SAMPLES = [
  ['A0', 21], ['C1', 24], ['Ds1', 27], ['Fs1', 30], ['A1', 33],
  ['C2', 36], ['Ds2', 39], ['Fs2', 42], ['A2', 45], ['C3', 48],
  ['Ds3', 51], ['Fs3', 54], ['A3', 57], ['C4', 60], ['Ds4', 63],
  ['Fs4', 66], ['A4', 69], ['C5', 72], ['Ds5', 75], ['Fs5', 78],
  ['A5', 81], ['C6', 84], ['Ds6', 87], ['Fs6', 90], ['A6', 93],
  ['C7', 96], ['Ds7', 99], ['Fs7', 102], ['A7', 105], ['C8', 108],
]

/** The sample that covers a note, and the playback rate that turns it into that note. */
export function nearest(midi) {
  let best = SAMPLES[0]
  for (const sample of SAMPLES) {
    if (Math.abs(sample[1] - midi) < Math.abs(best[1] - midi)) best = sample
  }
  return { midi: best[1], rate: Math.pow(2, (midi - best[1]) / 12) }
}

/**
 * Load the samples once and play notes from them.
 * `base` is where the files are served, e.g. `/piano` (the app route) — no trailing slash.
 */
export function createPiano(context, base = 'piano') {
  const buffers = new Map()
  let loading = null
  let failed = false

  const load = () => {
    loading ??= Promise.all(
      SAMPLES.map(async ([name, midi]) => {
        const response = await fetch(`${base}/${name}.mp3`)
        if (!response.ok) throw new Error(`${name}: ${response.status}`)
        const data = await response.arrayBuffer()
        buffers.set(midi, await context.decodeAudioData(data))
      }),
    )
      .catch(() => {
        failed = true
      })
    return loading
  }

  const ready = () => buffers.size > 0 && !failed

  const play = (midi, at, duration, gain = 0.5) => {
    if (!ready()) return false
    const { midi: sampled, rate } = nearest(midi)
    const buffer = buffers.get(sampled)
    if (buffer === undefined) return false
    const source = context.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const amp = context.createGain()
    const end = at + Math.max(0.12, duration)
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), at + 0.008)
    amp.gain.setTargetAtTime(0.0001, end, 0.12)
    source.connect(amp).connect(context.destination)
    source.start(at)
    source.stop(end + 0.6)
    return true
  }

  return { load, play, ready, samples: () => buffers.size, failed: () => failed }
}
