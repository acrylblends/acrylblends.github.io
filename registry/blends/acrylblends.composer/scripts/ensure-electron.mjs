/**
 * Make a desktop start work even on a machine that has never run one.
 *
 * `@acryldev/desktop-shell` lists Electron as a peer dependency, and npm's script policy may block Electron's own
 * postinstall, so a fresh app can have the package and no binary — which is what "the download failed" usually means.
 * This runs before `npm run desktop`, installs what is missing, and never touches package.json.
 */
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const run = (command, args) => spawnSync(command, args, { cwd: root, stdio: 'inherit', env })
const electron = join(root, 'node_modules', 'electron')

if (!existsSync(electron)) {
  console.log('desktop: Electron is not installed here yet — installing it (this happens once)…')
  const install = run('npm', ['i', '--no-save', '--no-package-lock', 'electron@44.9.3', '--no-audit', '--no-fund'])
  if (install.status !== 0 || !existsSync(electron)) {
    // Some npm versions answer "up to date" and add nothing; take the tarball apart by hand instead.
    console.log('desktop: npm did not add it — fetching the package directly…')
    const pack = run('npm', ['pack', 'electron@44.9.3', '--pack-destination', root])
    if (pack.status !== 0) {
      console.error('desktop: could not fetch Electron. Run: npm i --no-save electron@44.9.3')
      process.exit(1)
    }
    const { readdirSync } = await import('node:fs')
    const tarball = readdirSync(root).find((name) => name.startsWith('electron-44.9.3') && name.endsWith('.tgz'))
    if (tarball === undefined) {
      console.error('desktop: the Electron tarball was not written')
      process.exit(1)
    }
    const { rmSync } = await import('node:fs')
    rmSync(electron, { recursive: true, force: true })
    run('mkdir', ['-p', electron])
    const untar = run('tar', ['-xzf', join(root, tarball), '-C', electron, '--strip-components=1'])
    const { unlinkSync } = await import('node:fs')
    unlinkSync(join(root, tarball))
    if (untar.status !== 0 || !existsSync(join(electron, 'install.js'))) {
      console.error('desktop: could not unpack Electron')
      process.exit(1)
    }
  }
}

const binary = join(electron, 'dist')
const marker = join(electron, 'path.txt')
if (!existsSync(binary) || !existsSync(marker)) {
  console.log('desktop: downloading the Electron binary (once)…')
  const download = run(process.execPath, [join(electron, 'install.js')])
  if (download.status !== 0 || !existsSync(marker)) {
    console.error('desktop: the Electron binary did not download. Check the network, then run: node node_modules/electron/install.js')
    process.exit(1)
  }
}

console.log('desktop: Electron is ready')
