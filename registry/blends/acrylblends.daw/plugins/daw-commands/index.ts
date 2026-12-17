/**
 * The studio's slash commands for the frame's composer. They run against the host directly — no model message — and
 * short-cut the things a person repeats while the agent is working: open a project in the editor, press Play, stop.
 * The commands live beside the tools (daw-tools) and share the engine's URL resolution through ../daw/api.ts.
 *
 * In a host without the `commands` service (a headless run, a test) this row simply stays inactive; the tools are
 * declared separately so nothing is lost.
 */
import type { Context } from '@deepseek-ai/cordis'
import { apiBase, engineUp } from '../daw/api.ts'

export const name = 'daw-commands'
export const inject = ['commands'] as const

interface ProjectRow {
  id: number
  name: string
  updated_at: string
}

interface Invocation {
  rawInput: string
  signal?: AbortSignal
}

interface CommandResult {
  kind: 'success' | 'error'
  text: string
}

interface CommandsService {
  register(command: {
    name: string
    description: string
    input?: { hint?: string }
    handler: (invocation: Invocation) => Promise<CommandResult>
  }): unknown
}

interface Door {
  run(verb: string, input: unknown, signal: AbortSignal): Promise<{ text?: string; value?: unknown }>
}

const DOWN =
  'The ACRYLDAW engine is not running. Start it with backend/run.sh (or npm start, which starts it when backend/.venv exists).'

const norm = (value: string): string => value.trim().toLowerCase()

const signalOf = (invocation: Invocation): AbortSignal => invocation.signal ?? new AbortController().signal

/** The projects the engine lists, or null when it is not up. */
async function listProjects(): Promise<ProjectRow[] | null> {
  const url = apiBase()
  if (!(await engineUp(url))) return null
  try {
    const response = await fetch(`${url}/api/projects`)
    if (!response.ok) return null
    return ((await response.json()) as { data?: ProjectRow[] }).data ?? []
  } catch {
    return null
  }
}

/** Press a transport control on the open page through the door (Play/Pause lives in the page, not the engine). */
async function pressTransport(ctx: Context, label: RegExp, signal: AbortSignal): Promise<{ ok: boolean; text: string }> {
  const door = ctx.get('door') as Door | undefined
  if (door === undefined) {
    return { ok: false, text: 'No studio page is open in this host — the transport lives in the page. Open the editor first (/daw-open <project>).' }
  }
  try {
    const looked = await door.run('look', {}, signal)
    const line = String(looked.text ?? '').split('\n').find((l) => label.test(l) && /\d+\.\d+/.test(l))
    if (!line) return { ok: false, text: 'The open page has no transport control here; open a project in the editor first.' }
    const ref = /(\d+\.\d+)/.exec(line)?.[1]
    if (!ref) return { ok: false, text: 'The transport control was found but its reference could not be read.' }
    await door.run('act', { op: 'click', ref }, signal)
    return { ok: true, text: `Pressed ${line.trim()}.` }
  } catch (error) {
    return { ok: false, text: error instanceof Error ? error.message : String(error) }
  }
}

export function apply(ctx: Context): void {
  const commands = ctx.get('commands') as CommandsService | undefined
  if (commands === undefined) return

  commands.register({
    name: 'daw-open',
    description: 'Open a studio project in the editor (id or name); with no argument, list the projects',
    input: { hint: '<project id or name>' },
    handler: async (invocation) => {
      const projects = await listProjects()
      if (projects === null) return { kind: 'error', text: DOWN }
      const wanted = invocation.rawInput.trim()
      if (wanted === '') {
        const lines = projects.map((p) => `#${p.id} ${p.name}`).join('\n')
        return { kind: 'success', text: projects.length ? `Projects:\n${lines}\nUse /daw-open <id or name> to open one.` : 'No projects yet.' }
      }
      const byId = /^\d+$/.test(wanted) ? projects.find((p) => p.id === Number(wanted)) : undefined
      const found =
        byId ??
        projects.find((p) => norm(p.name) === norm(wanted)) ??
        projects.find((p) => norm(p.name).includes(norm(wanted)))
      if (!found) return { kind: 'error', text: `No project named or numbered "${wanted}" (see /daw-open for the list).` }
      const path = `/editor/${found.id}`
      const door = ctx.get('door') as Door | undefined
      if (door === undefined) return { kind: 'error', text: `No studio page is open in this host — open ${path} yourself.` }
      try {
        await door.run('act', { op: 'navigate', path }, signalOf(invocation))
        return { kind: 'success', text: `Opened ${found.name} (#${found.id}) in the editor.` }
      } catch (error) {
        return {
          kind: 'error',
          text: `The page did not navigate (${error instanceof Error ? error.message : String(error)}); open ${path} yourself.`,
        }
      }
    },
  })

  commands.register({
    name: 'daw-play',
    description: 'Press Play (or Pause, when it is already playing) on the open studio page',
    handler: async (invocation) => {
      const result = await pressTransport(ctx, /(play|pause)/i, signalOf(invocation))
      return { kind: result.ok ? 'success' : 'error', text: result.text }
    },
  })

  commands.register({
    name: 'daw-stop',
    description: 'Stop playback on the open studio page (presses Pause when the transport is playing)',
    handler: async (invocation) => {
      const result = await pressTransport(ctx, /pause/i, signalOf(invocation))
      return { kind: result.ok ? 'success' : 'error', text: result.text }
    },
  })
}
