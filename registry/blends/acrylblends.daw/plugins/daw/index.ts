/**
 * The studio page, and the bridge to its engine.
 *
 * The interface is a Vue app built into `frontend/dist`: a timeline, a mixer, a library and the generation screens.
 * What it cannot do in the browser — keep projects, store audio, run models — the Python engine in `backend/` does.
 * This plugin serves the built interface and forwards `/api/*` to that engine, so one address is the whole studio.
 *
 * Served at the root on its own server (`npm start`), or under a prefix when the ACRYL frame hosts it. The built
 * assets are relative (`base: './'` in vite.config.ts), and a page served under a prefix gets a `<base>` plus a small
 * script that puts `/api` back under the prefix, so the same build works in both places.
 */
import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import { Acryl } from '../router/src/index.ts'
import type {} from '../router/src/index.ts'
import { apiBase } from './api.ts'

export const name = 'daw'
export const inject = ['router']

/** The built interface. `npm run build` in `frontend/` writes it; the folder is not in git. */
const DIST = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))

/** The written documentation: `docs/index.html` and its screenshots, committed with the app. */
const DOCS = resolve(fileURLToPath(new URL('../../docs/', import.meta.url)))

/**
 * The interface's own paths: every route the Vue router declares (frontend/src/router.ts), plus the files vite
 * copies from public/. Listed rather than served by a catch-all on purpose — a catch-all would also answer, and so
 * hide, the routes that plugins installed while the app runs add afterwards (the builder's, an extension's).
 */
export const SPA_ROUTES: readonly string[] = [
  '/',
  '/create',
  '/library',
  '/harmony',
  '/sheet',
  '/editor',
  '/editor/:id',
  '/models',
  '/ace-music',
  '/ace-step',
  '/ace-step/lora',
  '/yue2',
  '/stable-audio',
  '/idea',
]

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}

/** Hop-by-hop headers belong to one connection, and `content-encoding` is already undone by fetch. */
const NOT_FORWARDED = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-encoding',
  'content-length',
  'set-cookie',
  // curl sends `Expect: 100-continue` on uploads over 1 MB, and fetch refuses to forward it; the body is sent anyway.
  'expect',
])

/**
 * The interface under a prefix (the frame's `/app`): the page is loaded at `/app/`, but the app asks for `/api/...`
 * and hands media URLs like `/api/tracks/1/audio` to `<audio>`. A `<base>` makes the relative assets resolve under
 * the prefix; this script does the same for absolute `/api` paths, whatever sets them (fetch, XHR, a media element's
 * `src`, a link's `href`).
 */
function prefixBootstrap(prefix: string): string {
  return `<base href="${prefix}/">
<script>(function(){
  var PREFIX = ${JSON.stringify(prefix)}
  // The door's channel stays at the root: it is the frame's, not the studio's engine, and a WebSocket cannot be
  // proxied by fetch.
  var HOST = ['/api/acryl-door/']
  function rebase(value){
    if (typeof value !== 'string' || value.charAt(0) !== '/') return value
    if (value === PREFIX || value.indexOf(PREFIX + '/') === 0) return value
    for (var i = 0; i < HOST.length; i++) if (value.indexOf(HOST[i]) === 0) return value
    return PREFIX + value
  }
  var baseFetch = window.fetch
  window.fetch = function(input, init){
    if (typeof input === 'string') input = rebase(input)
    else if (input instanceof Request) { var u = rebase(input.url); if (u !== input.url) input = new Request(u, input) }
    return baseFetch.call(this, input, init)
  }
  var open = XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open = function(method, url){
    var args = Array.prototype.slice.call(arguments)
    args[1] = rebase(url)
    return open.apply(this, args)
  }
  function patchSrc(proto){
    var d = Object.getOwnPropertyDescriptor(proto, 'src')
    if (!d || !d.set) return
    Object.defineProperty(proto, 'src', { get: d.get, set: function(v){ d.set.call(this, rebase(v)) }, configurable: true })
  }
  patchSrc(HTMLMediaElement.prototype)
  patchSrc(HTMLImageElement.prototype)
  patchSrc(HTMLScriptElement.prototype)
})()</script>`
}

/** A page for a checkout whose interface has not been built yet: the message says the one command that fixes it. */
const NOT_BUILT = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ACRYLDAW — build the interface</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:44rem;margin:12vh auto;padding:0 1.5rem;color:#e7e9ee;background:#0c0d12}
code{background:#1a1d26;padding:.15rem .4rem;border-radius:.3rem}pre{background:#1a1d26;padding:1rem;border-radius:.5rem;overflow:auto}</style></head>
<body><h1>ACRYLDAW</h1><p>The interface is not built yet. In the repository:</p>
<pre>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</pre>
<p>Then reload this page. The engine (<code>backend/</code>) needs its own setup: <code>backend/run.sh</code> creates a virtual environment on its first run.</p></body></html>`

/** The file under `root` that `path` names, or undefined. Only real files inside the folder: `..`, an absolute path or a link out all give undefined. */
async function fileInside(root: string, path: string): Promise<string | undefined> {
  if (path === '' || path.includes('\0')) return undefined
  const candidate = resolve(root, `.${path.startsWith('/') ? path : `/${path}`}`)
  if (candidate !== root && !candidate.startsWith(root + sep)) return undefined
  try {
    if (!(await stat(candidate)).isFile()) return undefined
    return candidate
  } catch {
    return undefined
  }
}

export interface DawConfig {
  /** The engine's URL; `ACRYLDAW_API` when absent, else {@link DEFAULT_API}. */
  readonly api?: string
  /** Where this app is mounted: the root when absent, `/app` in the ACRYL frame. */
  readonly prefix?: string
}

export function apply(ctx: Context, config: DawConfig = {}): void {
  const prefix = (config.prefix ?? '').replace(/\/+$/u, '')
  const base = apiBase(config.api)
  const root = resolve(DIST)
  const app = new Acryl()

  /** The request's path with the mount prefix taken off: `/app/api/x` under `/app` is `/api/x`. */
  const ownPath = (path: string): string => (prefix !== '' && path.startsWith(prefix) ? path.slice(prefix.length) || '/' : path)

  // The engine: everything the interface asks for, forwarded with its method, its body and its answer as it is.
  // No buffering beyond one response, because the answer may be a WAV file or a ZIP download.
  app.all('/api/*', async (c) => {
    const incoming = new URL(c.req.url)
    const path = ownPath(incoming.pathname)
    const target = `${base}${path}${incoming.search}`
    const headers = new Headers()
    for (const [key, value] of c.req.raw.headers) {
      if (!NOT_FORWARDED.has(key.toLowerCase()) && key.toLowerCase() !== 'host') headers.set(key, value)
    }
    const method = c.req.method
    const body = method === 'GET' || method === 'HEAD' ? undefined : await c.req.raw.arrayBuffer()
    let response: Response
    try {
      response = await fetch(target, { method, headers, ...(body === undefined ? {} : { body }) })
    } catch (error) {
      return c.json(
        {
          error: `the ACRYLDAW engine is not running at ${base}`,
          detail: error instanceof Error ? `${error.message}${error.cause instanceof Error ? `: ${error.cause.message}` : ''}` : String(error),
          hint: 'start it with backend/run.sh, or let the daw-backend row start it (blend.yaml)',
        },
        502,
      )
    }
    const out = new Headers()
    for (const [key, value] of response.headers) if (!NOT_FORWARDED.has(key.toLowerCase())) out.set(key, value)
    const payload = await response.arrayBuffer()
    return new Response(payload.byteLength === 0 ? null : payload, {
      status: response.status,
      headers: out,
    })
  })

  /** Whether the page's build is there at all. */
  const built = (): boolean => existsSync(join(root, 'index.html'))

  /** index.html, with the door's script in development: `look` and `act` see the studio's page like they see a template page. */
  const page = async (c: { body: (body: string, status?: number, headers?: Record<string, string>) => Response }) => {
    if (!built()) return c.body(NOT_BUILT, 503, { 'cache-control': 'no-cache' })
    let html = await readFile(join(root, 'index.html'), 'utf8')
    // A <base> for every page, not only one under a prefix: the build's assets are relative (`base: './'`), and
    // resolved against a nested route (/editor/1) they would look for /editor/assets/... . With the base they resolve
    // from the app's root, and the Vue router's history reads the same base.
    const head = `<base href="${prefix === '' ? '/' : `${prefix}/`}">`
    html = html.replace('<head>', `<head>\n${head}${prefix !== '' ? prefixBootstrap(prefix) : ''}`)
    if (process.env.NODE_ENV !== 'production' && process.env.ACRYL_DOOR !== 'off') {
      html = html.replace('</head>', '<script type="module" src="/api/acryl-door/page.js"></script></head>')
    }
    return c.body(html, 200, { 'content-type': TYPES['.html']!, 'cache-control': 'no-cache' })
  }

  for (const route of SPA_ROUTES) app.get(route, page)

  // The documentation: `/docs` (with or without the slash) and the files beside it. A <base> so its relative images
  // resolve from /docs/ in both cases.
  // The Hono-style handler context of the app router; typed loosely because it differs from Cordis's Context.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const docsIndex = async (c: any) => {
    const file = join(DOCS, 'index.html')
    if (!existsSync(file)) return c.json({ error: 'the documentation is not in this checkout' }, 404)
    const html = (await readFile(file, 'utf8')).replace('<head>', `<head>\n<base href="${prefix}/docs/">`)
    return c.body(html, 200, { 'content-type': TYPES['.html']!, 'cache-control': 'no-cache' })
  }
  app.get('/docs', docsIndex)
  app.get('/docs/', docsIndex)
  app.get('/docs/*', async (c) => {
    const path = ownPath(new URL(c.req.url).pathname).slice('/docs'.length)
    const file = await fileInside(DOCS, path)
    if (file === undefined) return c.json({ error: 'not found' }, 404)
    return c.body(new Uint8Array(await readFile(file)), 200, {
      'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    })
  })

  // Hashed assets and the files vite copies from public/: served from the build, and only when they are there.
  for (const [mount, folder] of [
    ['/assets/*', 'assets'],
    ['/fonts/*', 'fonts'],
    ['/piano/*', 'piano'],
  ] as const) {
    app.get(mount, async (c) => {
      const path = ownPath(new URL(c.req.url).pathname).slice(`/${folder}`.length)
      const file = await fileInside(join(root, folder), path)
      if (file === undefined) return c.json({ error: 'not found' }, 404)
      const contents = await readFile(file)
      return c.body(new Uint8Array(contents), 200, {
        'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'public, max-age=31536000, immutable',
      })
    })
  }
  for (const name of ['favicon.svg', 'icons.svg']) {
    app.get(`/${name}`, async (c) => {
      const file = await fileInside(root, `/${name}`)
      if (file === undefined) return c.json({ error: 'not found' }, 404)
      return c.body(new Uint8Array(await readFile(file)), 200, {
        'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      })
    })
  }

  ctx.router.route(prefix === '' ? '/' : prefix, app)
}
