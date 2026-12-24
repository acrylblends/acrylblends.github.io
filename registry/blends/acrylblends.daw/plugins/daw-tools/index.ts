/**
 * The studio's tools for the frame's agent.
 *
 * ACRYLDAW's whole state lives in its engine, so an agent that can only see a screenshot cannot work with it. These
 * tools are registered on DSH's `tools` registry (`defineTool`), which is the registry the ACRYL frame's chat reads;
 * the frame owns the chat and the side panels, this plugin only gives the model the studio.
 *
 * Everything the engine owns is read or written through it; playing is the page's job, so `daw_open_editor` asks the
 * door to navigate the open canvas, and the transport is pressed through `door_act`.
 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { apiBase, dawJson, engineUp } from '../daw/api.ts'
import { sketch, CHANNEL, type SketchInput } from './sketch.ts'
import { applyMixPatch, findLaneId, findSectionId, setSectionOverride, type MixPatch } from './mix.ts'
import { chordInfo, identifyNumbersInfo, keysOfProgression, moodInfo, packInfo, progressionChords, scalesForInfo } from './harmonyTools.ts'
import { harmonyTracks } from '../../frontend/src/utils/harmonyScore.ts'
import { TRACK_COLORS } from '../../frontend/src/utils/trackColors.ts'

export const name = 'daw-tools'
export const inject = ['tools', 'harmony']

/** Every tool answers with one JSON string, which is what the model reads. */
const output = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

const DOWN = {
  error: 'The ACRYLDAW engine is not running.',
  hint: 'Start it with backend/run.sh (or npm start, which starts it when backend/.venv exists). The interface loads without it; generating and browsing do not.',
}

/** Runs a tool body only when the engine answers, so every tool says the same thing when it does not. */
async function withEngine(
  run: (url: string, signal: AbortSignal) => Promise<unknown>,
  signal: AbortSignal,
): Promise<string> {
  const url = apiBase()
  if (!(await engineUp(url))) return JSON.stringify(DOWN)
  return JSON.stringify(await run(url, signal))
}

const mb = (bytes: unknown): number | null =>
  typeof bytes === 'number' && Number.isFinite(bytes) ? Math.round(bytes / (1024 * 1024)) : null

interface ProjectRow {
  id: number
  name: string
  created_at: string
  updated_at: string
  data?: Record<string, unknown>
}

/** A fresh lane's channel strip: the studio's defaults (volume 1, no effects). */
function laneSettings(): Record<string, unknown> {
  return {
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
}

/** The empty arrangement `daw_create_project` (and a sketch) starts from: two lanes, a master, a tempo. */
function emptyProject(): Record<string, unknown> {
  const lane = (name: string, colorId: string) => ({
    id: crypto.randomUUID(),
    name,
    clips: [],
    settings: laneSettings(),
    colorId,
  })
  return {
    version: 1,
    lanes: [lane('Track 1', 'purple'), lane('Track 2', 'blue')],
    master: {},
    pxPerSecond: 40,
    bpm: 120,
    snapEnabled: true,
  }
}

/** The sections of a project, with their bars at the project's tempo. */
function sectionsOf(project: { data?: Record<string, unknown> }): Array<{ id: string; name: string; startBar: number; endBar: number }> {
  const data = project.data ?? {}
  const bpm = typeof data.bpm === 'number' && data.bpm > 0 ? data.bpm : 120
  const barSec = (60 / bpm) * 4
  const sections = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
  return sections.map((section) => ({
    id: String(section.id ?? ''),
    name: String(section.name ?? 'Section'),
    startBar: Math.round(Number(section.startSec ?? 0) / barSec) + 1,
    endBar: Math.round(Number(section.endSec ?? 0) / barSec) + 1,
  }))
}

/**
 * Presses a transport button on the open page, through the door: look for the button by its accessible name, then
 * click its ref. The page drives playback (the engine has no transport), so this is the honest way to start it.
 */
async function pressTransport(
  ctx: Context,
  label: RegExp,
  signal: AbortSignal,
): Promise<{ pressed: string; ref: string } | { error: string }> {
  const door = ctx.get('door') as
    | { run(verb: string, input: unknown, signal: AbortSignal): Promise<{ text?: string; value?: unknown }> }
    | undefined
  if (door === undefined) return { error: 'the door is not available here (no open page in this host)' }
  try {
    const looked = await door.run('look', {}, signal)
    const text = String(looked.text ?? '')
    const line = text.split('\n').find((l) => label.test(l) && /\d+\.\d+/.test(l))
    if (!line) return { error: 'the open page has no such control; open a project in the editor first' }
    const ref = /(\d+\.\d+)/.exec(line)?.[1]
    if (!ref) return { error: 'the control was found but its ref could not be read' }
    await door.run('act', { op: 'click', ref }, signal)
    return { pressed: line.trim(), ref }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

export function dawTools(ctx: Context): Array<ReturnType<typeof defineTool>> {
  return [
    defineTool({
      name: 'daw_status',
      description:
        'The studio at a glance: whether the engine is up, which model engines are installed and ready (ACE-Step, YuE2, Stable Audio, Demucs, ACE Music), the GPU and RAM it has, and how many jobs are queued or running. Ask this first; every other daw_ tool fails without the engine.',
      parameters: {},
      output,
      execute: (_args, exec) =>
        withEngine(async (url) => {
          const [engines, resources, jobs] = await Promise.all([
            dawJson<{ engines: Record<string, { ready?: boolean; status?: string; on_disk?: number }> }>(url, '/api/engines', { signal: exec.signal }),
            dawJson<{ ram?: { total?: number } | null; vram?: { total?: number; used?: number; name?: string } | null }>(url, '/api/system/resources', { signal: exec.signal }),
            dawJson<{ jobs: Array<{ status: string }> }>(url, '/api/jobs', { signal: exec.signal }),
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
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_projects',
      description:
        'The timeline projects in the studio (id, name, when they were changed), newest first. A project is the arrangement: its tracks, clips, mixer settings and effects. Use daw_project to read one, daw_create_project to start one, daw_open_editor to show one.',
      parameters: {},
      output,
      execute: (_args, exec) =>
        withEngine(async (url) => {
          const body = await dawJson<{ data: ProjectRow[] }>(url, '/api/projects', { signal: exec.signal })
          return { projects: body.data }
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_project',
      description: 'One project with its whole arrangement: every track and clip, with the numbers the editor shows (positions, lengths, gain). Ids come from daw_projects.',
      parameters: { id: { type: 'integer', required: true, description: 'The project id.' } },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => dawJson(url, `/api/projects/${String(args.id)}`, { signal: exec.signal }), exec.signal),
    }),

    defineTool({
      name: 'daw_create_project',
      description:
        'Create an empty timeline project (two lanes, a master, 120 BPM) and return it. The studio opens it at /editor/<id>. Give it a working name; it can be renamed later with daw_rename_project.',
      parameters: { name: { type: 'string', required: true, description: 'The project name, e.g. "Verse idea in A minor".' } },
      output,
      execute: (args, exec) =>
        withEngine(
          async (url) => dawJson(url, '/api/projects', { method: 'POST', body: { name: String(args.name), data: emptyProject() }, signal: exec.signal }),
          exec.signal,
        ),
    }),

    defineTool({
      name: 'daw_rename_project',
      description: 'Rename a timeline project. Its clips and mixer settings are untouched.',
      parameters: {
        id: { type: 'integer', required: true, description: 'The project id.' },
        name: { type: 'string', required: true, description: 'The new name.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(
          async (url) => dawJson(url, `/api/projects/${String(args.id)}`, { method: 'PUT', body: { name: String(args.name) }, signal: exec.signal }),
          exec.signal,
        ),
    }),

    defineTool({
      name: 'daw_tracks',
      description:
        'The library: generated and uploaded tracks, newest first, with id, title, engine, duration in seconds and tags. `query` filters by title, tag or lyrics, case-insensitively. `limit` defaults to 20.',
      parameters: {
        query: { type: 'string', description: 'Optional text to look for in a title, a tag or the lyrics.' },
        limit: { type: 'integer', description: 'How many to return, 1 to 100 (default 20).' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const limit = Math.min(100, Math.max(1, Number(args.limit ?? 20)))
          const needle = String(args.query ?? '').trim().toLowerCase()
          const body = await dawJson<{
            data: Array<{ id: number; title: string; model: string; duration_ms: number | null; tags: string[]; lyrics: string; created_at: string }>
          }>(url, '/api/tracks', { signal: exec.signal })
          const rows = (needle === ''
            ? body.data
            : body.data.filter((track) =>
                [track.title, track.lyrics, ...(track.tags ?? [])].some((field) => (field ?? '').toLowerCase().includes(needle)),
              )
          ).slice(0, limit)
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
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_jobs',
      description:
        'The generation queue: recent jobs with id, engine, status (queued, running, done, failed), progress and any error. Ask before submitting, so a full queue is not mistaken for a broken engine.',
      parameters: {},
      output,
      execute: (_args, exec) =>
        withEngine(async (url) => {
          const body = await dawJson<{
            jobs: Array<{ id: number; engine: string; title: string; status: string; progress: number | null; error: string | null; stage: string | null }>
          }>(url, '/api/jobs', { signal: exec.signal })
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
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_generate',
      description:
        'Ask ACE-Step for music: a prompt (style, instruments, mood), optional lyrics, a length in seconds, and a title for the library. The job is queued and runs when the engine reaches it; the track appears in the library when it is done. It needs the ACE-Step engine installed (daw_status says whether it is ready). Returns the job ids.',
      parameters: {
        prompt: { type: 'string', required: true, description: 'The music: style, instruments, mood, e.g. "warm analog synth arpeggio, 80s, dreamy, slow".' },
        lyrics: { type: 'string', description: 'Optional lyrics with [verse] and [chorus] markers; without them the track is an instrumental.' },
        title: { type: 'string', description: 'Optional title for the library.' },
        seconds: { type: 'integer', description: 'Length in seconds, 10 to 240 (default 60).' },
        bpm: { type: 'integer', description: 'Tempo, 40 to 240 (optional; the engine picks one).' },
        keyScale: { type: 'string', description: 'Optional key, e.g. "A minor" or "C major".' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const seconds = Math.min(240, Math.max(10, Number(args.seconds ?? 60)))
          const request: Record<string, unknown> = { prompt: String(args.prompt), audio_duration: seconds, audio_format: 'mp3' }
          if (args.lyrics !== undefined && String(args.lyrics).trim() !== '') request.lyrics = String(args.lyrics)
          if (args.bpm !== undefined) request.bpm = Number(args.bpm)
          if (args.keyScale !== undefined) request.key_scale = String(args.keyScale)
          const form = new FormData()
          form.set('spec', JSON.stringify({ engine: 'ace_step', batch: [{ request, save: { title: String(args.title ?? '') }, takes: 1 }] }))
          const response = await fetch(`${url}/api/jobs`, { method: 'POST', body: form, signal: exec.signal })
          if (!response.ok) return { error: `ACE-Step refused the request (${response.status}): ${await response.text()}` }
          const created = (await response.json()) as { jobs: Array<{ id: number; status: string }> }
          return {
            queued: created.jobs.map((job) => ({ id: job.id, status: job.status })),
            note: 'It runs when the engine reaches it. daw_jobs shows progress; the track appears in the library when it is done.',
          }
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_sketch',
      description:
        'Write a sketch into the studio from one sentence: a real timeline project with a chord pad, a bass and a melody, in the mode and tempo the words ask for. With hook: true the melody lane becomes a Hook — a monophonic lead locked to one rhythm cell, built from one-bar motifs that repeat and vary (motif A A A B, A B A B, …) and follow a contour across each 4-bar phrase (rising, falling, arch, wave, flat) — deterministic, with no engine and no model, in the same project format. Works with no model installed, because the notes are written, not generated. The studio opens it at /editor/<id>. Numbers are the tonic (1 = C … 12 = B, sharps only); "dark", "sad", "epic", "driving", "chill" and "bright" pick the mode and the tempo when no number is given.',
      parameters: {
        brief: { type: 'string', description: 'What to sketch, e.g. "dark 8-bar intro" or "bright chorus at 128".' },
        root: { type: 'integer', description: 'The tonic: 1 = C, 2 = C#, … 12 = B. Default 1.' },
        mode: { type: 'string', enum: ['major', 'minor'], description: 'Optional; the brief decides, else minor.' },
        bpm: { type: 'integer', description: 'Tempo, 40 to 240; the brief decides, else 100 (minor) / 120 (major).' },
        bars: { type: 'integer', description: 'How many bars, 2 to 64 (default 8).' },
        scale: { type: 'string', description: 'A scale id from the harmony engine, e.g. major:1 (Dorian) or major:4 (Mixolydian); defaults to the mode\'s scale (major:0 / major:5).' },
        hook: { type: 'boolean', description: 'Write a monophonic hook (rhythm-locked motifs, repeated and varied) in place of the generic melody. The chord pad and the bass stay underneath.' },
        contour: { type: 'string', enum: ['rising', 'falling', 'arch', 'wave', 'flat'], description: 'The hook\'s shape across each 4-bar phrase (default arch).' },
        motif: { type: 'string', enum: ['aaaa', 'aaab', 'abab', 'aabb', 'abcd'], description: 'How the one-bar motifs repeat or vary across each 4-bar phrase, e.g. aaab is three statements and a changed fourth (default aaab).' },
        rhythm: { type: 'string', enum: ['straight', 'syncopated', 'dotted', 'quarters', 'long-short'], description: 'The one-bar rhythm cell every bar of the hook locks to (default syncopated; straight when a lyric is given).' },
        lyric: { type: 'string', description: 'A lyric line for the Hook lab: its syllables become the rhythm — one note per syllable, on the skeleton, following the contour and leaning on chord tones at the strong beats.' },
        seed: { type: 'integer', description: 'The Hook lab seed (default 1): the same seed, lyric and take write the same notes.' },
        take: { type: 'integer', description: 'Which of the four Hook lab takes to use (1-4): each is a contour, a rhythm skeleton and a seed.' },
        style: { type: 'string', enum: ['block', 'pop', 'ballad', 'drive'], description: 'The rhythm section: block (the plain chord pad, default), pop, ballad or drive — drums (a synth kit on channel 10), a bass line and comping from the progression, with a fill every fourth bar.' },
      },
      output,
      execute: (args, exec) => {
        const built = sketch(args as SketchInput)
        return withEngine(async (url) => {
          const created = (await dawJson(url, '/api/projects', {
            method: 'POST',
            body: { name: built.name, data: built.project },
            signal: exec.signal,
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
            scale: built.scale,
            chords: built.chordNames,
            lanes: built.lanes.map((lane) => ({ name: lane.name, instrument: lane.instrument, notes: lane.notes.length })),
            hook: built.hook,
            ...(built.hook
              ? { contour: built.contour, motif: built.motif, rhythm: built.rhythm, motifPlan: (built.motifPlan ?? []).join('') }
              : {}),
            ...(built.lyric !== undefined
              ? { lyric: built.lyric, syllables: built.syllables, takes: built.takes, ...(built.take !== undefined ? { take: built.take } : {}), seed: built.seed }
              : {}),
            ...(built.style !== undefined ? { style: built.style } : {}),
            note: 'It is a saved project: daw_open_editor opens it, or ask the door to navigate to the path.',
          }
        }, exec.signal)
      },
    }),

    defineTool({
      name: 'daw_set_tempo',
      description: 'Set the tempo of a timeline project (40 to 240 BPM) and save it to the studio engine. The editor shows the new tempo the next time it opens the project.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        bpm: { type: 'integer', required: true, description: 'Tempo in beats per minute, 40 to 240.' },
      },
      output,
      execute: (args, exec) => {
        const bpm = Number(args.bpm)
        if (!Number.isInteger(bpm) || bpm < 40 || bpm > 240) throw new Error('bpm must be an integer from 40 to 240')
        return withEngine(async (url) => {
          const current = await dawJson<ProjectRow>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const saved = (await dawJson(url, `/api/projects/${String(args.project)}`, {
            method: 'PUT',
            body: { data: { ...(current.data ?? {}), bpm } },
            signal: exec.signal,
          })) as ProjectRow
          return { id: saved.id, name: saved.name, bpm, open: `/editor/${saved.id}` }
        }, exec.signal)
      },
    }),

    defineTool({
      name: 'daw_open_editor',
      description: 'Open a timeline project in the studio editor, in the app page that is open in the frame. Falls back to returning the path when no page is open.',
      parameters: { project: { type: 'integer', required: true, description: 'The project id.' } },
      output,
      execute: async (args, exec) => {
        const path = `/editor/${String(args.project)}`
        const door = ctx.get('door') as
          | { run(verb: string, input: unknown, signal: AbortSignal): Promise<{ text?: string }> }
          | undefined
        if (door === undefined) return JSON.stringify({ open: path, note: `Open the app at ${path}` })
        try {
          const answer = await door.run('act', { op: 'navigate', path }, exec.signal)
          return JSON.stringify({ open: path, answer: answer.text ?? 'navigated' })
        } catch (error) {
          return JSON.stringify({ open: path, note: `The page did not navigate: ${error instanceof Error ? error.message : String(error)}. Open ${path} yourself.` })
        }
      },
    }),
    defineTool({
      name: 'daw_sections',
      description: 'The named parts of a project (Intro, Verse, Chorus): name, id and the bars each one covers, at the project tempo.',
      parameters: { project: { type: 'integer', required: true, description: 'The project id.' } },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const project = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          return { id: project.id, name: project.name, sections: sectionsOf(project) }
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_add_section',
      description: 'Add a named section to a project, in bars (1-based). Without bars it starts at the end of the last section and lasts four bars. The editor shows it above the timeline and looping it is one click.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        name: { type: 'string', required: true, description: 'What the part is: Intro, Verse, Chorus, Bridge…' },
        startBar: { type: 'integer', description: 'First bar, 1-based (default: after the last section).' },
        bars: { type: 'integer', description: 'How many bars (default 4).' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const bpm = typeof data.bpm === 'number' && data.bpm > 0 ? data.bpm : 120
          const barSec = (60 / bpm) * 4
          const existing = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
          const lastEnd = existing.reduce((max, section) => Math.max(max, Number(section.endSec ?? 0)), 0)
          const startBar = typeof args.startBar === 'number' ? Math.max(1, Math.round(args.startBar)) : Math.round(lastEnd / barSec) + 1
          const bars = typeof args.bars === 'number' ? Math.max(1, Math.round(args.bars)) : 4
          const sections = [...existing, {
            id: crypto.randomUUID(),
            name: String(args.name),
            startSec: (startBar - 1) * barSec,
            endSec: (startBar - 1 + bars) * barSec,
          }].sort((a, b) => Number(a.startSec) - Number(b.startSec))
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, {
            method: 'PUT',
            body: { data: { ...data, sections } },
            signal: exec.signal,
          })
          return { id: (saved as { id: number }).id, sections: sectionsOf(saved as { data?: Record<string, unknown> }) }
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_set_section',
      description: 'Rename a section, or move its edges, by its id from daw_sections. Bars are 1-based and the end bar is exclusive.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        section: { type: 'string', required: true, description: 'The section id from daw_sections.' },
        name: { type: 'string', description: 'The new name.' },
        startBar: { type: 'integer', description: 'New first bar, 1-based.' },
        endBar: { type: 'integer', description: 'New end bar, 1-based (exclusive).' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const bpm = typeof data.bpm === 'number' && data.bpm > 0 ? data.bpm : 120
          const barSec = (60 / bpm) * 4
          const existing = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
          const sections = existing.map((section) => {
            if (String(section.id) !== String(args.section)) return section
            const startBar = typeof args.startBar === 'number' ? Math.max(1, Math.round(args.startBar)) : 0
            const endBar = typeof args.endBar === 'number' ? Math.max(2, Math.round(args.endBar)) : 0
            return {
              ...section,
              name: typeof args.name === 'string' && args.name.trim() !== '' ? args.name : section.name,
              startSec: startBar ? (startBar - 1) * barSec : section.startSec,
              endSec: endBar ? (endBar - 1) * barSec : section.endSec,
            }
          })
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, {
            method: 'PUT',
            body: { data: { ...data, sections } },
            signal: exec.signal,
          })
          return { id: (saved as { id: number }).id, sections: sectionsOf(saved as { data?: Record<string, unknown> }) }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_analyse',
      description: 'What a rendered track sounds like, measured: peak and RMS in dBFS, an estimated integrated loudness, how many samples clip, the band balance (low to high) and the loudness second by second. With no track id it analyses the newest render in the library. Use two calls to compare two mixes or two sections.',
      parameters: {
        track: { type: 'integer', description: 'The library track id; the newest editor render when absent.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          let trackId = typeof args.track === 'number' ? Math.round(args.track) : undefined
          if (trackId === undefined) {
            const library = await dawJson<{ data: Array<{ id: number; model: string; created_at: string }> }>(url, '/api/tracks', { signal: exec.signal })
            const renders = library.data.filter((track) => track.model === 'editor')
            if (renders.length === 0) throw new Error('there is no render in the library yet: export the mix as WAV first')
            trackId = renders[0].id
          }
          const a = await dawJson<{
            track: { id: number; title: string }; seconds: number; peakDbfs: number | null; rmsDbfs: number | null
            lufsEstimate: number | null; clippedSamples: number; bands: Array<{ band: string; hz: number; db: number | null }>
            shape: Array<{ t: number; rmsDb: number | null }>
          }>(url, `/api/analyze/${trackId}`, { signal: exec.signal })
          const loudest = [...a.shape].sort((x, y) => (y.rmsDb ?? -999) - (x.rmsDb ?? -999))[0]
          const quietest = [...a.shape].sort((x, y) => (x.rmsDb ?? 999) - (y.rmsDb ?? 999))[0]
          return {
            track: a.track,
            seconds: a.seconds,
            peakDbfs: a.peakDbfs,
            rmsDbfs: a.rmsDbfs,
            lufsEstimate: a.lufsEstimate,
            clippedSamples: a.clippedSamples,
            bands: a.bands,
            loudestSecond: loudest,
            quietestSecond: quietest,
            sentence: `${a.track.title}: peaks at ${a.peakDbfs} dBFS, average ${a.rmsDbfs} dBFS (about ${a.lufsEstimate} LUFS), ${a.clippedSamples} clipped samples; the loudest second is ${loudest?.t}s, the quietest ${quietest?.t}s.`,
          }
        }, exec.signal),
    }),

    defineTool({
      name: 'daw_move_section',
      description: 'Move a section along the timeline by a number of bars (positive later, negative earlier), taking the clips that start inside it. The section keeps its length; a negative move stops at bar 1.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        section: { type: 'string', required: true, description: 'The section id from daw_sections.' },
        bars: { type: 'integer', required: true, description: 'How many bars to move it (can be negative).' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const bpm = typeof data.bpm === 'number' && data.bpm > 0 ? data.bpm : 120
          const barSec = (60 / bpm) * 4
          const delta = Math.round(Number(args.bars)) * barSec
          const sections = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
          const target = sections.find((section) => String(section.id) === String(args.section))
          if (!target) throw new Error('no section with that id; daw_sections lists them')
          const start = Number(target.startSec ?? 0)
          const end = Number(target.endSec ?? 0)
          const shift = Math.max(delta, -start)
          target.startSec = start + shift
          target.endSec = end + shift
          const lanes = Array.isArray(data.lanes) ? (data.lanes as Array<Record<string, unknown>>) : []
          for (const lane of lanes) {
            const clips = Array.isArray(lane.clips) ? (lane.clips as Array<Record<string, unknown>>) : []
            for (const clip of clips) {
              const at = Number(clip.timelineStart ?? 0)
              if (at >= start && at < end) clip.timelineStart = Math.max(0, at + shift)
            }
          }
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, {
            method: 'PUT',
            body: { data: { ...data, lanes, sections } },
            signal: exec.signal,
          })
          return { id: (saved as { id: number }).id, movedBars: Math.round(shift / barSec), sections: sectionsOf(saved as { data?: Record<string, unknown> }) }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_play',
      description: 'Press Play (or Pause, when it is already playing) on the open studio page, through the door. The transport lives in the page, not in the engine, so a project must be open in the editor.',
      parameters: {},
      output,
      execute: async (_args, exec) => {
        const answer = await pressTransport(ctx, /(play|pause)/i, exec.signal)
        return JSON.stringify(answer)
      },
    }),

    defineTool({
      name: 'daw_stop',
      description: 'Stop playback on the open studio page (presses Pause when the transport is playing).',
      parameters: {},
      output,
      execute: async (_args, exec) => {
        const answer = await pressTransport(ctx, /(pause)/i, exec.signal)
        return JSON.stringify('error' in answer ? { stopped: false, ...answer } : { stopped: true, ...answer })
      },
    }),
    defineTool({
      name: 'daw_duplicate_section',
      description: 'Copy a section — its name, length, overrides and the clips that start inside it — to just after itself, with fresh ids. The song gets longer by the section length.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        section: { type: 'string', required: true, description: 'The section id from daw_sections.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const sections = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
          const source = sections.find((section) => String(section.id) === String(args.section))
          if (!source) throw new Error('no section with that id; daw_sections lists them')
          const start = Number(source.startSec ?? 0)
          const end = Number(source.endSec ?? 0)
          const length = end - start
          const copy = {
            id: crypto.randomUUID(),
            name: `${String(source.name ?? 'Section')} copy`,
            startSec: end,
            endSec: end + length,
            ...(source.overrides ? { overrides: structuredClone(source.overrides) } : {}),
          }
          const lanes = Array.isArray(data.lanes) ? (data.lanes as Array<Record<string, unknown>>) : []
          for (const lane of lanes) {
            const clips = Array.isArray(lane.clips) ? (lane.clips as Array<Record<string, unknown>>) : []
            const copies = clips
              .filter((clip) => {
                const at = Number(clip.timelineStart ?? 0)
                return at >= start && at < end
              })
              .map((clip) => ({ ...structuredClone(clip), id: crypto.randomUUID(), timelineStart: Number(clip.timelineStart ?? 0) + length }))
            lane.clips = [...clips, ...copies]
          }
          const next = [...sections, copy].sort((a, b) => Number(a.startSec) - Number(b.startSec))
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, {
            method: 'PUT',
            body: { data: { ...data, lanes, sections: next } },
            signal: exec.signal,
          })
          return { id: (saved as { id: number }).id, sections: sectionsOf(saved as { data?: Record<string, unknown> }) }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_loop',
      description:
        'Set the loop region of a project (the span the transport repeats): the range of a section, an explicit start/end in seconds, the whole project, or turn the loop off. The editor uses the loop the next time it plays.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        on: { type: 'boolean', description: 'true (default) turns the loop on; false turns it off.' },
        section: { type: 'string', description: 'A section id or name: loop exactly its start and end.' },
        start: { type: 'number', description: 'Loop start in seconds (when no section is given).' },
        end: { type: 'number', description: 'Loop end in seconds (when no section is given).' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const on = args.on === undefined ? true : Boolean(args.on)
          const sections = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
          let start: number | undefined
          let end: number | undefined
          if (args.section !== undefined) {
            const wanted = String(args.section).trim().toLowerCase()
            const section = sections.find((s) => String(s.id) === String(args.section)) ?? sections.find((s) => String(s.name ?? '').toLowerCase() === wanted)
            if (!section) throw new Error(`no section named ${String(args.section)}; daw_sections lists them`)
            start = Number(section.startSec ?? 0)
            end = Number(section.endSec ?? 0)
          } else if (args.start !== undefined || args.end !== undefined) {
            if (args.start === undefined || args.end === undefined) throw new Error('give both start and end, or a section')
            start = Number(args.start)
            end = Number(args.end)
          } else {
            const existing = data.loopRegion as { start?: number; end?: number } | undefined
            start = typeof existing?.start === 'number' ? existing.start : 0
            end = typeof existing?.end === 'number' ? existing.end : 0
            if (end <= start) {
              // the whole project: the farthest clip end
              let last = 0
              for (const lane of (Array.isArray(data.lanes) ? data.lanes : []) as Array<{ clips?: Array<{ timelineStart?: number; trimStart?: number; trimEnd?: number }> }>) {
                for (const clip of lane.clips ?? []) last = Math.max(last, Number(clip.timelineStart ?? 0) + Math.max(0, Number(clip.trimEnd ?? 0) - Number(clip.trimStart ?? 0)))
              }
              start = 0
              end = last
            }
          }
          if (!(end > start) || start < 0) throw new Error('the loop end must be after its start')
          const loopRegion = { start, end, enabled: on }
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, { method: 'PUT', body: { data: { ...data, loopRegion } }, signal: exec.signal })
          return { id: (saved as { id: number }).id, loopRegion }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_transpose',
      description:
        'Transpose the MIDI notes of a project — or of one lane, by id or name — by whole semitones (negative down, positive up), clamped to 0-127. Audio clips are not shifted. Returns the lane names and how many notes changed.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        semitones: { type: 'integer', required: true, description: 'Semitones to add: negative down, positive up, e.g. -2 or 3.' },
        lane: { type: 'string', description: 'Optional lane id or name; all lanes with MIDI notes when absent.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = { ...(current.data ?? {}) }
          const lanes = Array.isArray(data.lanes) ? (data.lanes as Array<Record<string, unknown>>) : []
          const shift = Math.round(Number(args.semitones) || 0)
          if (shift === 0) throw new Error('semitones must be a non-zero integer')
          const wanted = args.lane === undefined ? undefined : String(args.lane).trim().toLowerCase()
          const target = wanted === undefined
            ? lanes
            : lanes.filter((lane) => String(lane.id) === String(args.lane) || String(lane.name ?? '').trim().toLowerCase() === wanted)
          if (wanted !== undefined && target.length === 0) throw new Error(`no lane named ${String(args.lane)}; daw_project lists the lanes`)
          let notes = 0
          for (const lane of target) {
            const clips = Array.isArray(lane.clips) ? (lane.clips as Array<Record<string, unknown>>) : []
            for (const clip of clips) {
              if (clip.type !== 'midi' || !Array.isArray(clip.notes)) continue
              clip.notes = (clip.notes as Array<Record<string, unknown>>).map((note) => ({
                ...note,
                note: Math.max(0, Math.min(127, Math.round(Number(note.note) || 0) + shift)),
              }))
              notes += (clip.notes as unknown[]).length
            }
          }
          if (notes === 0) throw new Error('the project has no MIDI notes to transpose')
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, { method: 'PUT', body: { data }, signal: exec.signal })
          return { id: (saved as { id: number }).id, semitones: shift, notes, lanes: target.map((lane) => String(lane.name ?? '')) }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_harmony',
      description:
        'The harmony of a project: the key its notes are in (tonic, mode, fit score) and, bar by bar, the pitch classes, the chord symbol and its Roman numeral in that key. Numbers are the studio\'s number system inside the answer (1 = C … 12 = B); symbols are for people.',
      parameters: { project: { type: 'integer', required: true, description: 'The project id from daw_projects.' } },
      output,
      execute: (args, exec) =>
        withEngine(async (url, signal) => {
          const project = await dawJson<{ id: number; name: string; data?: unknown }>(url, `/api/projects/${String(args.project)}`, { signal })
          const harmony = ctx.get('harmony') as { analyze(data: unknown): unknown } | undefined
          if (harmony === undefined) throw new Error('the harmony service is not mounted in this app')
          return { id: project.id, name: project.name, ...(harmony.analyze(project.data) as Record<string, unknown>) }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_mix',
      description:
        'Set the mix of one lane (by id or name) or of the master: volume (0–2, 1 is unity), pan (-1 left … 1 right), mute, solo, and the two shared sends (reverbSend / delaySend, 0–1). Values are clamped to the fader range. The editor reads the new settings the next time it plays or opens the project.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        lane: { type: 'string', description: 'The lane id or name; leave it out for the master.' },
        volume: { type: 'number', description: '0–2; 1 is unity.' },
        pan: { type: 'number', description: '-1 (left) … 1 (right); lanes only.' },
        muted: { type: 'boolean', description: 'Mute the lane.' },
        solo: { type: 'boolean', description: 'Solo the lane.' },
        reverbSend: { type: 'number', description: '0–1 to the shared reverb; lanes only.' },
        delaySend: { type: 'number', description: '0–1 to the shared delay; lanes only.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const lanes = Array.isArray(data.lanes) ? (data.lanes as Array<Record<string, unknown>>) : []
          const patch: MixPatch = {}
          for (const key of ['volume', 'pan', 'reverbSend', 'delaySend'] as const) {
            if (args[key] !== undefined) patch[key] = Number(args[key])
          }
          if (args.muted !== undefined) patch.muted = Boolean(args.muted)
          if (args.solo !== undefined) patch.solo = Boolean(args.solo)
          let settings: Record<string, unknown>
          let target: string
          if (args.lane === undefined || args.lane === '') {
            settings = applyMixPatch((data.master as Record<string, unknown> | undefined) ?? {}, patch, true)
            data.master = settings
            target = 'master'
          } else {
            const laneId = findLaneId(lanes as { id?: string; name?: string }[], String(args.lane))
            if (laneId === null) throw new Error(`no lane named ${String(args.lane)}; daw_tracks lists them`)
            const lane = lanes.find((l) => l.id === laneId)!
            settings = applyMixPatch((lane.settings as Record<string, unknown> | undefined) ?? { ...CHANNEL }, patch)
            lane.settings = settings
            target = String(lane.name ?? laneId)
          }
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, { method: 'PUT', body: { data }, signal: exec.signal })
          return { id: (saved as { id: number }).id, name: (saved as { name: string }).name, target, settings }
        }, exec.signal),
    }),
    defineTool({
      name: 'daw_section_mix',
      description:
        'Give one lane a different volume or mute for one section only (e.g. drop the pad in the verse, bring the bass up in the chorus). The override is stored on the section and applies in playback and in the export.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        section: { type: 'string', required: true, description: 'The section id or its name (Intro, Verse, Chorus…).' },
        lane: { type: 'string', required: true, description: 'The lane id or name.' },
        volume: { type: 'number', description: 'Multiplier of the lane volume for this section (1 is as it is, 0.5 half, 0 silent).' },
        muted: { type: 'boolean', description: 'Silence the lane for this section.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = current.data ?? {}
          const sections = Array.isArray(data.sections) ? (data.sections as Array<Record<string, unknown>>) : []
          const lanes = Array.isArray(data.lanes) ? (data.lanes as Array<Record<string, unknown>>) : []
          const sectionId = findSectionId(sections as { id?: string; name?: string }[], String(args.section))
          if (sectionId === null) throw new Error(`no section named ${String(args.section)}; daw_sections lists them`)
          const laneId = findLaneId(lanes as { id?: string; name?: string }[], String(args.lane))
          if (laneId === null) throw new Error(`no lane named ${String(args.lane)}; daw_tracks lists them`)
          const section = sections.find((s) => s.id === sectionId)!
          const patch: { volume?: number; muted?: boolean } = {}
          if (args.volume !== undefined) patch.volume = Number(args.volume)
          if (args.muted !== undefined) patch.muted = Boolean(args.muted)
          section.overrides = setSectionOverride(section.overrides as Record<string, { volume?: number; muted?: boolean }> | undefined, laneId, patch)
          const saved = await dawJson(url, `/api/projects/${String(args.project)}`, { method: 'PUT', body: { data }, signal: exec.signal })
          return { id: (saved as { id: number }).id, section: String(section.name ?? sectionId), lane: String(lanes.find((l) => l.id === laneId)?.name ?? laneId), overrides: section.overrides }
        }, exec.signal),
    }),
    // ---- the harmony tools: our own replacements for ACRYL Composer's identify / key / chord / mood / progression / pack tools ----
    defineTool({
      name: 'daw_chord',
      description:
        'Read a chord symbol with the harmony engine: its root, pitch-class numbers (1 = C … 12 = B), intervals above the root and the numbers relative to the root. E.g. Cm7 → C, numbers 1 4 8 11, intervals 0 3 7 10. Pure: works with no engine.',
      parameters: { symbol: { type: 'string', required: true, description: 'A chord symbol, e.g. "Am7", "F#maj7", "Bb" (flats are read).' } },
      output,
      execute: async (args) => JSON.stringify(chordInfo(String(args.symbol))),
    }),
    defineTool({
      name: 'daw_identify',
      description:
        'Identify pitch-class numbers (1 = C … 12 = B): the chords they can spell (one per possible root), the keys they fit with Roman numerals, and the scales that contain them. Pure: works with no engine.',
      parameters: { numbers: { type: 'array', items: { type: 'number' }, required: true, description: 'Pitch classes 1–12, e.g. [1, 5, 8, 11] (C E G B).' } },
      output,
      execute: async (args) => JSON.stringify(identifyNumbersInfo((args.numbers ?? []) as number[])),
    }),
    defineTool({
      name: 'daw_scales_for',
      description:
        'The scales that contain a chord — from a chord symbol or a set of pitch-class numbers (1–12): the scales, their roots and the parent scale. E.g. C major fits Ionian, pentatonic, augmented and more. Pure: works with no engine.',
      parameters: {
        chord: { type: 'string', description: 'A chord symbol, e.g. "Cmaj7" or "Am".' },
        numbers: { type: 'array', items: { type: 'number' }, description: 'Or the pitch classes 1–12, e.g. [1, 5, 8].' },
      },
      output,
      execute: async (args) => JSON.stringify(scalesForInfo({ chord: args.chord === undefined ? undefined : String(args.chord), numbers: (args.numbers ?? []) as number[] })),
    }),
    defineTool({
      name: 'daw_keys',
      description:
        'The keys a chord progression fits: give chord symbols (a string like "C G Am F" — spaces, commas or pipes — or an array) and get the keys best first with each chord\'s Roman numeral there. Pure: works with no engine.',
      parameters: { progression: { type: 'string', required: true, description: 'Chord symbols in order, e.g. "C G Am F" or "Am, F, C, G".' } },
      output,
      execute: async (args) => JSON.stringify(keysOfProgression(String(args.progression))),
    }),
    defineTool({
      name: 'daw_mood',
      description:
        'The five moods (happy, sad, dark, epic, dreamy) from ACRYL Composer: each is a mode, a tempo and a progression. With a mood id (and an optional key: 1–12 or C … B) it returns the recipe — mode, bpm, tempo %, the chords with their Roman numerals; with surprise: true it picks a random key and mood; with no mood it lists them. Pure: works with no engine.',
      parameters: {
        mood: { type: 'string', enum: ['happy', 'sad', 'dark', 'epic', 'dreamy'], description: 'The mood id (or its label).' },
        root: { type: 'string', description: 'The key: 1–12 or C … B (default C).' },
        surprise: { type: 'boolean', description: 'Pick a random key and mood instead.' },
      },
      output,
      execute: async (args) => JSON.stringify(moodInfo({ mood: args.mood === undefined ? undefined : String(args.mood), root: args.root, surprise: args.surprise === true })),
    }),
    defineTool({
      name: 'daw_pack',
      description:
        'Our own chord & progression pack (generated, not a licensed library): with kind "chords" every chord quality on the 12 keys (search with query, one key with root); with kind "progressions" (the default) the progressions a key and mode build from its seven triads — bars 3 or 4, from the tonic or any start (tonic: false), filtered by query (numerals or chords), limit 1–50. With no arguments it also reports the pack\'s size. Pure: works with no engine.',
      parameters: {
        kind: { type: 'string', enum: ['progressions', 'chords'], description: 'What to search (default progressions).' },
        root: { type: 'string', description: 'The key: 1–12 or C … B (default C).' },
        mode: { type: 'string', description: 'A mode: Ionian … Locrian, or a scale id like major:1 (default Ionian).' },
        bars: { type: 'integer', enum: [3, 4], description: 'Progression length (default 4).' },
        tonic: { type: 'boolean', description: 'Only progressions that start on the tonic (default true; false for any start).' },
        query: { type: 'string', description: 'Search: chord name / numbers for chords, numerals or chord names for progressions.' },
        limit: { type: 'integer', description: 'How many items to return, 1–50 (default 12).' },
      },
      output,
      execute: async (args) => JSON.stringify(packInfo({ kind: args.kind, root: args.root, mode: args.mode, bars: args.bars, tonic: args.tonic, query: args.query === undefined ? undefined : String(args.query), limit: args.limit })),
    }),
    defineTool({
      name: 'daw_progression',
      description:
        'Write a chord progression into a project as MIDI lanes: Chords (piano), a Bass lane when asked, and Drums when a style is chosen (block, pop, ballad or drive — the kit on channel 10, a fill every fourth bar). Give the chords as symbols ("C Am F G"); optional bpm also sets the project tempo. The new lanes start at 0 and are appended; use daw_sketch for a whole new arrangement from a sentence.',
      parameters: {
        project: { type: 'integer', required: true, description: 'The project id.' },
        progression: { type: 'string', required: true, description: 'Chord symbols in order, e.g. "C G Am F" or "Am | F | C | G".' },
        style: { type: 'string', enum: ['', 'block', 'pop', 'ballad', 'drive'], description: 'The rhythm section: block, pop, ballad or drive; omit for none (no drums).' },
        bass: { type: 'boolean', description: 'Add a bass lane (default: true when a style is chosen, else false).' },
        bpm: { type: 'integer', description: 'Also set the project tempo, 40–240; the progression is written at this tempo.' },
      },
      output,
      execute: (args, exec) =>
        withEngine(async (url) => {
          const current = await dawJson<{ id: number; name: string; data?: Record<string, unknown> }>(url, `/api/projects/${String(args.project)}`, { signal: exec.signal })
          const data = { ...(current.data ?? {}) }
          const lanes = Array.isArray(data.lanes) ? [...(data.lanes as Array<Record<string, unknown>>)] : []
          const parsed = progressionChords(String(args.progression))
          if (parsed.chords.length === 0) throw new Error('no chord could be read from the progression (try "C Am F G")')
          if (parsed.unreadable.length > 0) throw new Error(`cannot read: ${parsed.unreadable.join(', ')}`)
          const style = args.style === undefined ? '' : String(args.style)
          const bpm = args.bpm === undefined ? (typeof data.bpm === 'number' && data.bpm > 0 ? data.bpm : 120) : Math.max(40, Math.min(240, Math.round(Number(args.bpm))))
          const addBass = args.bass !== undefined ? args.bass === true : style !== ''
          const tracks = harmonyTracks(parsed.chords.map((chord) => ({ numbers: chord.numbers })), { bpm, addBass, style })
          const seconds = parsed.chords.length * (60 / bpm) * 4
          const laneIds: string[] = []
          tracks.forEach((track, index) => {
            const color = TRACK_COLORS[(lanes.length + index) % TRACK_COLORS.length]?.id ?? 'blue'
            const id = crypto.randomUUID()
            laneIds.push(id)
            lanes.push({
              id, name: track.name, colorId: color, settings: laneSettings(),
              clips: [{
                id: crypto.randomUUID(), type: 'midi', sourceLabel: track.name, timelineStart: 0, trimStart: 0, trimEnd: seconds,
                fadeInDuration: 0, fadeOutDuration: 0, instrument: track.instrument, notes: track.notes,
              }],
            })
          })
          data.lanes = lanes
          data.bpm = bpm
          await dawJson(url, `/api/projects/${String(args.project)}`, { method: 'PUT', body: { data }, signal: exec.signal })
          return {
            id: current.id, name: current.name, bpm, style: style || 'none', bass: addBass, chords: parsed.chords.map((chord) => chord.name),
            lanes: tracks.map((track) => ({ name: track.name, notes: track.notes.length })), bars: parsed.chords.length, seconds,
            open: `/editor/${current.id}`,
          }
        }, exec.signal),
    }),

  ]
}

export function apply(ctx: Context): void {
  for (const tool of dawTools(ctx)) ctx.effect(() => ctx.tools.register(tool), `daw-tools: ${tool.name}`)
}
