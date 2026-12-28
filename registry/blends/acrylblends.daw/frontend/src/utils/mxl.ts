/**
 * A packed MusicXML file (`.mxl`) is a ZIP — usually one .musicxml and a META-INF/container.xml that names it.
 * This reads only what the viewer needs: the central directory, the named score entry (or the first .musicxml /
 * .xml), stored or deflated (the browser's own DecompressionStream does the inflate). Nothing else is extracted.
 */
interface ZipEntry {
  name: string
  method: number
  sizes: number
  compressed: number
  offset: number
}

export async function musicXmlFromMxl(data: ArrayBuffer): Promise<string> {
  const view = new DataView(data)
  const bytes = new Uint8Array(data)
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65536); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('not a ZIP (.mxl) file')
  const count = view.getUint16(eocd + 10, true)
  let at = view.getUint32(eocd + 16, true)
  const entries = new Map<string, ZipEntry>()
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) break
    const method = view.getUint16(at + 10, true)
    const compressed = view.getUint32(at + 20, true)
    const sizes = view.getUint32(at + 24, true)
    const nameLen = view.getUint16(at + 28, true)
    const extraLen = view.getUint16(at + 30, true)
    const commentLen = view.getUint16(at + 32, true)
    const offset = view.getUint32(at + 42, true)
    const name = new TextDecoder().decode(bytes.slice(at + 46, at + 46 + nameLen))
    entries.set(name, { name, method, sizes, compressed, offset })
    at += 46 + nameLen + extraLen + commentLen
  }
  const read = async (entry: ZipEntry): Promise<string> => {
    const view2 = new DataView(data)
    const nameLen = view2.getUint16(entry.offset + 26, true)
    const extraLen = view2.getUint16(entry.offset + 28, true)
    const start = entry.offset + 30 + nameLen + extraLen
    const slice = bytes.slice(start, start + entry.compressed)
    if (entry.method === 0) return new TextDecoder().decode(slice)
    if (entry.method !== 8) throw new Error(`the .mxl uses an unsupported compression method (${entry.method})`)
    const stream = new Blob([slice as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new TextDecoder().decode(await new Response(stream).arrayBuffer())
  }
  let target: string | undefined
  const container = entries.get('META-INF/container.xml')
  if (container) {
    const xml = await read(container)
    const match = /full-path="([^"]+)"/.exec(xml)
    if (match?.[1] && entries.has(match[1])) target = match[1]
  }
  if (target === undefined) {
    target = [...entries.keys()].find((name) => /\.musicxml$/i.test(name))
      ?? [...entries.keys()].find((name) => /\.xml$/i.test(name) && !/^META-INF\//i.test(name))
  }
  if (target === undefined) throw new Error('the .mxl file has no MusicXML score inside')
  return read(entries.get(target)!)
}
