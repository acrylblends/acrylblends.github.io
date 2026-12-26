/**
 * Scheduled playback of notes on the Salamander Grand Piano samples (the bank the editor's Piano instrument uses)
 * for the Harmony workspace. It mirrors playPianoNotes' contract — `startedAt`, `stop()` and an onEnded after the
 * last note — so the page can switch between the synth and the sampled piano without changing its scheduling.
 * A note whose sample is not decoded falls back to the synth's immediate key, so nothing is ever silent.
 */
import { getSharedAudioCtx } from '../composables/audioPlayback'
import { pianoKey, type PianoPlayback } from './pianoSynth'
import { pianoSampleFor } from './sampledPiano'
import type { MidiNote } from './midiParse'

/** The sampled counterpart of playPianoNotes: the same notes, on the real grand piano buffers. */
export function playSampledPianoNotes(notes: MidiNote[], fromSec = 0, onEnded?: () => void, startAt?: number): PianoPlayback {
  const ctx = getSharedAudioCtx()
  if (ctx.state === 'suspended') void ctx.resume()
  const out = ctx.createGain()
  out.gain.value = 0.8
  out.connect(ctx.destination)
  const startedAt = (startAt != null ? Math.max(startAt, ctx.currentTime + 0.01) : ctx.currentTime + 0.05) - fromSec
  const sources: AudioBufferSourceNode[] = []
  let last = 0
  for (const n of notes) {
    if (n.startSec + n.durationSec <= fromSec) continue
    const start = Math.max(n.startSec, fromSec)
    const when = startedAt + start
    const hold = Math.max(0.05, n.startSec + n.durationSec - start)
    last = Math.max(last, n.startSec + n.durationSec)
    const sample = pianoSampleFor(n.note)
    if (sample === null) {
      // no decoded sample for this note: keep it audible with the synth's immediate key
      pianoKey(n.note, n.velocity ?? 100)
      continue
    }
    const source = ctx.createBufferSource()
    source.buffer = sample.buffer
    source.playbackRate.value = sample.rate
    const gain = ctx.createGain()
    const level = Math.max(0.0001, (Math.max(1, n.velocity ?? 80) / 127) * 0.8)
    gain.gain.setValueAtTime(0.0001, when)
    gain.gain.linearRampToValueAtTime(level, when + 0.006)
    gain.gain.setValueAtTime(level, Math.max(when + 0.006, when + hold))
    gain.gain.linearRampToValueAtTime(0, when + hold + 0.35)
    source.connect(gain)
    gain.connect(out)
    source.start(when)
    source.stop(when + hold + 0.4)
    sources.push(source)
  }
  let stopped = false
  const timer = setTimeout(() => {
    if (stopped) return
    out.disconnect()
    onEnded?.()
  }, Math.max(0, (startedAt + last - ctx.currentTime) * 1000 + 400))
  return {
    startedAt,
    stop() {
      stopped = true
      clearTimeout(timer)
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
      setTimeout(() => {
        for (const source of sources) { try { source.stop() } catch { /* already ended */ } }
        out.disconnect()
      }, 120)
    },
  }
}
