// Applies the DeepSeek Harness SessionController.close patch to this app's installed
// @deepseek-ai/dsh-api-session-controller. Stopgap until upstream ships close() (ACRYL tasks.md T114).
// Patches only the exact version the patch was made for and checks each file's SHA-256 before and after;
// on any mismatch it changes nothing and prints one line. Idempotent, and always exits 0: cloud-sessions
// then keeps its refusal sentence (no live mid-task move) as before.
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE = '@deepseek-ai/dsh-api-session-controller'
const VERSION = '0.3.0-rc.4'
const PATCH_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'patches',
  '@deepseek-ai__dsh-api-session-controller@0.3.0-rc.4.patch',
)
const FILES = {
  'README.md': {
    before: '3e9a276c63b68d4515e6faada943e3e4e688c4dc19b49ab96f31020f29a727d4',
    after: 'f659274849c093486cb858ac0f2dca36be3b70c8e5f34c481732412069493253',
  },
  'README.zh.md': {
    before: '5ea806c914395ab918fa56ac6c8663d8f3c97701556e1ee82620cb3e650f25e2',
    after: 'e6d0beb725d7beecc7a8890473fb14e2ca387bef5fc545e762a9c25b53cd4fe4',
  },
  'lib/index.js': {
    before: 'b01d403a8519fe3f1b18fd7f4a1733b345c0465582776f594d8d13b3b0310c28',
    after: 'c7a8cbd966e51f93e00704dc1c2d3c467329fc4282936a6a358c6618545d4259',
  },
  'lib/types/agent.d.ts': {
    before: '020eefb436a1166b627a0d38e357ffd49bddb6ab4a837d142e411815883e8222',
    after: 'd2bfebfe550819c828955ef2e3860af2a8830f3f1c9098ee9c30f454baf48a02',
  },
  'lib/types/index.d.ts': {
    before: '91e5bb1f97b1fda47ae593f39a688ec49e38a949b25ac4f138908024ac4a6fde',
    after: '298e3908137b0ff713669f0fd203df9b8feb3ad2e749c8a0220f1acffb08ffef',
  },
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

function report(message) {
  console.log(`patch-dependencies: ${message}`)
}

function parsePatch(text) {
  const files = new Map()
  let file
  let hunk
  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line)
      if (match === null || match[1] !== match[2]) throw new Error('malformed diff header')
      file = { path: match[2], hunks: [] }
      hunk = undefined
      files.set(file.path, file)
    } else if (file !== undefined && line.startsWith('@@ ')) {
      const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)
      if (match === null) throw new Error('malformed hunk header')
      hunk = {
        oldStart: Number(match[1]),
        oldCount: match[2] === undefined ? 1 : Number(match[2]),
        newCount: match[4] === undefined ? 1 : Number(match[4]),
        oldLines: [],
        newLines: [],
      }
      file.hunks.push(hunk)
    } else if (hunk !== undefined) {
      if (line === '') continue
      const text = line.slice(1)
      if (line.startsWith(' ')) {
        hunk.oldLines.push(text)
        hunk.newLines.push(text)
      } else if (line.startsWith('-')) hunk.oldLines.push(text)
      else if (line.startsWith('+')) hunk.newLines.push(text)
      else throw new Error(`unexpected diff line: ${line.slice(0, 40)}`)
    }
  }
  for (const parsed of files.values())
    for (const entry of parsed.hunks)
      if (
        entry.oldLines.length !== entry.oldCount ||
        entry.newLines.length !== entry.newCount
      )
        throw new Error(`hunk line counts disagree in ${parsed.path}`)
  return files
}

function applyHunks(content, hunks) {
  const lines = content.split('\n')
  const out = []
  let pos = 0
  for (const hunk of hunks) {
    const start = hunk.oldStart - 1
    if (start < pos || start + hunk.oldLines.length > lines.length)
      throw new Error('hunk outside the file')
    for (let i = 0; i < hunk.oldLines.length; i++)
      if (lines[start + i] !== hunk.oldLines[i])
        throw new Error('hunk does not match the file')
    out.push(...lines.slice(pos, start), ...hunk.newLines)
    pos = start + hunk.oldLines.length
  }
  out.push(...lines.slice(pos))
  return out.join('\n')
}

function main() {
  const target = join(process.cwd(), 'node_modules', ...PACKAGE.split('/'))
  const manifest = JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'))
  if (manifest.name !== PACKAGE)
    return report(`expected ${PACKAGE}, found ${String(manifest.name)}; not patched, live move stays off`)
  if (manifest.version !== VERSION)
    return report(
      `${PACKAGE} ${String(manifest.version)} is not ${VERSION}, the version this patch was made for; not patched, live move stays off`,
    )

  const patch = parsePatch(readFileSync(PATCH_FILE, 'utf8'))
  const names = Object.keys(FILES).sort()
  if (JSON.stringify([...patch.keys()].sort()) !== JSON.stringify(names))
    return report('patch file and file hashes disagree; not patched, live move stays off')

  const current = new Map()
  const states = new Set()
  for (const name of names) {
    const bytes = readFileSync(join(target, ...name.split('/')))
    current.set(name, bytes)
    const hash = sha256(bytes)
    if (hash === FILES[name].before) states.add('before')
    else if (hash === FILES[name].after) states.add('after')
    else
      return report(
        `${PACKAGE} ${VERSION} ${name} matches neither the patched nor the unpatched version; not patched, live move stays off`,
      )
  }
  if (states.size === 1 && states.has('after'))
    return report(`${PACKAGE} ${VERSION} is already patched`)
  if (states.size !== 1 || !states.has('before'))
    return report(`${PACKAGE} ${VERSION} is partly patched; not patched, live move stays off`)

  const next = new Map()
  for (const name of names) {
    const bytes = Buffer.from(
      applyHunks(current.get(name).toString('utf8'), patch.get(name).hunks),
      'utf8',
    )
    if (sha256(bytes) !== FILES[name].after)
      return report(`patching ${name} gave an unexpected result; not patched, live move stays off`)
    next.set(name, bytes)
  }

  const written = []
  try {
    for (const [name, bytes] of next) {
      const path = join(target, ...name.split('/'))
      const temp = `${path}.patch-dependencies.tmp`
      writeFileSync(temp, bytes)
      renameSync(temp, path)
      written.push(name)
    }
    for (const name of names)
      if (sha256(readFileSync(join(target, ...name.split('/')))) !== FILES[name].after)
        throw new Error(`${name} did not read back as patched`)
  } catch (error) {
    for (const name of written) {
      try {
        writeFileSync(join(target, ...name.split('/')), current.get(name))
      } catch {
        // best effort restore of the remaining files; the message below says the patch did not apply
      }
    }
    return report(`could not patch ${PACKAGE} (${error.message}); restored, live move stays off`)
  }
  report(`${PACKAGE} ${VERSION} patched (SessionController.close)`)
}

try {
  main()
} catch (error) {
  report(`${PACKAGE} ${VERSION} not patched (${error.message}); live move stays off`)
}
