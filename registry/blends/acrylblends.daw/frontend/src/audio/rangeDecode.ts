/**
 * Decode a long WAV recording by the range its clips use, not the whole file: read the RIFF header (range request),
 * work out the bytes used by the clips' trims plus a margin, fetch just those bytes, put a fresh header in front and
 * decode. The result is stored under `<url>#<fromSec>` and the clip maths subtracts fromSec. Anything unusual (not
 * WAV, no range support, warped clips, a short file, a range covering most of the file) returns null and the caller
 * decodes the whole file as before.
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
  try {
    const headRes = await fetch(url, { headers: { Range: 'bytes=0-65535' } })
    // 200 means the server sent the whole file (no range support): decode it whole as before
    if (headRes.status !== 206) { await headRes.body?.cancel?.(); return null }
    const head = new Uint8Array(await headRes.arrayBuffer())
    const info = parseWavInfo(head)
    if (!info || info.durationSec < 60) return null
    const minTrim = Math.min(...clips.map((clip) => Math.max(0, Number(clip.trimStart) || 0)))
    const maxTrim = Math.max(...clips.map((clip) => Math.min(info.durationSec, Number(clip.trimEnd) > 0 ? Number(clip.trimEnd) : info.durationSec)))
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
