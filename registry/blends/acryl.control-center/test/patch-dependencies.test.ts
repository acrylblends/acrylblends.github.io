import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** Throwaway installs live inside the project (`.acrylblends/` is ignored by git), as test/app.test.ts does. */
const root = fileURLToPath(new URL('..', import.meta.url))
const scratch = join(root, '.acrylblends', 'test')
const script = join(root, 'scripts', 'patch-dependencies.mjs')
const PACKAGE = '@deepseek-ai/dsh-api-session-controller'
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const shell = process.platform === 'win32'

const runScript = (cwd: string) =>
  spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' })

const closeType = async (entry: string, cacheBust: string): Promise<unknown> => {
  const module = (await import(
    `${pathToFileURL(entry).href}?${cacheBust}`
  )) as { SessionController?: { prototype: { close?: unknown } } }
  return typeof module.SessionController?.prototype.close
}

test('patches a fresh install of the exact DSH package and adds SessionController.close', async () => {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>
  }
  // The version the app actually installs: a DSH bump runs this test against the new version, where
  // the patch no longer applies and close() is missing, so CI fails instead of dropping the feature.
  const version = manifest.dependencies['@deepseek-ai/dsh-web-app'].replace(/^[\^~]/, '')
  mkdirSync(scratch, { recursive: true })
  const dir = mkdtempSync(join(scratch, 'patch-dependencies-'))
  try {
    writeFileSync(
      join(dir, 'package.json'),
      `${JSON.stringify({ name: 'patch-dependencies-test', private: true, version: '0.0.0', dependencies: { [PACKAGE]: version } }, null, 2)}\n`,
    )
    const install = spawnSync(
      npm,
      ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'],
      { cwd: dir, encoding: 'utf8', shell },
    )
    assert.equal(install.status, 0, `npm install failed: ${install.stderr}`)
    const entry = join(dir, 'node_modules', ...PACKAGE.split('/'), 'lib', 'index.js')
    assert.equal(await closeType(entry, 'before'), 'undefined', 'the published package has no close()')

    const first = runScript(dir)
    assert.equal(first.status, 0, first.stderr)
    assert.match(first.stdout, /patched \(SessionController\.close\)/)
    assert.equal(await closeType(entry, 'after'), 'function', 'SessionController.close exists after the patch')

    const patched = readFileSync(entry)
    const second = runScript(dir)
    assert.equal(second.status, 0, second.stderr)
    assert.match(second.stdout, /already patched/)
    assert.ok(readFileSync(entry).equals(patched), 'a second run changes nothing')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('changes nothing and prints one line when the installed package is not the one the patch was made for', () => {
  mkdirSync(scratch, { recursive: true })
  const dir = mkdtempSync(join(scratch, 'patch-dependencies-mismatch-'))
  try {
    const target = join(dir, 'node_modules', ...PACKAGE.split('/'))
    const index = join(target, 'lib', 'index.js')
    const manifest = join(target, 'package.json')
    const original = 'export const untouched = true\n'
    for (const file of [
      'README.md',
      'README.zh.md',
      'lib/client.js',
      'lib/index.js',
      'lib/types/agent.d.ts',
      'lib/types/client/sessions/session.d.ts',
      'lib/types/index.d.ts',
    ]) {
      mkdirSync(join(target, ...file.split('/').slice(0, -1)), { recursive: true })
      writeFileSync(join(target, ...file.split('/')), original)
    }

    writeFileSync(manifest, JSON.stringify({ name: PACKAGE, version: '0.2.0-rc.3' }))
    const wrongVersion = runScript(dir)
    assert.equal(wrongVersion.status, 0)
    assert.equal(wrongVersion.stdout.trim().split('\n').length, 1, wrongVersion.stdout)
    assert.match(wrongVersion.stdout, /0\.2\.0-rc\.3 is not 0\.2\.0-rc\.2/)
    assert.equal(readFileSync(index, 'utf8'), original)

    writeFileSync(manifest, JSON.stringify({ name: PACKAGE, version: '0.2.0-rc.2' }))
    const wrongFile = runScript(dir)
    assert.equal(wrongFile.status, 0)
    assert.equal(wrongFile.stdout.trim().split('\n').length, 1, wrongFile.stdout)
    assert.match(wrongFile.stdout, /matches neither the patched nor the unpatched version/)
    assert.equal(readFileSync(index, 'utf8'), original)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
