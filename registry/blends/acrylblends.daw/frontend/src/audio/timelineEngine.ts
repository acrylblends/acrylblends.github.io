/**
 * Generalized N-lane Web Audio engine for the timeline editor, built on the
 * same per-channel effect chain as mixerEngine.ts (buildChannel/
 * applyChannelSettings, exported from there for reuse here) - the mixer's
 * own buildMixGraph/STEM_NAMES stay fixed at exactly 4 stems and are
 * untouched; this module is the arbitrary-lane-count counterpart.
 */
import { applyChannelSettings, buildChannel, disconnectChannel, effectTailSeconds, getReverbImpulse } from './mixerEngine'
import type { BuiltChannel, ChannelSettings, MasterSettings } from './mixerEngine'
import type { Section } from './timelineTypes'
import { automationAt, type AutomationPoint } from './automation'
import { progressTimes } from './renderProgress'
import { loadPianoSamples, pianoSampleFor } from './sampledPiano'

export interface TimelineGraph {
  ctx: BaseAudioContext
  lanes: BuiltChannel[]
  master: BuiltChannel
  /** The two shared send buses: lanes feed them through their send gains, they return to the master. */
  reverbSend?: GainNode
  delaySend?: GainNode
}

export function buildTimelineGraph(ctx: BaseAudioContext, laneCount: number, impulse: AudioBuffer): TimelineGraph {
  const master = buildChannel(ctx, true, impulse)
  master.output.connect(ctx.destination)
  const graph: TimelineGraph = { ctx, lanes: [], master }

  // One reverb and one delay for the whole project: a lane sends to them instead of each carrying its own copy, so
  // two channels share a space and the CPU pays for one.
  const reverbSend = ctx.createGain()
  const convolver = ctx.createConvolver()
  convolver.buffer = impulse
  const reverbReturn = ctx.createGain()
  reverbReturn.gain.value = 0.9
  reverbSend.connect(convolver)
  convolver.connect(reverbReturn)
  reverbReturn.connect(master.input)

  const delaySend = ctx.createGain()
  const delay = ctx.createDelay(2)
  delay.delayTime.value = 0.34
  const feedback = ctx.createGain()
  feedback.gain.value = 0.32
  const delayReturn = ctx.createGain()
  delayReturn.gain.value = 0.8
  delaySend.connect(delay)
  delay.connect(feedback)
  feedback.connect(delay)
  delay.connect(delayReturn)
  delayReturn.connect(master.input)

  graph.reverbSend = reverbSend
  graph.delaySend = delaySend
  for (let i = 0; i < laneCount; i++) graph.lanes.push(buildLaneChannel(graph, impulse))
  return graph
}

/** A new lane channel feeding the graph's master. The caller places it in `graph.lanes`. */
export function buildLaneChannel(graph: TimelineGraph, impulse: AudioBuffer): BuiltChannel {
  const ch = buildChannel(graph.ctx, false, impulse)
  ch.output.connect(graph.master.input)
  if (graph.reverbSend && ch.sendReverb) ch.sendReverb.connect(graph.reverbSend)
  if (graph.delaySend && ch.sendDelay) ch.sendDelay.connect(graph.delaySend)
  return ch
}

export function effectiveLaneGain(settings: ChannelSettings, anySolo: boolean): number {
  if (settings.muted) return 0
  if (anySolo && !settings.solo) return 0
  return settings.volume
}

export function applyLaneSettings(graph: TimelineGraph, laneIndex: number, settings: ChannelSettings, effectiveVolume: number): void {
  applyChannelSettings(graph.lanes[laneIndex], settings, effectiveVolume)
}

export function applyMasterSettings(graph: TimelineGraph, settings: MasterSettings): void {
  applyChannelSettings(graph.master, settings, settings.volume)
}

/** Must be called when the editor closes/navigates away, same discipline as
 * mixerEngine's disconnectMixGraph - otherwise the processing graph (silent
 * but allocated) stays alive across repeated open/close cycles. */
export function disconnectTimelineGraph(graph: TimelineGraph): void {
  for (const ch of graph.lanes) disconnectChannel(ch)
  disconnectChannel(graph.master)
}

import type { MidiNote } from './miniMidiPlayer'

export interface ScheduledClip {
  laneIndex: number
  type?: 'audio' | 'midi'
  buffer?: AudioBuffer
  notes?: MidiNote[]
  timelineStart: number
  trimStart: number
  trimEnd: number
  fadeInDuration?: number
  fadeOutDuration?: number
  stretchFactor?: number
  instrument?: OscillatorType | 'piano'
}

/**
 * The gains of one lane over time: its own volume, multiplied by the override of the section the playhead is in.
 * Sections only name whether a lane sounds different; the lane's own settings stay the baseline.
 */
export function laneGainAt(base: number, sections: Section[] | undefined, laneId: string, atSec: number, automation?: readonly AutomationPoint[]): number {
  const curve = automationAt(automation, atSec)
  if (!sections) return base * curve
  const section = sections.find((s) => atSec >= s.startSec && atSec < s.endSec)
  const override = section?.overrides?.[laneId]
  if (override?.muted) return 0
  const factor = typeof override?.volume === 'number' && override.volume >= 0 ? override.volume : 1
  return base * factor * curve
}

/** Writes a lane's gain at each section boundary (and at the start) so overrides are heard during playback. */
export function scheduleSectionAutomation(
  graph: TimelineGraph,
  laneSettings: ChannelSettings[],
  laneIds: string[],
  sections: Section[] | undefined,
  anySolo: boolean,
  playFromSec: number,
  ctxStartTime: number,
  untilSec: number,
  laneAutomations?: readonly (readonly AutomationPoint[] | undefined)[],
): void {
  const hasSections = !!sections && sections.length > 0
  const hasAutomation = !!laneAutomations?.some((p) => p !== undefined && p.length > 0)
  if (!hasSections && !hasAutomation) return
  const boundaries = hasSections ? [...new Set(sections!.flatMap((s) => [s.startSec, s.endSec]))].sort((a, b) => a - b) : []
  laneSettings.forEach((settings, i) => {
    const laneId = laneIds[i]
    const channel = graph.lanes[i]
    if (!laneId || !channel) return
    const points = (laneAutomations?.[i] ?? [])
      .filter((p) => p.timeSec > playFromSec && p.timeSec < untilSec)
      .sort((a, b) => a.timeSec - b.timeSec)
    if (!hasSections && points.length === 0) return
    const base = effectiveLaneGain(settings, anySolo)
    const gain = channel.volumeGain.gain
    const valueAt = (sec: number): number => laneGainAt(base, sections, laneId, sec, laneAutomations?.[i])
    gain.setValueAtTime(valueAt(playFromSec), ctxStartTime)
    // Events in time order: a section boundary is a step, an automation point is the end of a linear ramp.
    const events: { t: number; step: boolean }[] = [
      ...boundaries.map((t) => ({ t, step: true })),
      ...points.map((p) => ({ t: p.timeSec, step: false })),
    ].sort((a, b) => a.t - b.t || Number(a.step) - Number(b.step))
    for (const event of events) {
      if (event.t <= playFromSec || event.t >= untilSec) continue
      const at = ctxStartTime + (event.t - playFromSec)
      if (event.step) gain.setValueAtTime(valueAt(event.t), at)
      else gain.linearRampToValueAtTime(valueAt(event.t), at)
    }
  })
}

export interface TimelinePlaybackHandle {
  stop(): void
}

/** A piano note from the sampled piano: the nearest sample, pitch-shifted, with a short attack and a ring-out. */
function pianoVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  when: number,
  duration: number,
  velocity: number,
): { source: AudioBufferSourceNode; gain: GainNode } | null {
  const sample = pianoSampleFor(midi)
  if (!sample) return null
  const source = ctx.createBufferSource()
  source.buffer = sample.buffer
  source.playbackRate.value = sample.rate
  const gain = ctx.createGain()
  const level = Math.max(0.0001, (Math.max(1, velocity) / 127) * 0.8)
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.linearRampToValueAtTime(level, when + 0.006)
  gain.gain.setValueAtTime(level, Math.max(when + 0.006, when + duration))
  gain.gain.linearRampToValueAtTime(0, when + duration + 0.35)
  source.connect(gain)
  gain.connect(destination)
  source.start(when)
  source.stop(when + duration + 0.4)
  return { source, gain }
}

/** A deterministic noise buffer per context, for the snare and the hat. */
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx)
  if (cached) return cached
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 0.25)), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let state = 0x1234567
  for (let i = 0; i < data.length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    data[i] = (state / 0xffffffff) * 2 - 1
  }
  noiseBuffers.set(ctx, buffer)
  return buffer
}

/**
 * A General-MIDI-style drum voice for notes on channel 10: a sine-sweep kick, a noise-and-body snare, a high-passed
 * noise hat. Returns the sources it started (for stop()), or null for a drum number it does not know (the caller
 * then plays it as an ordinary note).
 */
/** One drum hit (GM pitch) at an audio-clock time; exported for the Harmony workspace's backing player. */
export function drumVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  when: number,
  velocity: number,
): { sources: (AudioBufferSourceNode | OscillatorNode)[] } | null {
  const level = Math.max(0.0001, Math.min(1, Math.max(1, velocity) / 127))
  if (midi === 35 || midi === 36) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(150, when)
    osc.frequency.exponentialRampToValueAtTime(45, when + 0.12)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(level * 0.9, when)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.3)
    osc.connect(gain)
    gain.connect(destination)
    osc.start(when)
    osc.stop(when + 0.32)
    return { sources: [osc] }
  }
  const noise = (highpassHz: number, decay: number, peak: number): { sources: (AudioBufferSourceNode | OscillatorNode)[] } => {
    const source = ctx.createBufferSource()
    source.buffer = noiseBuffer(ctx)
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = highpassHz
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(level * peak, when)
    gain.gain.exponentialRampToValueAtTime(0.0001, when + decay)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(destination)
    source.start(when)
    source.stop(when + decay + 0.02)
    return { sources: [source] }
  }
  if (midi === 38 || midi === 40) {
    const hit = noise(1400, 0.18, 0.55)
    const body = ctx.createOscillator()
    body.type = 'triangle'
    body.frequency.setValueAtTime(180, when)
    const bodyGain = ctx.createGain()
    bodyGain.gain.setValueAtTime(level * 0.3, when)
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.1)
    body.connect(bodyGain)
    bodyGain.connect(destination)
    body.start(when)
    body.stop(when + 0.12)
    return { sources: [...hit.sources, body] }
  }
  if (midi === 42 || midi === 44 || midi === 46) return noise(6500, 0.05, 0.3)
  return null
}

export function scheduleTimeline(
  graph: TimelineGraph,
  clips: ScheduledClip[],
  playFromSec: number,
  ctxStartTime: number,
  onEnded: () => void,
  /** Timeline second where this pass stops (a loop's end); clips are cut there. */
  untilSec = Infinity,
  /** Lane settings, ids and sections: when given, per-section overrides are written onto the lane gains. */
  automation?: { laneSettings: ChannelSettings[]; laneIds: string[]; sections?: Section[]; laneAutomations?: readonly (readonly AutomationPoint[] | undefined)[] },
): TimelinePlaybackHandle {
  const ctx = graph.ctx as AudioContext
  if (automation) {
    const anySolo = automation.laneSettings.some((s) => s.solo)
    scheduleSectionAutomation(graph, automation.laneSettings, automation.laneIds, automation.sections, anySolo, playFromSec, ctxStartTime, untilSec, automation.laneAutomations)
  }
  const sources: (AudioBufferSourceNode | OscillatorNode)[] = []
  const fadeGains: GainNode[] = []
  let lastEnd = -Infinity
  let lastSrc: AudioBufferSourceNode | null = null

  for (const clip of clips) {
    const sf = clip.stretchFactor || 1.0
    const stretchedTrimStart = clip.trimStart * sf
    const stretchedTrimEnd = clip.trimEnd * sf
    const clipDuration = stretchedTrimEnd - stretchedTrimStart
    const clipTimelineEnd = clip.timelineStart + clipDuration
    if (clipDuration <= 0 || clipTimelineEnd <= playFromSec || clip.timelineStart >= untilSec) continue

    let when: number
    let offset: number
    let duration: number
    if (clip.timelineStart >= playFromSec) {
      when = ctxStartTime + (clip.timelineStart - playFromSec)
      offset = stretchedTrimStart
      duration = clipDuration
    } else {
      when = ctxStartTime
      offset = stretchedTrimStart + (playFromSec - clip.timelineStart)
      duration = clipTimelineEnd - playFromSec
    }

    if (clip.type === 'midi' && clip.notes) {
      // Schedule MIDI notes
      for (const note of clip.notes) {
        const noteStart = note.startSec * sf
        const noteEnd = noteStart + note.durationSec * sf
        
        // Note is completely trimmed out
        if (noteEnd <= stretchedTrimStart || noteStart >= stretchedTrimEnd) continue
        
        const noteTimelineStart = clip.timelineStart + (noteStart - stretchedTrimStart)
        const noteTimelineEnd = clip.timelineStart + (noteEnd - stretchedTrimStart)
        
        // Clamp to clip bounds
        const actualTimelineStart = Math.max(clip.timelineStart, noteTimelineStart)
        const actualTimelineEnd = Math.min(clipTimelineEnd, noteTimelineEnd, untilSec) // also cut at the end of this pass
        
        if (actualTimelineEnd <= playFromSec || actualTimelineStart >= untilSec) continue // already played, or after the cut
        
        const noteDuration = actualTimelineEnd - actualTimelineStart
        const noteWhen = actualTimelineStart >= playFromSec 
          ? ctxStartTime + (actualTimelineStart - playFromSec)
          : ctxStartTime
          
        const actualPlayDuration = actualTimelineStart >= playFromSec
          ? noteDuration
          : actualTimelineEnd - playFromSec
          
        if (actualPlayDuration <= 0) continue

        if (note.channel === 10) {
          const drum = drumVoice(ctx, graph.lanes[clip.laneIndex].input, note.note, noteWhen, note.velocity)
          if (drum) {
            for (const source of drum.sources) sources.push(source)
            if (actualTimelineEnd > lastEnd) {
              lastEnd = actualTimelineEnd
              lastSrc = drum.sources[drum.sources.length - 1] as unknown as AudioBufferSourceNode
            }
            continue
          }
        }

        if (clip.instrument === 'piano') {
          const voice = pianoVoice(ctx, graph.lanes[clip.laneIndex].input, note.note, noteWhen, actualPlayDuration, note.velocity)
          if (voice) {
            sources.push(voice.source)
            fadeGains.push(voice.gain)
            if (actualTimelineEnd > lastEnd) {
              lastEnd = actualTimelineEnd
              lastSrc = voice.source
            }
            continue
          }
          // samples still loading or failed: the oscillator voice below covers it
        }

        const osc = ctx.createOscillator()
        osc.type = clip.instrument === 'piano' ? 'triangle' : clip.instrument || 'sawtooth'
        osc.frequency.value = 440 * Math.pow(2, (note.note - 69) / 12)
        
        const noteGain = ctx.createGain()
        // Basic ADSR envelope
        const att = Math.min(0.01, actualPlayDuration / 2)
        const rel = Math.min(0.05, actualPlayDuration / 2)
        noteGain.gain.setValueAtTime(0, noteWhen)
        noteGain.gain.linearRampToValueAtTime(note.velocity * 0.3, noteWhen + att)
        noteGain.gain.setValueAtTime(note.velocity * 0.3, Math.max(noteWhen + att, noteWhen + actualPlayDuration - rel))
        noteGain.gain.linearRampToValueAtTime(0, noteWhen + actualPlayDuration)
        
        osc.connect(noteGain)
        noteGain.connect(graph.lanes[clip.laneIndex].input)
        
        osc.start(noteWhen)
        osc.stop(noteWhen + actualPlayDuration)
        
        sources.push(osc)
        fadeGains.push(noteGain)
        
        if (actualTimelineEnd > lastEnd) {
          lastEnd = actualTimelineEnd
          lastSrc = osc as unknown as AudioBufferSourceNode
        }
      }
      continue // Skip audio buffer logic
    }

    if (!clip.buffer) continue
    
    // A negative offset is a RangeError in AudioBufferSourceNode.start(), which
    // would abort scheduling half-way and leave already-started sources unstoppable.
    offset = Math.min(Math.max(0, offset), Math.max(0, clip.buffer.duration - 0.001))
    duration = Math.max(0, Math.min(duration, clip.buffer.duration - offset, untilSec - Math.max(playFromSec, clip.timelineStart)))
    if (duration <= 0) continue

    const src = ctx.createBufferSource()
    src.buffer = clip.buffer

    const fadeGain = ctx.createGain()
    const inFadeSec = Math.min(Math.max(0.005, clip.fadeInDuration || 0.015), clipDuration / 2)
    const outFadeSec = Math.min(Math.max(0.005, clip.fadeOutDuration || 0.015), clipDuration / 2)

    const absStart = clip.timelineStart
    const absFadeInEnd = absStart + inFadeSec
    const absFadeOutStart = clipTimelineEnd - outFadeSec
    const absEnd = clipTimelineEnd

    const toCtxTime = (t: number) => ctxStartTime + (t - playFromSec)

    if (playFromSec <= absStart) {
      fadeGain.gain.setValueAtTime(0, toCtxTime(absStart))
      fadeGain.gain.linearRampToValueAtTime(1, toCtxTime(absFadeInEnd))
      fadeGain.gain.setValueAtTime(1, toCtxTime(absFadeOutStart))
      fadeGain.gain.linearRampToValueAtTime(0, toCtxTime(absEnd))
    } else {
      let initialGain = 1.0
      if (playFromSec < absFadeInEnd) {
        initialGain = (playFromSec - absStart) / inFadeSec
      } else if (playFromSec > absFadeOutStart) {
        initialGain = Math.max(0, 1.0 - (playFromSec - absFadeOutStart) / outFadeSec)
      }
      fadeGain.gain.setValueAtTime(initialGain, ctxStartTime)

      if (playFromSec < absFadeInEnd) {
        fadeGain.gain.linearRampToValueAtTime(1, toCtxTime(absFadeInEnd))
      }
      if (playFromSec < absFadeOutStart) {
        fadeGain.gain.setValueAtTime(1, Math.max(ctxStartTime, toCtxTime(absFadeOutStart)))
      }
      if (playFromSec < absEnd) {
        fadeGain.gain.linearRampToValueAtTime(0, Math.max(ctxStartTime, toCtxTime(absEnd)))
      }
    }

    src.connect(fadeGain)
    fadeGain.connect(graph.lanes[clip.laneIndex].input)
    src.start(when, offset, duration)
    sources.push(src)
    fadeGains.push(fadeGain)

    if (Math.min(clipTimelineEnd, untilSec) > lastEnd) {
      lastEnd = Math.min(clipTimelineEnd, untilSec)
      lastSrc = src
    }
  }

  if (lastSrc) lastSrc.onended = () => onEnded()

  return {
    stop() {
      for (const src of sources) {
        src.onended = null
        try { src.stop() } catch {}
        src.disconnect()
      }
      for (const g of fadeGains) {
        try { g.disconnect() } catch {}
      }
    },
  }
}

// Export renders past the last clip so reverb and delay can ring out, then
// cuts the file where the tail drops below -80 dBFS. A tail still sounding
// at the end of the render is faded instead: briefly when only a quiet
// residue is left, and over seconds when it is still loud, which is what a
// long feedback delay cut at the cap looks like (2 s at 0.95 feedback is
// about -7 dB after 30 s and needs minutes to reach -80 dB).
const MAX_EXPORT_TAIL_SEC = 30
const TAIL_SILENCE = 1e-4
const TAIL_FADE_SEC = 0.05
/** Peak over the last 100 ms above which a cut tail counts as loud (-40 dBFS). */
const LOUD_TAIL = 1e-2
const LOUD_TAIL_FADE_SEC = 3

export function exportTailSeconds(laneSettings: ChannelSettings[], masterSettings: MasterSettings): number {
  const anySolo = laneSettings.some((s) => s.solo)
  const audible = laneSettings.filter((s) => effectiveLaneGain(s, anySolo) > 0)
  const laneTail = Math.max(0, ...audible.map(effectTailSeconds))
  return Math.min(MAX_EXPORT_TAIL_SEC, laneTail + effectTailSeconds(masterSettings))
}

/** One past the last sample above `threshold` in any channel, or 0. */
export function audibleLength(channels: Float32Array[], threshold: number): number {
  let end = 0
  for (const data of channels) {
    for (let i = data.length - 1; i >= end; i--) {
      if (Math.abs(data[i]) > threshold) {
        end = i + 1
        break
      }
    }
  }
  return end
}

function trimTail(buf: AudioBuffer, contentFrames: number): AudioBuffer {
  if (buf.length <= contentFrames) return buf
  const channels = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c))
  const end = Math.max(contentFrames, audibleLength(channels, TAIL_SILENCE))
  if (end === buf.length) {
    const window = Math.min(Math.round(0.1 * buf.sampleRate), buf.length)
    let lastPeak = 0
    for (const data of channels) {
      for (let i = buf.length - window; i < buf.length; i++) lastPeak = Math.max(lastPeak, Math.abs(data[i]))
    }
    const loud = lastPeak > LOUD_TAIL
    const fade = Math.min(Math.round((loud ? LOUD_TAIL_FADE_SEC : TAIL_FADE_SEC) * buf.sampleRate), buf.length - contentFrames)
    for (const data of channels) {
      for (let i = 0; i < fade; i++) {
        const x = (i + 1) / fade
        // The long fade falls evenly in dB (to -60 dB, then 0 on the last
        // sample) so it does not stay loud and drop off at the very end.
        data[buf.length - fade + i] *= loud ? (x < 1 ? Math.pow(10, -3 * x) : 0) : 1 - x
      }
    }
    return buf
  }
  const out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length: end, sampleRate: buf.sampleRate })
  channels.forEach((data, c) => out.copyToChannel(data.subarray(0, end), c))
  return out
}

export interface RenderOptions {
  /** Called with a 0..1 fraction as the render passes its suspend points and at the end. */
  onProgress?: (fraction: number) => void
  /** Checked at every suspend point; true stops the render and rejects with Error('cancelled'). */
  isCancelled?: () => boolean
}

export async function renderTimeline(
  clips: ScheduledClip[],
  laneSettings: ChannelSettings[],
  masterSettings: MasterSettings,
  totalDurationSec: number,
  sampleRate: number,
  automation?: { laneIds: string[]; sections?: Section[]; laneAutomations?: readonly (readonly AutomationPoint[] | undefined)[] },
  options?: RenderOptions,
): Promise<AudioBuffer> {
  // A render with a piano clip waits for the samples, so the file sounds like the page does.
  if (clips.some((clip) => clip.type === 'midi' && clip.instrument === 'piano')) await loadPianoSamples()
  const contentFrames = Math.max(1, Math.ceil(totalDurationSec * sampleRate))
  const tailFrames = Math.ceil(exportTailSeconds(laneSettings, masterSettings) * sampleRate)
  const ctx = new OfflineAudioContext(2, contentFrames + tailFrames, sampleRate)
  const graph = buildTimelineGraph(ctx, laneSettings.length, getReverbImpulse(sampleRate))
  const anySolo = laneSettings.some((s) => s.solo)
  laneSettings.forEach((s, i) => applyLaneSettings(graph, i, s, effectiveLaneGain(s, anySolo)))
  applyMasterSettings(graph, masterSettings)
  if (automation) {
    scheduleSectionAutomation(graph, laneSettings, automation.laneIds, automation.sections, anySolo, 0, 0, Infinity, automation.laneAutomations)
  }

  for (const clip of clips) {
    const sf = clip.stretchFactor || 1.0
    const stretchedTrimStart = clip.trimStart * sf
    const stretchedTrimEnd = clip.trimEnd * sf
    const duration = stretchedTrimEnd - stretchedTrimStart
    const clipTimelineEnd = clip.timelineStart + duration
    if (duration <= 0) continue

    if (clip.type === 'midi' && clip.notes) {
      for (const note of clip.notes) {
        const noteStart = note.startSec * sf
        const noteEnd = noteStart + note.durationSec * sf
        if (noteEnd <= stretchedTrimStart || noteStart >= stretchedTrimEnd) continue
        
        const noteTimelineStart = clip.timelineStart + (noteStart - stretchedTrimStart)
        const noteTimelineEnd = clip.timelineStart + (noteEnd - stretchedTrimStart)
        
        const actualTimelineStart = Math.max(clip.timelineStart, noteTimelineStart)
        const actualTimelineEnd = Math.min(clipTimelineEnd, noteTimelineEnd)
        
        const noteDuration = actualTimelineEnd - actualTimelineStart
        if (noteDuration <= 0) continue

        if (note.channel === 10) {
          if (drumVoice(ctx, graph.lanes[clip.laneIndex].input, note.note, actualTimelineStart, note.velocity)) continue
        }

        if (clip.instrument === 'piano') {
          const voice = pianoVoice(ctx, graph.lanes[clip.laneIndex].input, note.note, actualTimelineStart, noteDuration, note.velocity)
          if (voice) continue
        }

        const osc = ctx.createOscillator()
        osc.type = clip.instrument === 'piano' ? 'triangle' : clip.instrument || 'sawtooth'
        osc.frequency.value = 440 * Math.pow(2, (note.note - 69) / 12)
        
        const noteGain = ctx.createGain()
        const att = Math.min(0.01, noteDuration / 2)
        const rel = Math.min(0.05, noteDuration / 2)
        noteGain.gain.setValueAtTime(0, actualTimelineStart)
        noteGain.gain.linearRampToValueAtTime(note.velocity * 0.3, actualTimelineStart + att)
        noteGain.gain.setValueAtTime(note.velocity * 0.3, Math.max(actualTimelineStart + att, actualTimelineStart + noteDuration - rel))
        noteGain.gain.linearRampToValueAtTime(0, actualTimelineStart + noteDuration)
        
        osc.connect(noteGain)
        noteGain.connect(graph.lanes[clip.laneIndex].input)
        
        osc.start(actualTimelineStart)
        osc.stop(actualTimelineStart + noteDuration)
      }
      continue
    }

    if (!clip.buffer) continue
    
    const src = ctx.createBufferSource()
    src.buffer = clip.buffer
    const fadeGain = ctx.createGain()
    
    const inFadeSec = Math.min(Math.max(0.005, clip.fadeInDuration || 0.015), duration / 2)
    const outFadeSec = Math.min(Math.max(0.005, clip.fadeOutDuration || 0.015), duration / 2)
    
    const absStart = clip.timelineStart
    const absFadeInEnd = absStart + inFadeSec
    const absFadeOutStart = clip.timelineStart + duration - outFadeSec
    const absEnd = clip.timelineStart + duration
    
    fadeGain.gain.setValueAtTime(0, absStart)
    fadeGain.gain.linearRampToValueAtTime(1, absFadeInEnd)
    fadeGain.gain.setValueAtTime(1, absFadeOutStart)
    fadeGain.gain.linearRampToValueAtTime(0, absEnd)
    
    src.connect(fadeGain)
    fadeGain.connect(graph.lanes[clip.laneIndex].input)
    // Same guards as scheduleTimeline: never hand start() a negative offset or a
    // duration that runs past the buffer.
    const offset = Math.min(Math.max(0, stretchedTrimStart), Math.max(0, clip.buffer.duration - 0.001))
    const playDuration = Math.max(0, Math.min(duration, clip.buffer.duration - offset))
    if (playDuration <= 0) continue
    src.start(absStart, offset, playDuration)
  }
  // Suspend the render between slices so it can report progress and be cancelled; Web Audio resumes it.
  const times = options?.onProgress || options?.isCancelled ? progressTimes((contentFrames + tailFrames) / sampleRate, 8) : []
  return new Promise<AudioBuffer>((resolve, reject) => {
    let settled = false
    for (const [index, at] of times.entries()) {
      ctx.suspend(at).then(() => {
        if (settled) return
        if (options?.isCancelled?.()) {
          settled = true
          reject(new Error('cancelled'))
          return
        }
        options?.onProgress?.((index + 1) / (times.length + 1))
        void ctx.resume()
      }).catch(() => {})
    }
    ctx.startRendering().then((buffer) => {
      if (settled) return
      settled = true
      options?.onProgress?.(1)
      resolve(trimTail(buffer, contentFrames))
    }, (error) => {
      if (settled) return
      settled = true
      reject(error)
    })
  })
}
