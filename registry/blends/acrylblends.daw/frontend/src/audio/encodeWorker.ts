/// <reference lib="webworker" />
/**
 * The encoding worker: WAV or MP3 bytes from transferred channel data, so the page never blocks while a mix encodes.
 * Messages: { id, format, channels, sampleRate, kbps?, meta? } in; { id, bytes } (transferred) out.
 */
import { encodeWavBytes, type WavMeta } from './wavBytes'
import { encodeMp3Bytes } from './mp3Bytes'

interface EncodeRequest {
  id: number
  format: 'wav' | 'mp3'
  channels: Float32Array[]
  sampleRate: number
  kbps?: number
  meta?: WavMeta
}

self.onmessage = (event: MessageEvent<EncodeRequest>) => {
  const { id, format, channels, sampleRate, kbps, meta } = event.data
  try {
    const bytes = format === 'wav' ? encodeWavBytes(channels, sampleRate, meta) : encodeMp3Bytes(channels, sampleRate, kbps ?? 192, meta)
    self.postMessage({ id, bytes: bytes.buffer }, { transfer: [bytes.buffer] })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
