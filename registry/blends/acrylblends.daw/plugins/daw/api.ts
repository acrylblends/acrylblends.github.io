/**
 * How the studio talks to its engine.
 *
 * The engine is the Python process in `backend/` (uvicorn, `app.main:app`). It owns the project, the tracks and the
 * generation queue; the studio is a browser app, so every read and every write goes through it. One place decides
 * where it is (`ACRYLDAW_API`, else `http://127.0.0.1:9123`), so the page, the agent's tools and the health check
 * all reach the same engine.
 */

/** Where the engine listens when nothing says otherwise. Not 9000: that is the port the upstream desktop build keeps. */
export const DEFAULT_API = 'http://127.0.0.1:9123'

/** The engine's base URL, without a trailing slash. */
export function apiBase(explicit?: string): string {
  const raw = (explicit ?? process.env.ACRYLDAW_API ?? DEFAULT_API).trim()
  return raw.replace(/\/+$/u, '')
}

/** A path on the engine, with the leading slash the engine's routes expect. */
export function apiPath(path: string): string {
  return path.startsWith('/') ? path : `/${path}`
}

/** One request to the engine. Throws `DawEngineError` when it answers with a status other than 2xx. */
export class DawEngineError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'DawEngineError'
    this.status = status
  }
}

/** Reads a FastAPI error body (`{detail}` or `{error}`) into one sentence. */
async function errorText(response: Response): Promise<string> {
  try {
    const body = (await response.clone().json()) as { detail?: unknown; error?: unknown }
    const detail = body.detail ?? body.error
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) return detail.map((part) => JSON.stringify(part)).join('; ')
    return JSON.stringify(body)
  } catch {
    return response.statusText || `HTTP ${response.status}`
  }
}

/** JSON in, JSON out. `init.body` is serialised when it is a plain object. */
export async function dawJson<T>(
  base: string,
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' }
  let body: string | undefined
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(init.body)
  }
  const response = await fetch(`${base}${apiPath(path)}`, {
    method: init.method ?? 'GET',
    headers,
    ...(body === undefined ? {} : { body }),
    ...(init.signal === undefined ? {} : { signal: init.signal }),
  })
  if (!response.ok) throw new DawEngineError(await errorText(response), response.status)
  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text === '' ? undefined : JSON.parse(text)) as T
}

/** Whether the engine answers at all: the app's own server may run while the Python process is down. */
export async function engineUp(base: string, timeoutMs = 800): Promise<boolean> {
  try {
    const response = await fetch(`${base}/api/system/resources`, {
      signal: AbortSignal.timeout(timeoutMs),
    })
    return response.ok
  } catch {
    return false
  }
}
