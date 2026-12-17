#!/usr/bin/env node
/**
 * The store-install smoke test: take the published ACRYLDAW archive (or a local .tgz), unpack it, start the app from
 * the unpacked package alone, and check what a store install needs — the bundled interface is there, the server
 * answers, the docs answer at /docs and /docs/ — and, where playwright-core is installed, that the home page and a
 * template's editor render without page errors.
 *
 *   node scripts/check-archive.mjs [archive.tgz] [port]
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const DEFAULT_URL = 'https://acrylblends.github.io/registry/blends/acrylblends.daw.tgz'
const archiveArg = process.argv[2]
const port = Number(process.argv[3]) || 3991
const dir = mkdtempSync(join(tmpdir(), 'acryldaw-archive-'))
const tgz = join(dir, 'archive.tgz')

function fail(message) {
  console.error(`FAIL ${message}`)
  cleanup()
  process.exit(1)
}
function cleanup() {
  try { server?.kill('SIGTERM') } catch {}
  try { rmSync(dir, { recursive: true, force: true }) } catch {}
}

let server = null
try {
  if (archiveArg) {
    execFileSync('cp', [archiveArg, tgz])
    console.log(`archive: ${archiveArg}`)
  } else {
    console.log(`archive: ${DEFAULT_URL}`)
    const res = await fetch(`${DEFAULT_URL}?x=${Date.now()}`)
    if (!res.ok) fail(`could not download the archive: HTTP ${res.status}`)
    writeFileSync(tgz, Buffer.from(await res.arrayBuffer()))
  }
  if (!tgz || !existsSync(tgz)) fail('no archive')
  execFileSync('tar', ['-xzf', tgz, '-C', dir])
  const pkg = join(dir, 'package')
  if (!existsSync(join(pkg, 'blend.yaml'))) fail('the archive has no package/blend.yaml')
  if (!existsSync(join(pkg, 'frontend', 'dist', 'index.html'))) fail('the archive has no built interface (frontend/dist/index.html)')
  if (!existsSync(join(pkg, 'docs', 'index.html'))) fail('the archive has no docs/index.html')
  console.log('unpacked: blend.yaml, frontend/dist/index.html and docs/index.html are present')

  // The archive carries the source, not node_modules: use the checkout's install (same dependencies).
  if (!existsSync(join(pkg, 'node_modules'))) {
    if (!existsSync(join(ROOT, 'node_modules'))) fail(`no node_modules in ${ROOT} — run npm install there first`)
    symlinkSync(join(ROOT, 'node_modules'), join(pkg, 'node_modules'), 'dir')
  }

  server = spawn(process.execPath, ['--import', './plugins/node-server/src/register.ts', 'src/main.ts'], {
    cwd: pkg,
    env: { ...process.env, ACRYLBLENDS_PORT: String(port), ACRYL_DOOR: 'off', ACRYLDAW_AUTOSTART: 'off' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let log = ''
  server.stdout.on('data', (chunk) => { log += chunk })
  server.stderr.on('data', (chunk) => { log += chunk })

  const base = `http://127.0.0.1:${port}`
  const waitUntil = Date.now() + 30000
  let root = null
  while (Date.now() < waitUntil) {
    try {
      const res = await fetch(`${base}/`)
      if (res.status === 200) { root = await res.text(); break }
    } catch {}
    await new Promise((r) => setTimeout(r, 400))
  }
  if (root === null) fail(`the server did not answer on ${base}/ in 30 s:\n${log.slice(-600)}`)

  const asset = /assets\/index-[A-Za-z0-9_-]+\.js/.exec(root)?.[0]
  if (!asset) fail('the served page names no built script')
  for (const [label, url, want] of [
    ['page script', `${base}/${asset}`, 200],
    ['docs', `${base}/docs`, 200],
    ['docs (trailing slash)', `${base}/docs/`, 200],
    ['home', `${base}/`, 200],
  ]) {
    const res = await fetch(url)
    if (res.status !== want) fail(`${label} ${url} answered ${res.status}, wanted ${want}`)
    console.log(`ok  ${label.padEnd(22)} ${res.status}`)
  }

  // The browser part is optional: playwright-core is not an app dependency. PLAYWRIGHT_CORE may name a module path.
  let chromium = null
  const load = async (specifier) => {
    try {
      const mod = await import(specifier)
      chromium = mod.chromium ?? mod.default?.chromium ?? null
    } catch {}
  }
  if (process.env.PLAYWRIGHT_CORE) await load(process.env.PLAYWRIGHT_CORE)
  if (chromium === null) await load('playwright-core')
  if (chromium === null) {
    console.log('skip browser check: playwright-core is not installed in this checkout (set PLAYWRIGHT_CORE to its path)')
  } else {
    const browser = await chromium.launch({ channel: 'chrome', headless: true })
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${base}/`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(1500)
      const text = await page.locator('body').innerText()
      if (text.length < 200) fail('the home page rendered almost nothing')
      await page.getByRole('button', { name: /Lo-fi/ }).first().click()
      await page.waitForURL(/\/editor\/\d+/, { timeout: 15000 })
      await page.waitForTimeout(4000)
      const editor = await page.locator('body').innerText()
      if (!/Intro/.test(editor) || (await page.getByRole('button', { name: /^Play$/ }).count()) === 0) fail('the editor did not render a template')
      if (errors.length > 0) fail(`page errors: ${errors.slice(0, 2).join(' | ')}`)
      // the template project the check opened is removed again from the local library
      const opened = Number(new URL(page.url()).pathname.split('/').pop())
      if (Number.isFinite(opened)) await fetch(`${base}/api/projects/${opened}`, { method: 'DELETE' }).catch(() => {})
      console.log('ok  browser                home and a template editor render without page errors')
    } finally {
      await browser.close()
    }
  }
  console.log('PASS the store archive runs the studio')
} catch (error) {
  console.error(error)
  cleanup()
  process.exit(1)
}
cleanup()
