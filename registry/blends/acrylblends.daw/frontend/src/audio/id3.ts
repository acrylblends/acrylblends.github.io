/**
 * A small ID3v2.4 tag for MP3 exports: title, artist, year, comment and the encoder name, as UTF-8 text frames.
 * The frames are TIT2, TPE1, TDRC (v2.4's year/date), COMM and TSSE; the tag is prepended to the encoded audio.
 */
export interface Id3Meta {
  title?: string
  artist?: string
  date?: string
  comment?: string
  software?: string
}

function synchsafe(size: number): number[] {
  return [(size >> 21) & 0x7f, (size >> 14) & 0x7f, (size >> 7) & 0x7f, size & 0x7f]
}

function be32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
}

function frame(id: string, text: string): number[] {
  const payload = [3, ...new TextEncoder().encode(text)] // 3 = UTF-8
  return [...new TextEncoder().encode(id), ...be32(payload.length), 0, 0, ...payload]
}

function commentFrame(text: string): number[] {
  // encoding, language "eng", empty description (NUL), text
  const payload = [3, 0x65, 0x6e, 0x67, 0, ...new TextEncoder().encode(text)]
  return [...new TextEncoder().encode('COMM'), ...be32(payload.length), 0, 0, ...payload]
}

/** The ID3v2.4 tag, or null when there is nothing to say. */
export function id3Tag(meta?: Id3Meta): Uint8Array | null {
  if (!meta) return null
  const frames: number[] = []
  if (meta.title?.trim()) frames.push(...frame('TIT2', meta.title))
  if (meta.artist?.trim()) frames.push(...frame('TPE1', meta.artist))
  if (meta.date?.trim()) frames.push(...frame('TDRC', meta.date))
  if (meta.comment?.trim()) frames.push(...commentFrame(meta.comment))
  if (meta.software?.trim()) frames.push(...frame('TSSE', meta.software))
  if (frames.length === 0) return null
  return new Uint8Array([...new TextEncoder().encode('ID3'), 4, 0, 0, ...synchsafe(frames.length), ...frames])
}
