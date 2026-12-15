/**
 * Start the desktop window with a clean environment.
 *
 * When the app is opened from another Electron program (the ACRYL Control Center) the child inherits
 * `ELECTRON_RUN_AS_NODE=1`, and then Electron behaves as plain Node: `import { BrowserWindow } from 'electron'`
 * fails with "does not provide an export named 'BrowserWindow'". Dropping the variable for this child fixes it.
 */
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const bin = join(root, 'node_modules', '@acryldev', 'desktop-shell', 'lib', 'bin.js')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const child = spawn(process.execPath, [bin, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', env })
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
