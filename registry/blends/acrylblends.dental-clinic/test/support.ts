import { mkdirSync } from 'node:fs'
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
  const home = await mkdtemp(join(scratch, 'dental-test-'))
  const app = await boot(withPort(pinnedInstance(home, { root: projectRoot }), 0), {
    database: join(home, 'test.sqlite'),
    listen: false,
  })
  stops.push(async () => {
    await app.stop()
    await rm(home, { recursive: true, force: true })
  })
  return app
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
