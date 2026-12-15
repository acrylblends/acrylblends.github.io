/**
 * The studio's engine: the Python process in `backend/`.
 *
 * ACRYLDAW's generation, its library and its projects live in that process, not in the browser. On its own server the
 * studio starts it when it is not already up (there is a virtual environment in `backend/`), waits until it answers,
 * and stops it when the studio stops. Started by hand (`backend/run.sh`) or by a desktop package, the studio finds it
 * at `ACRYLDAW_API` and starts nothing.
 *
 * The engine is optional in the sense that the interface still loads without it: the page says the engine is offline
 * and the rest of the app keeps working. It is not optional for generating anything.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import { apiBase, engineUp } from '../daw/api.ts'

export const name = 'daw-backend'

export interface BackendConfig {
  /** Start the engine when it is not answering (default true). ACI: `ACRYLDAW_AUTOSTART=off`. */
  readonly autostart?: boolean
  /** The engine's URL, e.g. `http://127.0.0.1:9123`; `ACRYLDAW_API` when absent. */
  readonly api?: string
  /** The interpreter to run the engine with; the backend's virtual environment when absent. */
  readonly python?: string
}

const BACKEND = fileURLToPath(new URL('../../backend/', import.meta.url))

/** Seconds the engine may take to answer before the start is called a failure. Importing torch and the DB is slow on a cold disk. */
const START_TIMEOUT_S = 60

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The interpreter the backend's environment has, on this platform, or undefined when the environment was never made. */
export function venvPython(root = BACKEND): string | undefined {
  const candidates =
    process.platform === 'win32'
      ? [join(root, '.venv', 'Scripts', 'python.exe')]
      : [join(root, '.venv', 'bin', 'python3'), join(root, '.venv', 'bin', 'python')]
  return candidates.find((candidate) => existsSync(candidate))
}

/** The port in a base URL, or undefined when it names no port. */
function portOf(base: string): string | undefined {
  try {
    const url = new URL(base)
    if (url.port !== '') return url.port
    return url.protocol === 'https:' ? '443' : '80'
  } catch {
    return undefined
  }
}

export function apply(ctx: Context, config: BackendConfig = {}): void {
  const base = apiBase(config.api)
  // Tests boot the app without an engine: nothing to start, nothing to wait for.
  const autostart = config.autostart ?? (process.env.ACRYLDAW_AUTOSTART !== 'off' && process.env.NODE_ENV !== 'test')
  let child: ChildProcess | undefined
  let stopping = false
  let disposed = false

  const stop = (): void => {
    stopping = true
    const running = child
    child = undefined
    if (running === undefined || running.exitCode !== null || running.signalCode !== null) return
    running.kill('SIGTERM')
    const hard = setTimeout(() => running.kill('SIGKILL'), 5000)
    hard.unref?.()
  }

  const start = async (): Promise<void> => {
    if (disposed || child !== undefined || !autostart) return
    if (await engineUp(base)) {
      console.log(`[daw-backend] engine already answering at ${base}`)
      return
    }
    const python = config.python ?? venvPython()
    if (python === undefined) {
      console.warn(
        `[daw-backend] no engine at ${base} and no Python environment in backend/.venv: the interface loads, generation does not. Run backend/run.sh once to make it.`,
      )
      return
    }
    const port = portOf(base)
    console.log(`[daw-backend] starting the engine at ${base}`)
    const spawned = spawn(
      python,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', ...(port === undefined ? [] : ['--port', port])],
      { cwd: BACKEND, env: { ...process.env, PYTHONUNBUFFERED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    child = spawned
    spawned.stdout?.on('data', (chunk: Buffer) => process.stdout.write(`[engine] ${chunk.toString()}`))
    spawned.stderr?.on('data', (chunk: Buffer) => process.stderr.write(`[engine] ${chunk.toString()}`))
    spawned.on('exit', (code, signal) => {
      if (child === spawned) child = undefined
      if (!stopping && !disposed) console.warn(`[daw-backend] the engine exited (${signal ?? code})`)
    })
    spawned.on('error', (error) => {
      console.warn(`[daw-backend] could not start the engine: ${error.message}`)
    })
    const deadline = Date.now() + START_TIMEOUT_S * 1000
    while (Date.now() < deadline) {
      if (disposed || stopping) return
      await sleep(400)
      if (spawned.exitCode !== null) {
        console.warn('[daw-backend] the engine stopped while starting; see its lines above')
        return
      }
      if (await engineUp(base)) {
        console.log(`[daw-backend] engine ready at ${base}`)
        return
      }
    }
    console.warn(`[daw-backend] the engine did not answer within ${START_TIMEOUT_S}s; the page will report it offline`)
  }

  ctx.effect(() => {
    void start()
    return () => {
      disposed = true
      stop()
    }
  })
}
