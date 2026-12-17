/**
 * MP3 as bytes, from channel data: the encoder the encode worker (and a main-thread fallback) share. lamejs in,
 * ID3v2.4 tag in front.
 */
import { Mp3Encoder } from '@breezystack/lamejs'
import { id3Tag, type Id3Meta } from './id3'

function toInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length)
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]!))
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return out
}

/** The MP3 of these channels (at most two are used), with its id3 tag when there is metadata. */
export function encodeMp3Bytes(channels: readonly Float32Array[], sampleRate: number, kbps = 192, meta?: Id3Meta): Uint8Array<ArrayBuffer> {
  const count = Math.min(2, Math.max(1, channels.length))
  const left = toInt16(channels[0] ?? new Float32Array(0))
  const right = count > 1 ? toInt16(channels[1] ?? new Float32Array(0)) : undefined
  const encoder = new Mp3Encoder(count, sampleRate, kbps)
  const chunks: Uint8Array[] = []
  const frameSize = 1152
  for (let i = 0; i < left.length; i += frameSize) {
    const leftChunk = left.subarray(i, i + frameSize)
    const rightChunk = right ? right.subarray(i, i + frameSize) : undefined
    const buf = encoder.encodeBuffer(leftChunk, rightChunk)
    if (buf.length > 0) chunks.push(new Uint8Array(buf))
  }
  const end = encoder.flush()
  if (end.length > 0) chunks.push(new Uint8Array(end))
  const tag = id3Tag(meta)
  const out = new Uint8Array((tag?.length ?? 0) + chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  if (tag) { out.set(tag, at); at += tag.length }
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length }
  return out
}
