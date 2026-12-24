#!/usr/bin/env node
/**
 * Cut a release: one version, everywhere, one tag, one push.
 *
 *   node scripts/release.mjs 0.41.0 [--message "Cut 0.41.0: …"] [--dry] [--allow-dirty]
 *
 * It bumps package.json and blend.yaml, regenerates the lock, runs the tests and the typecheck, commits, tags
 * vX.Y.Z and pushes main and the tag. A dirty tree is refused unless --allow-dirty, because a release built on
 * half-written files is how version drift starts.
 */
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const version = args.find((arg) => /^\d+\.\d+\.\d+$/.test(arg))
const dry = args.includes('--dry')
const allowDirty = args.includes('--allow-dirty')
const messageAt = args.indexOf('--message')
const message = messageAt >= 0 ? args[messageAt + 1] : `Cut ${version}`
if (version === undefined) {
  console.error('usage: node scripts/release.mjs <x.y.z> [--message "…"] [--dry] [--allow-dirty]')
  process.exit(1)
}

const run = (command) => {
  console.log(`\n$ ${command}`)
  if (!dry) execSync(command, { cwd: root, stdio: 'inherit' })
}

const status = execSync('git status --porcelain', { cwd: root, encoding: 'utf8' })
if (status.trim() !== '' && !allowDirty) {
  console.error('the tree is dirty — commit first, or pass --allow-dirty')
  console.error(status.trim().split('\n').slice(0, 8).join('\n'))
  process.exit(1)
}

const pkgPath = join(root, 'package.json')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
if (pkg.version === version) {
  console.error(`package.json is already ${version}`)
  process.exit(1)
}
pkg.version = version
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

const blendPath = join(root, 'blend.yaml')
const blend = readFileSync(blendPath, 'utf8')
const bumped = blend.replace(/^ {2}version: .*$/m, `  version: ${version}`)
if (bumped === blend) {
  console.error('blend.yaml has no version line to bump')
  process.exit(1)
}
writeFileSync(blendPath, bumped)

run('npm run lock')
run('npm test')
run('npm run check')
run('git add -A')
run(`git commit -m ${JSON.stringify(message)}`)
run(`git tag -a v${version} -m v${version}`)
run('git push origin main')
run(`git push origin v${version}`)
console.log(dry ? `\n(dry run) would release ${version}` : `\nreleased ${version} — now sync the registry entry and open its PR`)
