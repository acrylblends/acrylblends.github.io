/**
 * Ask the encoding worker for WAV/MP3 bytes. Resolves null when a worker cannot be made or the request fails, so the
 * caller falls back to the chunked main-thread encoder; the page is never left without an export.
 */
import type { WavMeta } from './wavBytes'

interface Job {
  resolve: (blob: Blob | null) => void
  reject: (error: Error) => void
  type: string
}

let worker: Worker | null = null
let unavailable = false
let nextId = 1
const pending = new Map<number, Job>()

function ensureWorker(): Worker | null {
  if (worker !== null) return worker
  if (unavailable || typeof Worker === 'undefined') return null
  try {
    worker = new Worker(new URL('./encodeWorker.ts', import.meta.url), { type: 'module' })
  } catch {
    unavailable = true
    return null
  }
  worker.onmessage = (event: MessageEvent<{ id: number; bytes?: ArrayBuffer; error?: string }>) => {
    const job = pending.get(event.data.id)
    if (!job) return
    pending.delete(event.data.id)
    if (event.data.error !== undefined || event.data.bytes === undefined) {
      job.reject(new Error(event.data.error ?? 'encoding failed'))
      return
    }
    job.resolve(new Blob([event.data.bytes], { type: job.type }))
  }
  worker.onerror = () => {
    for (const job of pending.values()) job.reject(new Error('the encoding worker stopped'))
    pending.clear()
  }
  return worker
}

/** Encode an AudioBuffer in the worker; resolves null when there is no worker or the request fails (fall back). */
export function encodeOffThread(format: 'wav' | 'mp3', buffer: AudioBuffer, kbps = 192, meta?: WavMeta): Promise<Blob | null> {
  const w = ensureWorker()
  if (w === null) return Promise.resolve(null)
  const channels: Float32Array[] = []
  for (let c = 0; c < buffer.numberOfChannels; c += 1) channels.push(buffer.getChannelData(c).slice())
  const transfer = channels.map((c) => c.buffer)
  const id = nextId++
  const type = format === 'wav' ? 'audio/wav' : 'audio/mpeg'
  return new Promise<Blob | null>((resolve) => {
    const timer = setTimeout(() => {
      if (pending.delete(id)) resolve(null)
    }, 120000)
    pending.set(id, {
      resolve: (blob) => { clearTimeout(timer); resolve(blob) },
      reject: () => { clearTimeout(timer); resolve(null) },
      type,
    })
    try {
      w.postMessage({ id, format, channels, sampleRate: buffer.sampleRate, kbps, meta }, transfer)
    } catch {
      clearTimeout(timer)
      pending.delete(id)
      resolve(null)
    }
  })
}
