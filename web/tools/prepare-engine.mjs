import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const host = execFileSync('rustc', ['--version', '--verbose'], { encoding: 'utf8', windowsHide: true }).match(/^host: (.+)$/m)?.[1]
if (!host) throw new Error('Unable to determine the Rust build target')
const target = path.join(root, 'web/src-tauri/binaries', `syncthing-engine-${host}${process.platform === 'win32' ? '.exe' : ''}`)
mkdirSync(path.dirname(target), { recursive: true })
console.log('Building the bundled Syncthing engine…')
execFileSync('go', ['run', 'build.go', 'assets'], { cwd: root, stdio: 'inherit', windowsHide: true })
execFileSync('go', ['build', '-o', target, './cmd/syncthing'], { cwd: root, stdio: 'inherit', windowsHide: true })
