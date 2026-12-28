import { afterAll, beforeAll, expect, it } from 'vitest'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { appendFileSync } from 'node:fs'
import { createServer as createHttpServer, type Server } from 'node:http'
import { createSocket } from 'node:dgram'

const binary = resolve(globalThis.process.env.SYNCTHING_MANAGER_TEST_BINARY || 'src-tauri/target/release/syncthing-web.exe')
const credentials = { username: 'acceptance-admin', password: 'isolated-manager-password' }
let process: ChildProcess
let root: string
let base: string
let token = ''
let activeId: string | null = null
let remoteServer: Server
let remoteUrl = ''
const remoteKey = 'isolated-remote-test-key'
const remoteId = 'REMOTE-INSTANCE-DEVICE-ID'
let localGuiPort: number
let localSyncPort: number

async function freePort() {
  const server = createServer()
  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok) })
  const port = (server.address() as { port: number }).port
  await new Promise<void>((ok) => server.close(() => ok()))
  return port
}

async function freeSyncPort(): Promise<number> {
  const port = await freePort()
  const socket = createSocket('udp4')
  const available = await new Promise<boolean>((ok) => {
    socket.once('error', () => ok(false))
    socket.bind(port, '127.0.0.1', () => ok(true))
  })
  socket.close()
  return available ? port : freeSyncPort()
}

async function call(path: string, method = 'GET', body?: unknown, authenticated = true) {
  const response = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', Connection: 'close', ...(authenticated && token ? { Authorization: 'Bearer ' + token } : {}) },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? null), signal: AbortSignal.timeout(30000),
  })
  return { status: response.status, body: await response.json() }
}
async function service(path: string, method = 'GET', body?: unknown) {
  const response = await call('/service/request', 'POST', { path, method, body, instanceId: activeId })
  expect(response.status).toBe(200)
  expect(response.body.status).toBe(200)
  return response.body.body ? JSON.parse(response.body.body) : undefined
}
function expectLocalEnginePorts(guiPort: number, syncPort: number, webRunning: boolean, syncRunning: boolean) {
  if (globalThis.process.platform !== 'win32') return
  const script = `@{ guiTcp = @(Get-NetTCPConnection -State Listen -LocalPort ${guiPort} -ErrorAction SilentlyContinue).Count -gt 0; syncTcp = @(Get-NetTCPConnection -State Listen -LocalPort ${syncPort} -ErrorAction SilentlyContinue).Count -gt 0; syncUdp = @(Get-NetUDPEndpoint -LocalPort ${syncPort} -ErrorAction SilentlyContinue).Count -gt 0 } | ConvertTo-Json -Compress`
  const listeners = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true }))
  expect(listeners).toEqual({ guiTcp: webRunning, syncTcp: syncRunning, syncUdp: syncRunning })
}
async function startBackend() {
  process = spawn(binary, ['--manager-http', base.slice(7), '--manager-home', root], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let diagnostics = ''
  for (const stream of [process.stdout, process.stderr]) stream?.on('data', (chunk: Buffer) => {
    diagnostics += chunk.toString()
    appendFileSync(join(root, 'backend.log'), chunk)
  })
  await new Promise<void>((ok, fail) => {
    process.once('error', fail)
    const deadline = Date.now() + 10000
    const check = async () => {
      try { if ((await call('/session', 'GET', undefined, false)).status === 200) { ok(); return } } catch { /* Starting. */ }
      if (Date.now() > deadline || process.exitCode !== null) { fail(new Error(`Management backend did not start (${process.exitCode}): ${diagnostics}`)); return }
      setTimeout(() => { void check() }, 100)
    }
    void check()
  })
}
async function stopBackend() {
  if (process.exitCode !== null) return
  await new Promise<void>((ok) => { process.once('exit', () => ok()); process.kill() })
}
beforeAll(async () => {
  await mkdir('.acceptance', { recursive: true })
  root = await mkdtemp(resolve('.acceptance/manager-'))
  base = `http://127.0.0.1:${await freePort()}`
  localGuiPort = await freePort()
  localSyncPort = await freeSyncPort()
  const engine = join(resolve(binary, '..'), 'syncthing-engine.exe')
  execFileSync(engine, ['generate', '--home', join(root, 'engine'), '--no-port-probing'], { windowsHide: true })
  const configPath = join(root, 'engine/config.xml')
  let xml = await readFile(configPath, 'utf8')
  xml = xml.replace(/<address>127\.0\.0\.1:8384<\/address>/, `<address>127.0.0.1:${localGuiPort}</address>`)
  xml = xml.replace(/<listenAddress>default<\/listenAddress>/, `<listenAddress>tcp://127.0.0.1:${localSyncPort}</listenAddress><listenAddress>quic://127.0.0.1:${localSyncPort}</listenAddress>`)
  for (const tag of ['globalAnnounceEnabled', 'localAnnounceEnabled', 'natEnabled', 'relaysEnabled', 'startBrowser']) {
    xml = xml.replace(new RegExp(`<${tag}>.*?</${tag}>`, 'g'), `<${tag}>false</${tag}>`)
  }
  await writeFile(configPath, xml)
  await startBackend()
  remoteServer = createHttpServer((request, response) => {
    response.setHeader('Content-Type', 'application/json')
    if (request.headers['x-api-key'] !== remoteKey) { response.writeHead(403).end('{}'); return }
    if (request.url === '/rest/system/ping') response.end('{"ping":"pong"}')
    else if (request.url === '/rest/system/status') response.end(JSON.stringify({ myID: remoteId, uptime: 100 }))
    else if (request.url === '/rest/system/version') response.end('{"version":"v2.0.0"}')
    else if (request.url === '/rest/config') response.end(JSON.stringify({ devices: [{ deviceID: remoteId, name: '测试 NAS' }], folders: [], options: {}, gui: { apiKey: remoteKey } }))
    else response.writeHead(404).end('{}')
  })
  await new Promise<void>((ok) => remoteServer.listen(0, '127.0.0.1', ok))
  remoteUrl = `http://127.0.0.1:${(remoteServer.address() as { port: number }).port}`
})
afterAll(async () => {
  if (token) {
    try { await call('/engine/stop', 'POST') } catch { /* Backend may have failed. */ }
  }
  if (process) await stopBackend()
  if (remoteServer) await new Promise<void>((ok) => remoteServer.close(() => ok()))
})

it('manages persistent instances, isolates requests across switching and keeps the real local engine independent', async () => {
  expect((await call('/session')).body).toMatchObject({ configured: false, authenticated: false })
  for (const service of ['web', 'sync']) {
    for (const action of ['start', 'stop', 'restart']) expect((await call(`/engine/${service}/${action}`, 'POST')).status).toBe(401)
  }
  const created = await call('/account', 'POST', credentials, false)
  expect(created.status).toBe(200)
  token = created.body.token
  expect(await readFile(join(root, 'account.json'), 'utf8')).not.toContain(credentials.password)
  expect((await call('/engine')).body).toMatchObject({ installed: true, running: false })
  const initialInstances = (await call('/instances')).body
  expect(initialInstances.instances).toHaveLength(1)
  expect((await call('/login', 'POST', { ...credentials, password: 'incorrect-password' }, false)).status).toBe(401)
  const started = await call('/engine/web/start', 'POST')
  expect(started.status, JSON.stringify(started.body)).toBe(200)
  expect(started.body).toMatchObject({ running: true, webRunning: true, syncRunning: false, syncPort: localSyncPort })
  expectLocalEnginePorts(localGuiPort, localSyncPort, true, false)
  const controlPath = join(root, 'engine/control.json')
  const initialControl = JSON.parse(await readFile(controlPath, 'utf8')) as { address: string; token: string }
  const enginePid = async () => {
    const control = JSON.parse(await readFile(controlPath, 'utf8')) as typeof initialControl
    const response = await fetch(`http://${control.address}/status`, { headers: { 'X-Control-Token': control.token } })
    return (await response.json()).pid as number
  }
  const originalPid = await enginePid()
  const localId = initialInstances.instances[0].id
  expect((await call('/engine/sync/start', 'POST')).body).toMatchObject({ webRunning: true, syncRunning: true })
  expectLocalEnginePorts(localGuiPort, localSyncPort, true, true)
  expect(await enginePid()).toBe(originalPid)
  expect((await call('/engine/web/stop', 'POST')).body).toMatchObject({ running: true, webRunning: false, syncRunning: true })
  expectLocalEnginePorts(localGuiPort, localSyncPort, false, true)
  expect(await enginePid()).toBe(originalPid)
  await stopBackend()
  await startBackend()
  token = (await call('/login', 'POST', credentials, false)).body.token
  expect((await call('/engine')).body).toMatchObject({ webRunning: false, syncRunning: true })
  expect((await call('/engine/web/start', 'POST')).body).toMatchObject({ webRunning: true, syncRunning: true })
  expect((await call('/engine/sync/stop', 'POST')).body).toMatchObject({ running: true, webRunning: true, syncRunning: false })
  expectLocalEnginePorts(localGuiPort, localSyncPort, true, false)
  const occupiedSync = createServer()
  await new Promise<void>((ok) => occupiedSync.listen(localSyncPort, '127.0.0.1', ok))
  try {
    expect((await call('/engine/sync/start', 'POST')).status).toBe(400)
    expect((await call('/engine')).body).toMatchObject({ webRunning: true, syncRunning: false })
  } finally { await new Promise<void>((ok) => occupiedSync.close(() => ok())) }
  expect((await call('/engine/web/restart', 'POST')).body).toMatchObject({ webRunning: true, syncRunning: false })
  expectLocalEnginePorts(localGuiPort, localSyncPort, true, false)
  expect(await enginePid()).toBe(originalPid)
  expect((await call('/engine/sync/start', 'POST')).body).toMatchObject({ webRunning: true, syncRunning: true })
  expect((await call('/engine/sync/restart', 'POST')).body).toMatchObject({ webRunning: true, syncRunning: true })
  expectLocalEnginePorts(localGuiPort, localSyncPort, true, true)
  expect(await enginePid()).toBe(originalPid)
  expect((await call(`/instances/${localId}/activate`, 'POST')).status).toBe(200)
  activeId = localId
  await service('/rest/config/options', 'PATCH', { globalAnnounceEnabled: false, localAnnounceEnabled: false, natEnabled: false, relaysEnabled: false })
  const xml = await readFile(join(root, 'engine/config.xml'), 'utf8')
  const apiKey = /<apikey>([^<]+)<\/apikey>/.exec(xml)?.[1]
  expect(apiKey).toBeTruthy()
  const status = await service('/rest/system/status')
  const config = await service('/rest/config')
  expect(config.gui.apiKey).toBe('')
  config.options.maxRecvKbps = 246
  await service('/rest/config', 'PUT', config)
  expect((await service('/rest/config')).options.maxRecvKbps).toBe(246)
  expect(await readFile(join(root, 'engine/config.xml'), 'utf8')).toContain(`<apikey>${apiKey}</apikey>`)
  expect(JSON.stringify((await call('/connection')).body)).not.toContain(apiKey)

  // Reattaching the backend must not replace the engine or its configuration.
  await stopBackend()
  await startBackend()
  expect((await call('/engine')).status).toBe(401)
  token = (await call('/login', 'POST', credentials, false)).body.token
  expect((await call('/engine')).body.running).toBe(true)
  expect((await service('/rest/system/status')).myID).toBe(status.myID)
  const external = { name: '家庭 NAS', url: remoteUrl + '/', apiKey: remoteKey }
  const probe = await call('/instances/test', 'POST', external)
  expect(probe.body).toMatchObject({ deviceId: remoteId, name: '测试 NAS', version: 'v2.0.0' })
  const saved = await call('/instances', 'POST', external)
  expect(saved.status, JSON.stringify(saved.body)).toBe(200)
  const remoteInstanceId = saved.body.instance.id
  expect(saved.body.activeId).toBe(localId)
  expect((await service('/rest/system/status')).myID).toBe(status.myID)
  const ciphertext = await readFile(join(root, 'instances', remoteInstanceId + '.bin'))
  expect(ciphertext.toString()).not.toContain(remoteKey)
  expect(await readFile(join(root, 'instances.json'), 'utf8')).not.toContain(remoteKey)
  expect((await call('/instances', 'POST', { ...external, url: remoteUrl })).status).toBe(409)
  expect((await call('/instances/test', 'POST', { ...external, apiKey: 'incorrect-api-key' })).status).toBe(400)
  expect((await call(`/instances/${remoteInstanceId}`, 'PUT', { name: '重命名 NAS', url: remoteUrl, apiKey: '' })).status).toBe(200)
  expect((await call(`/instances/${remoteInstanceId}/activate`, 'POST')).status).toBe(200)
  activeId = remoteInstanceId
  expect((await service('/rest/system/status')).myID).toBe(remoteId)
  expect((await call('/engine/web/stop', 'POST')).body).toMatchObject({ webRunning: false, syncRunning: true })
  expect((await call('/engine/sync/stop', 'POST')).body).toMatchObject({ running: false, webRunning: false, syncRunning: false, syncPort: localSyncPort })
  expectLocalEnginePorts(localGuiPort, localSyncPort, false, false)
  const portProbe = createServer()
  await new Promise<void>((ok) => portProbe.listen(0, '127.0.0.1', ok))
  const newGuiPort = (portProbe.address() as { port: number }).port
  const newLocalUrl = `http://127.0.0.1:${newGuiPort}`
  await new Promise<void>((ok) => portProbe.close(() => ok()))
  const newSyncPort = await freeSyncPort()
  const configured = await call('/engine/config', 'PUT', { deviceName: '配置后的工作电脑', guiPort: newGuiPort, syncPort: newSyncPort })
  expect(configured.status, JSON.stringify(configured.body)).toBe(200)
  expect((await call('/engine')).body).toMatchObject({ url: newLocalUrl, deviceName: '配置后的工作电脑', syncPort: newSyncPort })
  const updatedLocalConfig = await readFile(join(root, 'engine/config.xml'), 'utf8')
  expect(updatedLocalConfig).toContain(`tcp://127.0.0.1:${newSyncPort}`)
  expect(updatedLocalConfig).toContain(`quic://127.0.0.1:${newSyncPort}`)
  expect((await call('/instances')).body.instances.find((instance: { id: string }) => instance.id === localId).url).toBe(newLocalUrl)
  expect((await call('/instances')).body.activeId).toBe(remoteInstanceId)
  expect((await service('/rest/system/status')).myID).toBe(remoteId)
  expect((await call('/service/request', 'POST', { path: '/rest/system/status', method: 'GET', instanceId: localId })).status).toBe(409)
  expect((await call('/service/request', 'POST', { path: '/rest/system/status', method: 'GET' })).status).toBe(409)
  expect((await service('/rest/system/status')).myID).toBe(remoteId)
  const reconfiguredStart = await call('/engine/sync/start', 'POST')
  expect(reconfiguredStart.body).toMatchObject({ running: true, webRunning: false, syncRunning: true, syncPort: newSyncPort })
  expectLocalEnginePorts(newGuiPort, newSyncPort, false, true)
  expect((await call('/instances')).body.activeId).toBe(remoteInstanceId)
  await stopBackend()
  await startBackend()
  token = (await call('/login', 'POST', credentials, false)).body.token
  expect((await call('/engine')).body).toMatchObject({ running: true, webRunning: false, syncRunning: true })
  expect((await call('/instances')).body.activeId).toBe(remoteInstanceId)
  expect((await service('/rest/system/status')).myID).toBe(remoteId)
  expect((await call('/engine/sync/restart', 'POST')).body).toMatchObject({ webRunning: false, syncRunning: true })
  expectLocalEnginePorts(newGuiPort, newSyncPort, false, true)
  expect((await call('/engine/web/start', 'POST')).body).toMatchObject({ webRunning: true, syncRunning: true })
  expect((await call(`/instances/${localId}/activate`, 'POST')).status).toBe(200)
  activeId = localId
  expect((await call('/engine/restart', 'POST')).body.running).toBe(true)
  expect((await service('/rest/config')).options.maxRecvKbps).toBe(246)
  expect((await call('/logout', 'POST')).status).toBe(200)
  expect((await call('/engine')).status).toBe(401)
  token = (await call('/login', 'POST', credentials, false)).body.token
  expect((await call('/engine')).body.running).toBe(true)
  expect((await call('/engine/sync/stop', 'POST')).body).toMatchObject({ running: true, webRunning: true, syncRunning: false })
  expect((await call('/engine/web/stop', 'POST')).body).toMatchObject({ running: false, webRunning: false, syncRunning: false })
  expectLocalEnginePorts(newGuiPort, newSyncPort, false, false)
  const rejected = await call(`/instances/${localId}/activate`, 'POST')
  expect(rejected.status).toBe(400)
  expect((await call('/session')).body.authenticated).toBe(true)
  await stopBackend()
  await startBackend()
  token = (await call('/login', 'POST', credentials, false)).body.token
  expect((await call('/engine')).body.running).toBe(false)
  expect((await call(`/instances/${remoteInstanceId}/activate`, 'POST')).status).toBe(200)
  activeId = remoteInstanceId
  expect((await call(`/instances/${localId}`, 'DELETE')).status).toBe(200)
  expect((await call('/instances')).body.activeId).toBe(remoteInstanceId)
  expect((await call(`/instances/${remoteInstanceId}`, 'DELETE')).body.activeId).toBeNull()
  activeId = null
  expect((await call('/instances')).body).toMatchObject({ activeId: null, instances: [] })
  expect((await fetch(remoteUrl + '/rest/system/status', { headers: { 'X-API-Key': remoteKey } })).status).toBe(200)
})
