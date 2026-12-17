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
import { buildWavHeader, parseWavInfo, wavByteRange } from './wavRange'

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
