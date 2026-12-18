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
const VERSION = '0.2.0-rc.2'
const PATCH_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'patches',
  '@deepseek-ai__dsh-api-session-controller@0.2.0-rc.2.patch',
)
const FILES = {
  'README.md': {
    before: '14b5e0ae01766b4f5a8cd22bab98a3c61d7d4b7b09f810db0e252037d84ceb75',
    after: 'b81c63d85be4d274ae8a493abd0384b64e8b2522404a909fd4d1f8d94a11ea04',
  },
  'README.zh.md': {
    before: 'e842d7c1544e4200259888d7f544751b017649b1c5a9f4c539f46ab6a4788acb',
    after: '14b6d360a2eae5b01758007283662b57e885c70909f034754d79e79a5cb8eac2',
  },
  'lib/client.js': {
    before: '60ec6a006443b40e5ab718f3fa53c301559c5c28427ca650c3851127ce370d43',
    after: 'e211a425b83acc3b8331b9a956b5a9c1c9cb5524c68fed7c37f3330eadf047ff',
  },
  'lib/index.js': {
    before: 'fb0f7b96130f595db20809eeb77a195b05f4a039f931d1e67692f1f74a4dd269',
    after: '4d6f42bc82883c08dff030ebffe64c66a1dd0670153da9e220d1834f53ad1316',
  },
  'lib/types/agent.d.ts': {
    before: '9c0c629d74772da7d5c943de95f0fe4f5e4d3ae707bd8ff03f2d4b06d1ac0050',
    after: 'efb58a93bb79abee941a8f9cee7eab63eca43d5114a27be8609157cf50ca2948',
  },
  'lib/types/client/sessions/session.d.ts': {
    before: '9c1a5a5e0016c0381527bfdb90ec072c02a79b180c8c11b38c8a62c87bd7859a',
    after: 'e7410b11f5dccf5f2fdb2b949e7feaac23f413dea63fccf9ae0adf79b6542bab',
  },
  'lib/types/index.d.ts': {
    before: '2ef63ce19073dde402bfeb9b4d95d8b04e9fc3e5bc4235afe4c9629e6a69d895',
    after: '7672ade5fc5aa0b4c3f3942d8d3472c749bba4263cba0d49b2259d37baf500b0',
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
