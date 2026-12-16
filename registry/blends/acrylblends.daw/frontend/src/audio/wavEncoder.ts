/**
 * Encodes an AudioBuffer as a 16-bit PCM WAV Blob - no dependency needed, the standard interleave + 44-byte
 * RIFF/WAVE header technique. Optional metadata goes into a LIST/INFO chunk (title, artist, date, comment, software):
 * the tags a person's player or DAW shows.
 */
export interface WavMeta {
  title?: string
  artist?: string
  date?: string
  comment?: string
  software?: string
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

function u32(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]
}

function writeHeader(view: DataView, dataAt: number, numChannels: number, sampleRate: number, dataSize: number, infoLength: number): void {
  const blockAlign = numChannels * 2
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + infoLength + dataSize, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeString(view, dataAt, 'data')
  view.setUint32(dataAt + 4, dataSize, true)
}

export function encodeWav(buffer: AudioBuffer, meta?: WavMeta): Blob {
  const numChannels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const numFrames = buffer.length
  const blockAlign = numChannels * 2
  const dataSize = numFrames * blockAlign
  const info = wavInfoChunk(meta)
  const infoLength = info?.length ?? 0

  const arrayBuffer = new ArrayBuffer(44 + infoLength + dataSize)
  const view = new DataView(arrayBuffer)
  writeHeader(view, 36 + infoLength, numChannels, sampleRate, dataSize, infoLength)
  if (info) new Uint8Array(arrayBuffer, 36, infoLength).set(info)

  const channelData: Float32Array[] = []
  for (let ch = 0; ch < numChannels; ch++) channelData.push(buffer.getChannelData(ch))

  let offset = 44 + infoLength
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][i]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += 2
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' })
}

/** The same WAV, written in slices so a long mix does not freeze the page while it encodes. */
export async function encodeWavAsync(buffer: AudioBuffer, onProgress?: (done: number, total: number) => void, meta?: WavMeta): Promise<Blob> {
  const numChannels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const numFrames = buffer.length
  const blockAlign = numChannels * 2
  const dataSize = numFrames * blockAlign
  const info = wavInfoChunk(meta)
  const infoLength = info?.length ?? 0
  const arrayBuffer = new ArrayBuffer(44 + infoLength + dataSize)
  const view = new DataView(arrayBuffer)
  writeHeader(view, 36 + infoLength, numChannels, sampleRate, dataSize, infoLength)
  if (info) new Uint8Array(arrayBuffer, 36, infoLength).set(info)

  const channelData: Float32Array[] = []
  for (let ch = 0; ch < numChannels; ch++) channelData.push(buffer.getChannelData(ch))

  let offset = 44 + infoLength
  const slice = 20000
  for (let start = 0; start < numFrames; start += slice) {
    const end = Math.min(numFrames, start + slice)
    for (let i = start; i < end; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = Math.max(-1, Math.min(1, channelData[ch][i]))
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
        offset += 2
      }
    }
    onProgress?.(end, numFrames)
    // Let the page paint and handle input between slices.
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
  return new Blob([arrayBuffer], { type: 'audio/wav' })
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
}
