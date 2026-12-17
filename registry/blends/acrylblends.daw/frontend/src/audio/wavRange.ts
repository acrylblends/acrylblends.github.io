/**
 * WAV headers and byte ranges for streaming a long recording by its used part: read the RIFF header (from the first
 * bytes with a range request), work out where the samples a clip uses sit in the file, fetch just those bytes and put
 * a fresh 44-byte header in front. Import-free (the fetching lives in rangeDecode.ts), so the arithmetic has a test.
 */
export interface WavInfo {
  /** 1 = PCM, 3 = IEEE float. */
  audioFormat: number
  channels: number
  sampleRate: number
  bits: number
  blockAlign: number
  /** Where the sample data starts in the file. */
  dataOffset: number
  dataSize: number
  durationSec: number
}

const u16 = (b: Uint8Array, at: number): number => b[at]! | (b[at + 1]! << 8)
const u32 = (b: Uint8Array, at: number): number => (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0
const tag = (b: Uint8Array, at: number): string => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!)

/** The RIFF/WAVE header: format, channels, rate, bit depth, where the data is and how long it is. Null if not WAV. */
export function parseWavInfo(bytes: Uint8Array): WavInfo | null {
  if (bytes.length < 44 || tag(bytes, 0) !== 'RIFF' || tag(bytes, 8) !== 'WAVE') return null
  let at = 12
  let audioFormat = 0
  let channels = 0
  let sampleRate = 0
  let bits = 0
  let blockAlign = 0
  while (at + 8 <= bytes.length) {
    const id = tag(bytes, at)
    const size = u32(bytes, at + 4)
    if (id === 'fmt ' && at + 8 + 16 <= bytes.length) {
      audioFormat = u16(bytes, at + 8)
      channels = u16(bytes, at + 10)
      sampleRate = u32(bytes, at + 12)
      blockAlign = u16(bytes, at + 20)
      bits = u16(bytes, at + 22)
    } else if (id === 'data') {
      if (!channels || !sampleRate || !blockAlign) return null
      const dataOffset = at + 8
      const dataSize = Math.min(size, Math.max(0, bytes.length - dataOffset)) > 0 ? size : 0
      return { audioFormat, channels, sampleRate, bits, blockAlign, dataOffset, dataSize, durationSec: dataSize / blockAlign / sampleRate }
    }
    at += 8 + size + (size % 2)
  }
  return null
}

/** A 44-byte WAV header for the kept format and a data size. */
export function buildWavHeader(info: Pick<WavInfo, 'audioFormat' | 'channels' | 'sampleRate' | 'bits' | 'blockAlign'>, dataSize: number): Uint8Array {
  const out = new Uint8Array(44)
  const view = new DataView(out.buffer)
  const write = (at: number, text: string): void => { for (let i = 0; i < text.length; i += 1) view.setUint8(at + i, text.charCodeAt(i)) }
  write(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, info.audioFormat, true)
  view.setUint16(22, info.channels, true)
  view.setUint32(24, info.sampleRate, true)
  view.setUint32(28, info.sampleRate * info.blockAlign, true)
  view.setUint16(32, info.blockAlign, true)
  view.setUint16(34, info.bits, true)
  write(36, 'data')
  view.setUint32(40, dataSize, true)
  return out
}

export interface WavRange {
  /** The inclusive byte range to fetch from the file. */
  byteFrom: number
  byteTo: number
  /** The range as source seconds (frame-aligned: what the shorter buffer will start at). */
  fromSec: number
  toSec: number
}

/** The bytes of [fromSec, toSec) of the sample data, frame-aligned and clamped to the file; null when empty. */
export function wavByteRange(info: WavInfo, fromSec: number, toSec: number): WavRange | null {
  const frames = Math.floor(info.dataSize / info.blockAlign)
  const frameFrom = Math.max(0, Math.min(frames, Math.floor(fromSec * info.sampleRate)))
  const frameTo = Math.max(0, Math.min(frames, Math.ceil(toSec * info.sampleRate)))
  if (frameTo <= frameFrom) return null
  return {
    byteFrom: info.dataOffset + frameFrom * info.blockAlign,
    byteTo: info.dataOffset + frameTo * info.blockAlign,
    fromSec: frameFrom / info.sampleRate,
    toSec: frameTo / info.sampleRate,
  }
}
