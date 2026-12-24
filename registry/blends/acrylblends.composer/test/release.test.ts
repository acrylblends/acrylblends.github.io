import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)

test('package.json and blend.yaml carry the same version — the drift guard', () => {
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  const blend = readFileSync(new URL('blend.yaml', root), 'utf8')
  const blendVersion = /^ {2}version: (.+)$/m.exec(blend)?.[1]?.trim()
  assert.equal(blendVersion, pkg.version, 'the two version lines must match')
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
})

test('the release script exists and the lock is committed beside it', () => {
  assert.ok(existsSync(new URL('scripts/release.mjs', root)))
  assert.ok(existsSync(new URL('blend.lock.json', root)))
  const script = readFileSync(new URL('scripts/release.mjs', root), 'utf8')
  assert.match(script, /blend\.yaml/)
  assert.match(script, /git tag -a v/)
})
