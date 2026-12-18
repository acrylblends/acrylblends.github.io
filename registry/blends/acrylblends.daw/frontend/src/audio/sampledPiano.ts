/**
 * The sampled piano for timeline MIDI clips (instrument: 'piano'): the Salamander samples decoded once into Web
 * Audio buffers, pitch-shifted with playbackRate. Loading is lazy and shared: `loadPianoSamples` fetches the 30
 * files the first time (about 2 MB), and until they are ready — or if they fail — a piano note falls back to the
 * oscillator voice, so nothing goes silent.
 */
import { getSharedAudioCtx } from '../composables/audioPlayback'
import { PIANO_SAMPLES, nearestPianoSample, pianoSampleUrl } from './pianoSamples'

const buffers = new Map<number, AudioBuffer>()
let loading: Promise<boolean> | null = null

/** True when every sample is decoded and available. */
export function pianoLoaded(): boolean {
  return buffers.size === PIANO_SAMPLES.length
}

/** Whether any sample is decoded (a voice can play). */
export function pianoAvailable(): boolean {
  return buffers.size > 0
}

/** Fetch and decode the samples once (the shared audio context decodes them); resolves true when all are in. */
export async function loadPianoSamples(): Promise<boolean> {
  if (buffers.size === PIANO_SAMPLES.length) return true
  loading ??= (async () => {
    try {
      const ctx = getSharedAudioCtx()
      const results = await Promise.allSettled(
        PIANO_SAMPLES.map(async ([name, midi]) => {
          const response = await fetch(pianoSampleUrl(name))
          if (!response.ok) throw new Error(`${name}: ${response.status}`)
          buffers.set(midi, await ctx.decodeAudioData(await response.arrayBuffer()))
        }),
      )
      return results.every((r) => r.status === 'fulfilled')
    } catch {
      return false
    }
  })()
  const ok = await loading
  if (!ok) loading = null // let a later attempt retry
  return ok
}

/** The decoded buffer covering a MIDI note, with the playback rate for that note; null while the samples load. */
export function pianoSampleFor(midi: number): { buffer: AudioBuffer; rate: number } | null {
  if (buffers.size === 0) return null
  const nearest = nearestPianoSample(midi)
  const buffer = buffers.get(nearest.midi)
  return buffer ? { buffer, rate: nearest.rate } : null
}
