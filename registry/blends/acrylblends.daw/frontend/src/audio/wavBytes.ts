/**
 * WAV as bytes, from channel data (no Blob, no AudioBuffer): the encoder the main thread and the encode worker share.
 * 16-bit PCM with the RIFF/WAVE header and, when there is metadata, a LIST/INFO chunk before the samples.
 */
export interface WavMeta {
  title?: string
  artist?: string
  date?: string
  comment?: string
  software?: string
}

function u32(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]
}

/** A LIST/INFO chunk (id + UTF-8 text + NUL, padded to even) for the metadata fields that are set; null if none. */
export function wavInfoChunk(meta?: WavMeta): Uint8Array | null {
  if (!meta) return null
  const body: number[] = []
  const add = (id: string, text: string | undefined): void => {
    if (!text || text.trim() === '') return
    const bytes = new TextEncoder().encode(text)
    body.push(...new TextEncoder().encode(id), ...u32(bytes.length + 1), ...bytes, 0)
    if ((bytes.length + 1) % 2 === 1) body.push(0)
  }
  add('INAM', meta.title)
  add('IART', meta.artist)
  add('ICRD', meta.date)
  add('ICMT', meta.comment)
  add('ISFT', meta.software)
  if (body.length === 0) return null
  return new Uint8Array([...new TextEncoder().encode('LIST'), ...u32(4 + body.length), ...new TextEncoder().encode('INFO'), ...body])
}

/** The WAV file of these channels, as bytes. */
export function encodeWavBytes(channels: readonly Float32Array[], sampleRate: number, meta?: WavMeta): Uint8Array<ArrayBuffer> {
  const numChannels = Math.max(1, channels.length)
  const numFrames = channels[0]?.length ?? 0
  const blockAlign = numChannels * 2
  const dataSize = numFrames * blockAlign
  const info = wavInfoChunk(meta)
  const infoLength = info?.length ?? 0
  const out = new Uint8Array(44 + infoLength + dataSize)
  const view = new DataView(out.buffer)

  const writeString = (at: number, text: string): void => { for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i)) }
  writeString(0, 'RIFF')
  view.setUint32(4, 36 + infoLength + dataSize, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  const dataAt = 36 + infoLength
  writeString(dataAt, 'data')
  view.setUint32(dataAt + 4, dataSize, true)
  if (info) out.set(info, 36)

  let offset = 44 + infoLength
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch]?.[i] ?? 0))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += 2
    }
  }
  return out
}
