import { afterAll, beforeAll, expect, it } from 'vitest'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createServer } from 'node:net'
import { SyncthingApi, folderQuery } from '@/services/api'
import { connectService, refreshService, removeEntity, saveDevice, saveFolder, saveServiceSettings, scanFolders, setDevicePaused, setFolderPaused, useService } from '@/services/runtime'
import { getData } from '@/store/app'

// All configuration and test files live below .acceptance. No user service is used.
const binary = resolve(process.env.SYNCTHING_TEST_BINARY || '.acceptance/syncthing.exe')
const key = 'isolated-acceptance-key'
const nodes: { process: ChildProcess; api: SyncthingApi; dir: string; port: number }[] = []
let root: string

async function freePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const port = (server.address() as { port: number }).port
  await new Promise<void>((ok, fail) => server.close((error) => error ? fail(error) : ok()))
  return port
}

async function until(check: () => Promise<boolean>, timeout = 30000) {
  const deadline = Date.now() + timeout
  let last: unknown
  while (Date.now() < deadline) {
    try { if (await check()) return } catch (error) { last = error }
    await new Promise((done) => setTimeout(done, 250))
  }
  throw new Error('Acceptance condition timed out', { cause: last })
}

async function startNode(name: string) {
  const dir = join(root, name)
  const port = await freePort()
  const syncPort = await freePort()
  const generated = spawnSync(binary, ['generate', '--home=' + dir, '--no-port-probing'], { windowsHide: true })
  if (generated.status !== 0) throw new Error('Build the test binary first: go run build.go assets && go build -o web/.acceptance/syncthing.exe ./cmd/syncthing')
  const configPath = join(dir, 'config.xml')
  let xml = await readFile(configPath, 'utf8')
  xml = xml.replace(/<gui[\s\S]*?<\/gui>/, `<gui enabled="true" tls="false"><address>127.0.0.1:${port}</address><apikey>${key}</apikey></gui>`)
  for (const [tag, value] of Object.entries({
    listenAddress: `tcp://127.0.0.1:${syncPort}`, startBrowser: 'false', localAnnounceEnabled: 'false',
    globalAnnounceEnabled: 'false', relaysEnabled: 'false', natEnabled: 'false', autoUpgradeIntervalH: '0',
  })) xml = xml.replace(new RegExp(`<${tag}>.*?</${tag}>`, 'g'), `<${tag}>${value}</${tag}>`)
  await writeFile(configPath, xml)
  const child = spawn(binary, ['serve', '--home=' + dir, '--no-browser', '--no-upgrade', '--no-restart'], {
    windowsHide: true, stdio: 'ignore', env: { ...process.env, STMONITORED: '1', STINTERNALCONTROL: `acceptance-control-${name}` },
  })
  const api = new SyncthingApi({ url: `http://127.0.0.1:${port}`, apiKey: key })
  const node = { process: child, api, dir, port: syncPort }
  nodes.push(node)
  await until(async () => !!(await api.get<{ myID: string }>('/rest/system/status')).myID)
  return node
}

async function controlService(node: typeof nodes[number], service: 'gui' | 'sync', enabled: boolean) {
  const control = JSON.parse(await readFile(join(node.dir, 'control.json'), 'utf8')) as { address: string; token: string }
  const response = await fetch(`http://${control.address}/${service}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Control-Token': control.token },
    body: JSON.stringify({ enabled }), signal: AbortSignal.timeout(20000),
  })
  expect(response.status).toBe(200)
}

beforeAll(async () => {
  await mkdir('.acceptance', { recursive: true })
  root = await mkdtemp(resolve('.acceptance/run-'))
})

afterAll(async () => {
  await Promise.all(nodes.map(async (node) => {
    try { await node.api.post('/rest/system/shutdown') } catch { /* May already be stopped. */ }
  }))
})

it('persists client configuration, scans real files and synchronizes two isolated engines through the application service layer', async () => {
  const a = await startNode('a')
  const b = await startNode('b')
  await connectService(a.api.connection)
  const aId = getData().id
  const bId = (await b.api.get<{ myID: string }>('/rest/system/status')).myID
  expect(aId).not.toBe(bId)
  expect(getData().folders).toHaveLength(0)
  expect(getData().devices).toHaveLength(0)

  expect(await saveServiceSettings({ ...getData().settings, deviceName: '验收实例 A' }, 'general')).toBe(true)
  expect(getData().name).toBe('验收实例 A')
  expect(await saveServiceSettings({ ...getData().settings, limitDown: 1024 }, 'conn')).toBe(true)
  expect(getData().limitDown).toBe(1024)
  expect(await saveServiceSettings({ ...getData().settings, autoUpgrade: 'off' }, 'advanced')).toBe(true)
  expect(getData().settings.autoUpgrade).toBe('off')
  expect(getData().settings.urAccepted).toBeLessThanOrEqual(0)
  expect(getData().urVersionMax).toBeGreaterThan(0)

  expect(await saveDevice({ compression: 'never', addresses: ['dynamic'], connections: 2 }, [], {}, false, true)).toBe(true)
  expect(getData().deviceDefaults?.compression).toBe('never')
  expect(await saveFolder({ versioning: { type: 'none' }, watch: false, minDiskFree: { value: 0, unit: '%' } }, {}, '*.bak', false, true)).toBe(true)
  expect(getData().folderDefaults?.watch).toBe(false)
  expect(getData().folderDefaults?.ignoreLines).toBe('*.bak')

  const wrong = new SyncthingApi({ ...a.api.connection, apiKey: 'wrong-key' })
  await expect(wrong.get('/rest/system/status')).rejects.toMatchObject({ status: 403 })
  expect(await saveDevice({ id: bId, name: 'Acceptance peer', addresses: [`tcp://127.0.0.1:${b.port}`], compression: 'metadata' }, [], {}, false, false)).toBe(true)
  await b.api.post('/rest/config/devices', { deviceID: aId, name: 'Acceptance source', addresses: [`tcp://127.0.0.1:${a.port}`] })

  const aFiles = join(a.dir, 'files')
  const bFiles = join(b.dir, 'files')
  await mkdir(join(aFiles, '.stfolder'), { recursive: true })
  await mkdir(join(bFiles, '.stfolder'), { recursive: true })
  const content = 'Actual Syncthing acceptance data\n'
  await writeFile(join(aFiles, 'acceptance.txt'), content)
  expect(await saveFolder({ id: 'acceptance-folder', label: '验收同步', path: aFiles, type: 'sendreceive',
    devices: [aId, bId], versioning: { type: 'none' }, watch: true, rescanInterval: 3600,
    minDiskFree: { value: 0, unit: '%' }, order: 'random' }, {}, '*.tmp', false, false)).toBe(true)
  await b.api.post('/rest/config/folders', { id: 'acceptance-folder', label: '验收接收', path: bFiles, type: 'sendreceive', devices: [{ deviceID: aId }, { deviceID: bId }], minDiskFree: { value: 0, unit: '%' } })
  expect(await scanFolders('acceptance-folder')).toBe(true)
  await until(async () => await readFile(join(bFiles, 'acceptance.txt'), 'utf8') === content, 45000)
  await refreshService()
  expect(getData().folders[0].local.files).toBe(1)
  expect(getData().folders[0].state).toBe('synced')
  expect(getData().devices[0].state.startsWith('connected')).toBe(true)

  const synced = getData().folders[0]
  expect(await saveFolder({ ...synced, group: '验收组', rescanInterval: 120 }, synced.encryptionPasswords || {}, '*.tmp', true, false)).toBe(true)
  expect(getData().folders[0]).toMatchObject({ group: '验收组', rescanInterval: 120, path: aFiles, devices: expect.arrayContaining([aId, bId]) })
  const peer = getData().devices[0]
  expect(await saveDevice({ ...peer, group: '验收设备组', connections: peer.configuredConnections }, ['acceptance-folder'], {}, true, false)).toBe(true)
  expect(getData().devices[0]).toMatchObject({ group: '验收设备组', folders: ['acceptance-folder'] })

  expect(await setFolderPaused('acceptance-folder', true)).toBe(true)
  expect(getData().folders[0].paused).toBe(true)
  expect(await setFolderPaused('acceptance-folder', false)).toBe(true)
  expect(await setDevicePaused(true, bId)).toBe(true)
  expect(getData().devices[0].paused).toBe(true)
  expect(await setDevicePaused(false, bId)).toBe(true)

  // Reconnect with a new client: authoritative configuration was saved by Syncthing.
  await connectService(a.api.connection)
  expect(getData().folders[0].label).toBe('验收同步')
  expect(getData().name).toBe('验收实例 A')
  expect(getData().limitDown).toBe(1024)
  expect((await a.api.get<{ ignore: string[] }>('/rest/db/ignores' + folderQuery('acceptance-folder'))).ignore).toEqual(['*.tmp'])
  expect(await setFolderPaused('missing-folder', true)).toBe(false)
  expect(getData().folders[0].paused).toBe(false)

  await controlService(b, 'gui', false)
  await until(async () => { try { await b.api.get('/rest/system/ping'); return false } catch { return true } })
  await writeFile(join(aFiles, 'web-disabled.txt'), 'Synchronization while Web management is stopped\n')
  expect(await scanFolders('acceptance-folder')).toBe(true)
  await until(async () => await readFile(join(bFiles, 'web-disabled.txt'), 'utf8') === 'Synchronization while Web management is stopped\n')
  await controlService(b, 'gui', true)
  await until(async () => !!(await b.api.get<{ myID: string }>('/rest/system/status')).myID)
  await controlService(b, 'sync', false)
  await until(async () => {
    const state = await b.api.get<{ connections: Record<string, { connected: boolean }> }>('/rest/system/connections')
    return !state.connections[aId]?.connected
  })
  expect((await b.api.get<{ myID: string }>('/rest/system/status')).myID).toBe(bId)
  await writeFile(join(aFiles, 'sync-resumed.txt'), 'Synchronization after independent restart\n')
  expect(await scanFolders('acceptance-folder')).toBe(true)
  await expect(readFile(join(bFiles, 'sync-resumed.txt'))).rejects.toMatchObject({ code: 'ENOENT' })
  await controlService(b, 'sync', true)
  await until(async () => await readFile(join(bFiles, 'sync-resumed.txt'), 'utf8') === 'Synchronization after independent restart\n')

  await a.api.post('/rest/system/shutdown')
  await until(async () => { try { await a.api.get('/rest/system/ping'); return false } catch { return true } })
  await refreshService()
  expect(useService.getState().status).toBe('offline')
  expect(getData().folders[0].label).toBe('验收同步')
  // The GUI stops before the database lock is released; await the process, not just the port.
  await until(async () => a.process.exitCode !== null, 30000)
  const restarted = spawn(binary, ['serve', '--home=' + a.dir, '--no-browser', '--no-upgrade', '--no-restart'], { windowsHide: true, stdio: 'ignore' })
  a.process = restarted
  await until(async () => { await refreshService(); return useService.getState().status === 'connected' })
  expect(getData().folders[0].label).toBe('验收同步')
  expect(await removeEntity('folders', 'acceptance-folder')).toBe(true)
  expect(getData().folders).toHaveLength(0)
  expect(await readFile(join(aFiles, 'acceptance.txt'), 'utf8')).toBe(content)
  expect(await removeEntity('devices', bId)).toBe(true)
  expect(getData().devices).toHaveLength(0)
})
