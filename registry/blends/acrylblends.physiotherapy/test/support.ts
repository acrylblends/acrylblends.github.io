import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { after } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { createApp as boot } from '../src/app.ts'

/** Throwaway homes and databases live inside the project (`.acrylblends/` is ignored by git), because a sandboxed agent may not write to the system temp folder. */
export const scratch = join(fileURLToPath(new URL('..', import.meta.url)), '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })
const projectRoot = fileURLToPath(new URL('..', import.meta.url))

const stops: (() => Promise<void>)[] = []
after(() => Promise.all(stops.map((stop) => stop())))

/** Boots the whole app on a fresh SQLite file in a throwaway home, in process (no port). */
export async function booted() {
  const home = await mkdtemp(join(scratch, 'physio-test-'))
  const app = await boot(withPort(pinnedInstance(home, { root: projectRoot }), 0), {
    database: join(home, 'test.sqlite'),
    listen: false,
  })
  stops.push(async () => {
    await app.stop()
    await rm(home, { recursive: true, force: true })
  })
  return { ...app, home }
}

/** The first-run setup code for a fresh app home: from SETUP-CODE.txt, or PHYSIO_SETUP_CODE when that is set. */
export function readSetupCode(app: { home: string }): string {
  const env = (process.env.PHYSIO_SETUP_CODE ?? '').trim()
  if (env !== '') return env
  const file = join(app.home, 'SETUP-CODE.txt')
  if (!existsSync(file)) throw new Error('the setup code file is missing')
  return readFileSync(file, 'utf8').trim()
}

/** Creates the first admin account with the setup code and returns the session cookie. */
export async function setupAdmin(app: Awaited<ReturnType<typeof booted>>, email = 'team@physio-muster.example', password = 'richtig langes Passwort'): Promise<string> {
  const res = await app.root.router.request(
    '/admin/einrichten',
    formPost({ code: readSetupCode(app), name: 'Team Muster', email, password, password2: password }),
  )
  if (res.status !== 303) throw new Error(`setup failed with ${String(res.status)}: ${await res.text()}`)
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

/** A form POST with the Origin header csrf requires. */
export function formPost(data: Record<string, string>, cookie = '', extra: Record<string, string> = {}): RequestInit {
  const headers: Record<string, string> = { origin: 'http://localhost', ...extra }
  if (cookie !== '') headers.cookie = cookie
  return { method: 'POST', body: new URLSearchParams(data), headers }
}

/** The next date with the given ISO weekday (1 = Monday .. 7 = Sunday) at least `startOffset` days after `from`. */
export function nextWeekday(from: string, weekday: number, startOffset = 1): string {
  const [year, month, day] = from.split('-').map(Number) as [number, number, number]
  const base = new Date(Date.UTC(year, month - 1, day))
  for (let offset = startOffset; offset < startOffset + 14; offset += 1) {
    const candidate = new Date(base.getTime() + offset * 86_400_000)
    const iso = candidate.getUTCDay() === 0 ? 7 : candidate.getUTCDay()
    if (iso === weekday)
      return `${String(candidate.getUTCFullYear()).padStart(4, '0')}-${String(candidate.getUTCMonth() + 1).padStart(2, '0')}-${String(candidate.getUTCDate()).padStart(2, '0')}`
  }
  throw new Error('no such weekday found')
}

/** A multipart form POST with the Origin header csrf requires (for file uploads). */
export function formDataPost(data: Record<string, string | { filename: string; bytes: Uint8Array; type?: string }>, cookie = ''): RequestInit {
  const form = new FormData()
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string') form.append(key, value)
    else form.append(key, new File([value.bytes as BlobPart], value.filename, { type: value.type ?? 'application/octet-stream' }))
  }
  const headers: Record<string, string> = { origin: 'http://localhost' }
  if (cookie !== '') headers.cookie = cookie
  return { method: 'POST', body: form, headers }
}
