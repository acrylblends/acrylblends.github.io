import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  overrides?: Record<string, string>
}

const installed = (name: string): string | undefined => {
  try {
    return (
      JSON.parse(
        readFileSync(join(root, 'node_modules', ...name.split('/'), 'package.json'), 'utf8'),
      ) as { version: string }
    ).version
  } catch {
    return undefined
  }
}

const atLeast = (version: string, minimum: string): boolean => {
  const a = version.split('.').map(Number)
  const b = minimum.split('.').map(Number)
  for (let index = 0; index < 3; index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) > (b[index] ?? 0)
  }
  return true
}

test('MCP packages are on the fixed line: overrides pin >=2.3.0 and no older package is installed', () => {
  assert.equal(packageJson.overrides?.['@modelcontextprotocol/server'], '^2.3.0')
  assert.equal(packageJson.overrides?.['@modelcontextprotocol/client'], '^2.3.0')
  const client = installed('@modelcontextprotocol/client')
  assert.ok(client !== undefined && atLeast(client, '2.3.0'), `client is ${String(client)}`)
  // DSH 0.3's dsh-mcp-client lists @modelcontextprotocol/server only as a devDependency, so a production install has no server copy.
  const server = installed('@modelcontextprotocol/server')
  if (server !== undefined) assert.ok(atLeast(server, '2.3.0'), `server is ${server}`)
})
