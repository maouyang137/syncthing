import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer } from 'node:net'

const root = fileURLToPath(new URL('../', import.meta.url))
const probe = createServer()
await new Promise((resolve, reject) => {
  probe.once('error', () => reject(new Error('管理后台端口 18484 已被占用，请先关闭已有的开发管理端。')))
  probe.listen(18484, '127.0.0.1', resolve)
})
await new Promise(resolve => probe.close(resolve))
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: 'inherit', windowsHide: true })
run(process.execPath, ['tools/prepare-engine.mjs'])
console.log('Building the local management backend…')
run('cargo', ['build', '--release', '--manifest-path', 'src-tauri/Cargo.toml'])
const backend = spawn(path.join(root, 'src-tauri/target/release', process.platform === 'win32' ? 'syncthing-web.exe' : 'syncthing-web'), [
  '--manager-http', '127.0.0.1:18484', '--manager-home', path.join(root, '.acceptance/manager-dev'),
], { cwd: root, stdio: 'inherit', windowsHide: true })
let backendFailure
backend.on('error', error => { backendFailure = error })
backend.on('exit', code => { backendFailure = new Error(`管理后台已退出（${code}）`) })
try {
  const deadline = Date.now() + 10000
  while (true) {
    if (backendFailure) throw backendFailure
    try {
      const response = await fetch('http://127.0.0.1:18484/session', { signal: AbortSignal.timeout(1000) })
      if (response.ok) break
    } catch { /* The backend is still starting. */ }
    if (Date.now() > deadline) throw new Error('管理后台启动超时')
    await new Promise(resolve => setTimeout(resolve, 100))
  }
} catch (error) { backend.kill(); throw error }
const frontend = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', windowsHide: true })
const stop = () => { frontend.kill(); backend.kill() }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
backend.on('exit', (code) => { if (code) { frontend.kill(); process.exitCode = code } })
frontend.on('error', error => { console.error(error.message); stop(); process.exitCode = 1 })
frontend.on('exit', (code) => { backend.kill(); process.exitCode = code ?? 0 })
