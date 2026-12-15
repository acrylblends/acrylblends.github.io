/**
 * The studio's tools for the agent: what is running, what exists, and how to ask for a track.
 *
 * ACRYLDAW's whole state lives in its engine, so an agent that can only see a screenshot cannot work with it. These
 * tools read the engine and, where it is safe, write: list and create projects, list the library, look at the queue
 * and submit one ACE-Step generation. Everything else — arranging clips, mixing, training a style — is done in the
 * interface, which the door drives with `look` and `act`.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '../agent/index.ts'
import type { Tool } from '../agent/tools.ts'
import { apiBase, dawJson, engineUp } from '../daw/api.ts'
import { sketch, type SketchInput } from './sketch.ts'

const OBJECT = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})

const text = (description: string) => ({ type: 'string', description })
const integer = (description: string, minimum = 1, maximum = 10000) => ({
  type: 'integer',
  description,
  minimum,
  maximum,
})

const DOWN = {
  error: 'The ACRYLDAW engine is not running.',
  hint: 'Start it with backend/run.sh (or npm start, which starts it when backend/.venv exists). The interface loads without it; generating and browsing do not.',
}

/** The engine's URL from the same place the page and the backend row take it. */
const base = (): string => apiBase()

/** Runs a tool body only when the engine answers, so every tool says the same thing when it does not. */
async function withEngine<T>(run: (base: string) => Promise<T>): Promise<T | typeof DOWN> {
  const url = base()
  if (!(await engineUp(url))) return DOWN
  return run(url)
}

const CHANNEL = {
  volume: 1,
  muted: false,
  solo: false,
  pan: 0,
  eq: { low: 0, mid: 0, high: 0 },
  comp: { threshold: -24, ratio: 1 },
  reverb: { mix: 0 },
  filter: { enabled: false, type: 'lowpass', frequency: 22000, resonance: 1 },
  distortion: { enabled: false, amount: 0.5, mix: 0 },
  chorus: { enabled: false, rate: 1.5, depth: 0.002, mix: 0 },
  bitcrusher: { enabled: false, bits: 8, mix: 0 },
  delay: { enabled: false, time: 0.3, feedback: 0.4, mix: 0 },
}

/** An empty arrangement the editor can open and draw: two lanes, a master, a tempo. `data: {}` opens a blank page. */
function emptyProject(): Record<string, unknown> {
  const lane = (name: string, colorId: string) => ({
    id: crypto.randomUUID(),
    name,
    clips: [],
    settings: { ...CHANNEL },
    colorId,
  })
  const { pan: _pan, muted: _muted, solo: _solo, ...master } = CHANNEL
  return {
    version: 1,
    lanes: [lane('Track 1', 'purple'), lane('Track 2', 'blue')],
    master,
    pxPerSecond: 40,
    bpm: 120,
    snapEnabled: true,
  }
}

const mb = (bytes: unknown): number | null =>
  typeof bytes === 'number' && Number.isFinite(bytes) ? Math.round(bytes / (1024 * 1024)) : null

export function dawTools(ctx: Context): Tool[] {
  return [
    {
      description:
        'The studio at a glance: whether the engine is up, which model engines are installed and ready (ACE-Step, YuE2, Stable Audio, Demucs, ACE Music), the GPU and RAM it has, and how many jobs are queued or running. Ask this first; every other daw_ tool fails without the engine.',
      parameters: OBJECT({}),
      run: () =>
        withEngine(async (url) => {
          const [engines, resources, jobs] = await Promise.all([
            dawJson<{ engines: Record<string, { ready?: boolean; status?: string; on_disk?: number }> }>(url, '/api/engines'),
            dawJson<{ ram?: { total?: number } | null; vram?: { total?: number; used?: number; name?: string } | null }>(
              url,
              '/api/system/resources',
            ),
            dawJson<{ jobs: Array<{ status: string }> }>(url, '/api/jobs'),
          ])
          const counts: Record<string, number> = {}
          for (const job of jobs.jobs) counts[job.status] = (counts[job.status] ?? 0) + 1
          return {
            engine: { up: true, url },
            engines: Object.fromEntries(
              Object.entries(engines.engines).map(([name, state]) => [
                name,
                { ready: state.ready ?? false, status: state.status ?? 'stopped', onDiskMb: mb(state.on_disk) },
              ]),
            ),
            gpu: resources.vram ? { name: resources.vram.name, totalMb: mb(resources.vram.total), usedMb: mb(resources.vram.used) } : null,
            ramTotalMb: mb(resources.ram?.total),
            jobs: counts,
          }
        }),
    },
    {
      description:
        'The timeline projects in the studio (id, name, when they were changed), newest first. A project is the arrangement: its tracks, clips, mixer settings and effects. Use daw_project to read one, daw_create_project to start one.',
      parameters: OBJECT({}),
      run: () =>
        withEngine(async (url) => {
          const body = await dawJson<{ data: Array<{ id: number; name: string; created_at: string; updated_at: string }> }>(
            url,
            '/api/projects',
          )
          return { projects: body.data }
        }),
    },
    {
      description:
        'One project with its whole arrangement: every track and clip, with the numbers the editor shows (positions in beats, lengths, gain). Ids come from daw_projects.',
      parameters: OBJECT({ id: integer('The project id.') }, ['id']),
      run: (input) =>
        withEngine(async (url) => {
          const { id } = input as { id: number }
          return dawJson(url, `/api/projects/${id}`)
        }),
    },
    {
      description:
        'Create an empty timeline project and return it. The interface opens it at /editor/<id>. Give it a working name; it can be renamed later with daw_rename_project.',
      parameters: OBJECT({ name: text('The project name, e.g. "Verse idea in A minor".') }, ['name']),
      run: (input) =>
        withEngine(async (url) => {
          const { name } = input as { name: string }
          return dawJson(url, '/api/projects', { method: 'POST', body: { name, data: emptyProject() } })
        }),
    },
    {
      description: 'Rename a timeline project. Its clips and mixer settings are untouched.',
      parameters: OBJECT({ id: integer('The project id.'), name: text('The new name.') }, ['id', 'name']),
      run: (input) =>
        withEngine(async (url) => {
          const { id, name } = input as { id: number; name: string }
          return dawJson(url, `/api/projects/${id}`, { method: 'PUT', body: { name } })
        }),
    },
    {
      description:
        'The library: generated and uploaded tracks, newest first, with id, title, origin (which engine made it), duration in seconds and tags. `query` filters by title, tag or lyrics, case-insensitively. `limit` defaults to 20.',
      parameters: OBJECT({
        query: text('Optional text to look for in a title, a tag or the lyrics.'),
        limit: integer('How many to return, 1 to 100 (default 20).', 1, 100),
      }),
      run: (input) =>
        withEngine(async (url) => {
          const { query, limit } = (input ?? {}) as { query?: string; limit?: number }
          const body = await dawJson<{
            data: Array<{ id: number; title: string; model: string; duration_ms: number | null; tags: string[]; lyrics: string; created_at: string }>
          }>(url, '/api/tracks')
          const needle = (query ?? '').trim().toLowerCase()
          const rows = (needle === ''
            ? body.data
            : body.data.filter((track) =>
                [track.title, track.lyrics, ...(track.tags ?? [])].some((field) => (field ?? '').toLowerCase().includes(needle)),
              )
          ).slice(0, limit ?? 20)
          return {
            tracks: rows.map((track) => ({
              id: track.id,
              title: track.title,
              engine: track.model,
              seconds: track.duration_ms === null ? null : Math.round(track.duration_ms / 100) / 10,
              tags: track.tags ?? [],
              created_at: track.created_at,
            })),
            total: body.data.length,
          }
        }),
    },
    {
      description:
        'The generation queue: recent jobs with id, engine, status (queued, running, done, failed), progress and any error. Ask before submitting, so a full queue is not mistaken for a broken engine.',
      parameters: OBJECT({}),
      run: () =>
        withEngine(async (url) => {
          const body = await dawJson<{
            jobs: Array<{ id: number; engine: string; title: string; status: string; progress: number | null; error: string | null; stage: string | null }>
          }>(url, '/api/jobs')
          return {
            jobs: body.jobs.slice(0, 25).map((job) => ({
              id: job.id,
              engine: job.engine,
              title: job.title,
              status: job.status,
              stage: job.stage,
              progress: job.progress,
              error: job.error,
            })),
          }
        }),
    },
    {
      description:
        'Ask ACE-Step for music: a prompt (style, instruments, mood), optional lyrics, a length in seconds, and a title for the library. The job is queued and runs when the engine reaches it; the track appears in the library when it is done. It needs the ACE-Step engine installed (daw_status says whether it is ready). Returns the job ids.',
      parameters: OBJECT(
        {
          prompt: text('The music: style, instruments, mood, e.g. "warm analog synth arpeggio, 80s, dreamy, slow".'),
          lyrics: text('Optional lyrics with [verse] and [chorus] markers; without them the track is an instrumental.'),
          title: text('Optional title for the library.'),
          seconds: integer('Length in seconds, 10 to 240 (default 60).', 10, 240),
          bpm: integer('Tempo, 40 to 240 (optional; the engine picks one).', 40, 240),
          keyScale: text('Optional key, e.g. "A minor" or "C major".'),
        },
        ['prompt'],
      ),
      run: (input) =>
        withEngine(async (url) => {
          const body = (input ?? {}) as { prompt: string; lyrics?: string; title?: string; seconds?: number; bpm?: number; keyScale?: string }
          const request: Record<string, unknown> = {
            prompt: body.prompt,
            audio_duration: body.seconds ?? 60,
            audio_format: 'mp3',
          }
          if (body.lyrics !== undefined && body.lyrics.trim() !== '') request.lyrics = body.lyrics
          if (body.bpm !== undefined) request.bpm = body.bpm
          if (body.keyScale !== undefined) request.key_scale = body.keyScale
          const spec = {
            engine: 'ace_step',
            batch: [{ request, save: { title: body.title ?? '' }, takes: 1 }],
          }
          const form = new FormData()
          form.set('spec', JSON.stringify(spec))
          const response = await fetch(`${url}/api/jobs`, { method: 'POST', body: form })
          if (!response.ok) {
            const detail = await response.text()
            return { error: `ACE-Step refused the request (${response.status}): ${detail}` }
          }
          const created = (await response.json()) as { jobs: Array<{ id: number; status: string }> }
          return {
            queued: created.jobs.map((job) => ({ id: job.id, status: job.status })),
            note: 'It runs when the engine reaches it. daw_jobs shows progress; the track appears in the library when it is done.',
          }
        }),
    },
    {
      description:
        'Write a sketch into the studio from one sentence: a real timeline project with a chord pad, a bass and a melody, in the mode and tempo the words ask for. Works with no model installed, because the notes are written, not generated. The studio opens it at /editor/<id>. Numbers are the tonic (1 = C … 12 = B, sharps only); "dark", "sad", "epic", "driving", "chill" and "bright" pick the mode and the tempo when no number is given.',
      parameters: OBJECT({
        brief: text('What to sketch, e.g. "dark 8-bar intro" or "bright chorus at 128".'),
        root: { type: 'integer', minimum: 1, maximum: 12, description: 'The tonic: 1 = C, 2 = C#, … 12 = B. Default 1.' },
        mode: { type: 'string', enum: ['major', 'minor'], description: 'Optional; the brief decides, else minor.' },
        bpm: integer('Tempo, 40 to 240; the brief decides, else 100 (minor) / 120 (major).', 40, 240),
        bars: integer('How many bars, 2 to 64 (default 8).', 2, 64),
      }),
      run: (input) =>
        withEngine(async (url) => {
          const built = sketch((input ?? {}) as SketchInput)
          const created = (await dawJson(url, '/api/projects', {
            method: 'POST',
            body: { name: built.name, data: built.project },
          })) as { id: number; name: string }
          return {
            id: created.id,
            name: created.name,
            open: `/editor/${created.id}`,
            root: built.root,
            mode: built.mode,
            bpm: built.bpm,
            bars: built.bars,
            seconds: built.seconds,
            progression: built.progressionLabel,
            lanes: built.lanes.map((lane) => ({ name: lane.name, instrument: lane.instrument, notes: lane.notes.length })),
            note: 'It is a saved project: open it at /editor/<id> (the agent panel can navigate there), press play, or ask for another sketch.',
          }
        }),
    },
  ]
}

export const name = 'daw-tools'
export const inject = ['tools']

export function apply(ctx: Context): void {
  ctx.effect(() => {
    const removers = dawTools(ctx).map((tool, index) =>
      ctx.tools.register(
        [
          'daw_status',
          'daw_projects',
          'daw_project',
          'daw_create_project',
          'daw_rename_project',
          'daw_tracks',
          'daw_jobs',
          'daw_generate',
          'daw_sketch',
        ][index]!,
        tool,
      ),
    )
    return () => {
      for (const remove of removers) remove()
    }
  })
}
