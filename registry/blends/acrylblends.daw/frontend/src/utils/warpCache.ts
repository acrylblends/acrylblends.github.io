/**
 * Stretched (warped) clip buffers, kept between visits in IndexedDB.
 *
 * A warp is a full offline stretch of a clip; recomputing every one on each open made a project with warped audio slow
 * to start twice. The cache is keyed by the same `warpKey` the editor uses (source + original BPM + project BPM), so a
 * hit is exact. It is best-effort: a browser without IndexedDB, or a quota error, simply stretches again.
 */
const DB_NAME = 'acryldaw-warp'
const STORE = 'buffers'

interface StoredWarp {
  key: string
  sampleRate: number
  channels: Float32Array[]
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
}

/** A cached stretched buffer for this key, or null. */
export async function getCachedWarp(key: string, sampleRate: number): Promise<AudioBuffer | null> {
  const db = await openDb()
  if (!db) return null
  try {
    const row = await new Promise<StoredWarp | null>((resolve) => {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(key)
      request.onsuccess = () => resolve((request.result as StoredWarp | undefined) ?? null)
      request.onerror = () => resolve(null)
    })
    if (!row || row.sampleRate !== sampleRate || row.channels.length === 0) return null
    const length = row.channels[0].length
    const buffer = new AudioBuffer({ numberOfChannels: row.channels.length, length, sampleRate: row.sampleRate })
    row.channels.forEach((data, c) => buffer.copyToChannel(new Float32Array(data), c))
    return buffer
  } catch {
    return null
  } finally {
    db.close()
  }
}

/** Stores a stretched buffer under its key. */
export async function putCachedWarp(key: string, buffer: AudioBuffer): Promise<void> {
  const db = await openDb()
  if (!db) return
  try {
    const channels: Float32Array[] = []
    for (let c = 0; c < buffer.numberOfChannels; c += 1) channels.push(buffer.getChannelData(c).slice())
    const row: StoredWarp = { key, sampleRate: buffer.sampleRate, channels }
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(row)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    })
  } catch {
    // quota, or a private-mode store: the stretch simply happens again next time
  } finally {
    db.close()
  }
}

/** Empties the cache (a settings action, or when the library is cleared). */
export async function clearWarpCache(): Promise<void> {
  const db = await openDb()
  if (!db) return
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } finally {
    db.close()
  }
}
