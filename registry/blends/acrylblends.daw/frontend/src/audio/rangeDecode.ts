/**
 * Decode a long recording by the range its clips use, not the whole file. A WAV is read with range requests (RIFF
 * header first, then only the bytes used by the clips' trims plus a margin, a fresh header in front). Any other
 * format (MP3, FLAC, OGG…) asks the engine for an excerpt: `/api/tracks/:id/excerpt?start&end` decodes that range with
 * ffmpeg and answers a WAV (204 for short recordings, 501 without ffmpeg). The result is stored under `<url>#<fromSec>`
 * and the clip maths subtracts fromSec. Anything unusual (warped clips, a short file, a range covering most of the
 * file, no ffmpeg, a server that cannot range) returns null and the caller decodes the whole file as before.
 */
import { getSharedAudioCtx } from '../composables/audioPlayback'
import { decodeStem } from './mixerEngine'
import { buildWavHeader, parseWavInfo, wavByteRange, type WavInfo } from './wavRange'
import { WINDOW_AHEAD_SEC, WINDOW_SEC, windowsNeeded, type WindowPlan } from './windowPlan'

export interface ClipForDecode {
  trimStart?: number
  trimEnd?: number
  warpEnabled?: boolean
  originalBpm?: number
}

export interface DecodedRange {
  key: string
  buffer: AudioBuffer
  fromSec: number
}

const MARGIN_SEC = 2

export async function decodeRangedWav(url: string, clips: readonly ClipForDecode[]): Promise<DecodedRange | null> {
  if (clips.some((clip) => clip.warpEnabled && clip.originalBpm)) return null
  const minTrim = Math.min(...clips.map((clip) => Math.max(0, Number(clip.trimStart) || 0)))
  const maxTrim = Math.max(...clips.map((clip) => Number(clip.trimEnd) || 0))
  try {
    const headRes = await fetch(url, { headers: { Range: 'bytes=0-65535' } })
    if (headRes.status === 206) {
      const info = parseWavInfo(new Uint8Array(await headRes.arrayBuffer()))
      if (info) {
        // A WAV: its own bytes are the most exact slice (no decoding server-side).
        if (info.durationSec < 60) return null
        const fromSec = Math.max(0, minTrim - MARGIN_SEC)
        const toSec = Math.min(info.durationSec, maxTrim + MARGIN_SEC)
        if (toSec - fromSec >= info.durationSec * 0.75) return null
        const range = wavByteRange(info, fromSec, toSec)
        if (!range) return null
        const res = await fetch(url, { headers: { Range: `bytes=${range.byteFrom}-${range.byteTo - 1}` } })
        if (res.status !== 206) return null
        const slice = new Uint8Array(await res.arrayBuffer())
        const header = buildWavHeader(info, slice.byteLength)
        const wav = new Uint8Array(header.byteLength + slice.byteLength)
        wav.set(header, 0)
        wav.set(slice, header.byteLength)
        const buffer = await getSharedAudioCtx().decodeAudioData(wav.buffer)
        return { key: `${url}#${range.fromSec}`, buffer, fromSec: range.fromSec }
      }
    } else {
      // 200 means the server sent the whole file (no range support): do not read it here, the whole decode follows.
      await headRes.body?.cancel?.()
    }
  } catch {
    return null
  }
  // Not a WAV (or no range support): the engine can cut a WAV excerpt of the used range from any format it reads.
  return decodeEngineExcerpt(url, Math.max(0, minTrim - MARGIN_SEC), maxTrim > 0 ? maxTrim + MARGIN_SEC : 0)
}

/** A WAV of [startSec, endSec) from the engine's /excerpt endpoint (204 short, 501 no ffmpeg → full decode). */
async function decodeEngineExcerpt(url: string, startSec: number, endSec: number): Promise<DecodedRange | null> {
  if (!(endSec > startSec)) return null
  const match = /\/api\/tracks\/(\d+)\/audio(?:\?.*)?$/.exec(url)
  if (!match) return null
  try {
    const res = await fetch(`/api/tracks/${match[1]}/excerpt?start=${startSec.toFixed(3)}&end=${endSec.toFixed(3)}`)
    if (res.status !== 200) return null
    const bytes = await res.arrayBuffer()
    const buffer = await getSharedAudioCtx().decodeAudioData(bytes)
    return { key: `${url}#${startSec}`, buffer, fromSec: startSec }
  } catch {
    return null
  }
}

/** The buffer a source needs: the used range for a long WAV, the whole file otherwise (key = url, or `url#from`). */
export async function loadSourceBuffer(url: string, clips: readonly ClipForDecode[]): Promise<{ key: string; buffer: AudioBuffer }> {
  const ranged = await decodeRangedWav(url, clips)
  if (ranged) return { key: ranged.key, buffer: ranged.buffer }
  return { key: url, buffer: await decodeStem(url) }
}

// ---- windowed decoding: a long used range (over WINDOW_FROM_SEC) is fetched a window at a time while the playhead advances ----
/** A used range longer than this is decoded in windows (WINDOW_SEC each), not in one buffer. */
const WINDOW_FROM_SEC = 60

const wavInfos = new Map<string, WavInfo | null>()
/** The WAV header of a URL, read once (Range 0-65535); null when the source is not a WAV or cannot be ranged. */
async function wavInfoFor(url: string): Promise<WavInfo | null> {
  if (wavInfos.has(url)) return wavInfos.get(url) ?? null
  try {
    const headRes = await fetch(url, { headers: { Range: 'bytes=0-65535' } })
    if (headRes.status !== 206) { await headRes.body?.cancel?.(); wavInfos.set(url, null); return null }
    const info = parseWavInfo(new Uint8Array(await headRes.arrayBuffer()))
    wavInfos.set(url, info)
    return info
  } catch {
    wavInfos.set(url, null)
    return null
  }
}

async function sliceWav(url: string, info: WavInfo, fromSec: number, toSec: number): Promise<DecodedRange | null> {
  const range = wavByteRange(info, fromSec, toSec)
  if (!range) return null
  const res = await fetch(url, { headers: { Range: `bytes=${range.byteFrom}-${range.byteTo - 1}` } })
  if (res.status !== 206) return null
  const slice = new Uint8Array(await res.arrayBuffer())
  const header = buildWavHeader(info, slice.byteLength)
  const wav = new Uint8Array(header.byteLength + slice.byteLength)
  wav.set(header, 0)
  wav.set(slice, header.byteLength)
  const buffer = await getSharedAudioCtx().decodeAudioData(wav.buffer)
  return { key: `${url}#${range.fromSec}`, buffer, fromSec: range.fromSec }
}

/** Decode an explicit source range [fromSec, toSec): WAV bytes by range, anything else through the engine excerpt. */
export async function decodeRange(url: string, fromSec: number, toSec: number): Promise<DecodedRange | null> {
  if (!(toSec > fromSec)) return null
  try {
    const info = await wavInfoFor(url)
    if (info) return await sliceWav(url, info, fromSec, toSec)
    return await decodeEngineExcerpt(url, Math.max(0, fromSec), toSec)
  } catch {
    return null
  }
}

const plans = new Map<string, WindowPlan>()
const loadingWindows = new Set<string>()

/** Forget the windowed plans of the project that was open (a new project load calls this first). */
export function resetWindowPlans(): void {
  plans.clear()
  loadingWindows.clear()
}

/** The sources decoded in windows right now (for Diagnostics / tests). */
export function windowedSources(): WindowPlan[] {
  return [...plans.values()]
}

export interface LoadedWindow {
  key: string
  buffer: AudioBuffer
  /** The nominal window start (a WAV window may start a hair before, frame-aligned). */
  start: number
  url: string
}

const rangeOf = (clips: readonly ClipForDecode[]): { fromSec: number; toSec: number } => {
  const minTrim = Math.min(...clips.map((clip) => Math.max(0, Number(clip.trimStart) || 0)))
  const maxTrim = Math.max(...clips.map((clip) => Number(clip.trimEnd) || 0))
  return { fromSec: Math.max(0, minTrim - MARGIN_SEC), toSec: maxTrim > 0 ? maxTrim + MARGIN_SEC : 0 }
}

/**
 * The buffers a source needs at load: a windowed source (used range over 60 s) gives only its first window; a
 * medium used range gives its used range; anything else is decoded whole. Falls back to the one-shot paths when
 * the window fetch is not possible (no range support, no ffmpeg).
 */
export async function loadSourceBuffers(url: string, clips: readonly ClipForDecode[]): Promise<{ key: string; buffer: AudioBuffer }[]> {
  const warped = clips.some((clip) => clip.warpEnabled && clip.originalBpm)
  if (!warped) {
    const { fromSec, toSec } = rangeOf(clips)
    if (toSec - fromSec > WINDOW_FROM_SEC) {
      const first = await decodeRange(url, fromSec, Math.min(toSec, fromSec + WINDOW_SEC))
      if (first) {
        plans.set(url, { url, fromSec, toSec, windowSec: WINDOW_SEC, loaded: new Set([fromSec]) })
        return [{ key: first.key, buffer: first.buffer }]
      }
    }
  }
  const ranged = await decodeRangedWav(url, clips)
  if (ranged) return [{ key: ranged.key, buffer: ranged.buffer }]
  return [{ key: url, buffer: await decodeStem(url) }]
}

/** The windows the playhead needs now or within its look-ahead; each is fetched and decoded once. */
export async function ensureWindows(playheadSec: number, aheadSec = WINDOW_AHEAD_SEC): Promise<LoadedWindow[]> {
  const jobs: Promise<LoadedWindow | null>[] = []
  for (const plan of plans.values()) {
    for (const window of windowsNeeded(plan, playheadSec, aheadSec)) {
      const id = `${plan.url}#${window.start}`
      if (loadingWindows.has(id)) continue
      loadingWindows.add(id)
      jobs.push((async () => {
        try {
          const decoded = await decodeRange(plan.url, window.start, window.end)
          if (!decoded) return null
          plan.loaded.add(window.start)
          return { key: decoded.key, buffer: decoded.buffer, start: window.start, url: plan.url }
        } finally {
          loadingWindows.delete(id)
        }
      })())
    }
  }
  const results = await Promise.all(jobs)
  return results.filter((item): item is LoadedWindow => item !== null)
}

/** Every remaining window of every plan: an export needs the whole used range. */
export async function loadAllWindows(): Promise<LoadedWindow[]> {
  return ensureWindows(-1e9, 1e12)
}
