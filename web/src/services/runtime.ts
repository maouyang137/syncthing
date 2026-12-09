import { create } from 'zustand'
import { emptySystem } from '@/data/empty'
import { isLive, useAppStore } from '@/store/app'
import { toast } from '@/store/ui'
import type { Device, Folder, Settings } from '@/lib/types'
import { ApiError, folderQuery, SyncthingApi } from './api'
import { forgetConnection, loadConnection, saveConnection, type Connection } from './connection'
import { readSnapshot, type ApiConfig, type Snapshot } from './model'

interface ServiceState {
  ready: boolean
  status: 'disconnected' | 'connecting' | 'connected' | 'offline' | 'shutdown'
  error: string
  busy: boolean
  lastSuccess: string
}

export const useService = create<ServiceState>(() => ({ ready: false, status: 'disconnected', error: '', busy: false, lastSuccess: '' }))
let api: SyncthingApi | null = null
let snapshot: Snapshot | undefined
let session = 0
let refreshPromise: Promise<void> | null = null
let bootPromise: Promise<void> | null = null

const errorText = (error: unknown) => error instanceof Error ? error.message : '操作失败，请重试'
export const serviceUrl = () => api?.connection.url || ''

export async function connectService(connection: Connection, remember: boolean, persist = true): Promise<void> {
  const token = ++session
  api = null
  snapshot = undefined
  useService.setState({ status: 'connecting', error: '' })
  try {
    const candidate = new SyncthingApi(connection)
    const next = await readSnapshot(candidate)
    if (token !== session) return
    if (persist) await saveConnection(candidate.connection, remember)
    if (token !== session) return
    api = candidate
    snapshot = next
    useAppStore.setState({ mode: 'live', loggedIn: true, loading: null, data: next.data })
    useService.setState({ status: 'connected', error: '', busy: false, lastSuccess: new Date().toISOString() })
  } catch (error) {
    if (token === session) useService.setState({ status: 'disconnected', error: errorText(error) })
    throw error
  }
}

export function initializeService(): Promise<void> {
  if (!isLive()) return Promise.resolve()
  if (bootPromise) return bootPromise
  bootPromise = (async () => {
    let saved: Connection | null = null
    try {
      saved = await loadConnection()
      if (saved) await connectService(saved, true, false)
    } catch (error) {
      useService.setState({ error: errorText(error) })
      if (saved) {
        api = new SyncthingApi(saved)
        useService.setState({ status: 'offline' })
      }
    } finally { useService.setState({ ready: true }) }
  })()
  return bootPromise
}

export async function disconnectService(): Promise<void> {
  await forgetConnection()
  session++
  api = null
  snapshot = undefined
  useService.setState({ status: 'disconnected', error: '', busy: false, lastSuccess: '' })
  useAppStore.setState({ loggedIn: false, data: emptySystem() })
}

export async function refreshService(force = false): Promise<void> {
  if (!api || !isLive() || (!force && useService.getState().status === 'shutdown')) return
  if (useService.getState().busy && !force) return
  if (refreshPromise) return refreshPromise
  const current = api
  const token = session
  const task = (async () => {
    try {
      const next = await readSnapshot(current, snapshot)
      if (token !== session) return
      snapshot = next
      // 主题属于客户端偏好；忽略模式在编辑时按需加载，不随状态轮询清空。
      const old = useAppStore.getState().data
      next.data.settings.theme = old.settings.theme
      for (const f of next.data.folders) f.ignoreLines = old.folders.find((x) => x.id === f.id)?.ignoreLines ?? ''
      useAppStore.setState({ loggedIn: true, data: next.data })
      useService.setState({ status: 'connected', error: '', lastSuccess: new Date().toISOString() })
    } catch (error) {
      if (token !== session) return
      useService.setState({ status: 'offline', error: errorText(error) })
    }
  })()
  refreshPromise = task
  try { await task } finally { if (refreshPromise === task) refreshPromise = null }
}

/** 仅服务确认接受后报告成功；失败时不修改领域数据。 */
export async function runServiceAction(label: string, action: (client: SyncthingApi) => Promise<unknown>, refresh = true): Promise<boolean> {
  const current = api
  if (!current || useService.getState().status !== 'connected') {
    toast('当前未连接，连接恢复后再试')
    return false
  }
  if (useService.getState().busy) { toast('正在提交上一项操作，请稍候'); return false }
  const token = session
  useService.setState({ busy: true })
  try {
    await refreshPromise
    if (token !== session) return false
    await action(current)
    if (token !== session) return false
    if (refresh) await refreshService(true)
    toast(label + (useService.getState().status === 'offline' ? '；状态刷新失败，正在重试' : ''))
    return true
  } catch (error) {
    if (token !== session) return false
    toast(errorText(error))
    if (error instanceof ApiError && (!error.status || error.status === 401 || error.status === 403)) {
      useService.setState({ status: 'offline', error: errorText(error) })
    }
    return false
  } finally { if (token === session) useService.setState({ busy: false }) }
}

export function updateConfig(client: SyncthingApi, recipe: (config: ApiConfig) => void): Promise<void> {
  return client.get<ApiConfig>('/rest/config').then(async (config) => {
    recipe(config)
    await client.request('/rest/config', 'PUT', config)
  })
}

export function setFolderPaused(id: string, paused: boolean) {
  return runServiceAction(paused ? '已暂停文件夹' : '已恢复文件夹', (client) => client.patch('/rest/config/folders/' + encodeURIComponent(id), { paused }))
}

export function setAllFoldersPaused(paused: boolean) {
  return runServiceAction(paused ? '已暂停全部文件夹' : '已恢复全部文件夹', (client) => updateConfig(client, (config) => {
    config.folders.forEach((f) => { f.paused = paused })
  }))
}

export function scanFolders(id?: string) {
  return runServiceAction('Syncthing 已接受扫描请求', (client) => client.post('/rest/db/scan' + (id ? folderQuery(id) : '')))
}

export function setDevicePaused(paused: boolean, id?: string) {
  return runServiceAction(paused ? '已暂停设备连接' : '已恢复设备连接', (client) => client.post('/rest/system/' + (paused ? 'pause' : 'resume') + (id ? '?device=' + encodeURIComponent(id) : '')))
}

function folderPatch(folder: Partial<Folder>, passwords: Record<string, string>) {
  const v = folder.versioning!
  const age = /^(\d+(?:\.\d+)?)([dhms]?)$/.exec(v.maxAge || '30d')
  if (v.type === 'staggered' && !age) throw new Error('版本保留时间格式无效，例如 30d')
  const seconds = age ? Number(age[1]) * ({ d: 86400, h: 3600, m: 60, s: 1, '': 1 }[age[2]] ?? 1) : 0
  const size = (v.maxSize ?? 0) * (1e3 ** ({ kB: 1, MB: 2, GB: 3, TB: 4 }[v.maxSizeUnit || 'GB']))
  return {
    id: folder.id, label: folder.label, path: folder.path, type: folder.type, group: folder.group,
    order: folder.order, fsWatcherEnabled: folder.watch === true, rescanIntervalS: folder.rescanInterval,
    ignorePerms: folder.ignorePerms, minDiskFree: folder.minDiskFree,
    syncOwnership: folder.owner === 'sync', sendOwnership: folder.owner === 'send',
    syncXattrs: folder.xattr === 'sync', sendXattrs: folder.xattr === 'send',
    xattrFilter: { entries: folder.xattrFilters?.map((e) => ({ permit: e.allow, match: e.expr })), maxSingleEntrySize: folder.xattrMaxSingle, maxTotalSize: folder.xattrMaxTotal },
    versioning: { type: v.type === 'none' ? '' : v.type, fsPath: v.path || '', cleanupIntervalS: v.interval ?? 3600,
      params: { cleanoutDays: String(v.cleanoutDays ?? 0), keep: String(v.keep ?? 5), maxAge: String(seconds), maxSize: String(size), command: v.cmd || '' } },
    devices: folder.devices?.map((deviceID) => ({ deviceID, encryptionPassword: passwords[deviceID] || '' })),
  }
}

export async function loadFolderIgnores(id: string): Promise<string> {
  if (!api) throw new Error('尚未连接')
  const result = await api.get<{ ignore: string[] | null }>('/rest/db/ignores' + folderQuery(id))
  return (result.ignore ?? []).join('\n')
}

export function saveFolder(folder: Partial<Folder>, passwords: Record<string, string>, ignores: string, editing: boolean, defaults: boolean) {
  return runServiceAction('文件夹配置已保存', async (client) => {
    const patch = folderPatch(folder, passwords)
    if (defaults) {
      const { id: _id, path: _path, devices: _devices, label: _label, ...defaultsPatch } = patch
      await client.patch('/rest/config/defaults/folder', defaultsPatch)
      await client.request('/rest/config/defaults/ignores', 'PUT', { lines: ignores.split('\n') })
      return
    }
    const id = folder.id!
    const path = '/rest/config/folders/' + encodeURIComponent(id)
    if (editing) await client.patch(path, patch)
    else await client.post('/rest/config/folders', patch)
    try { await client.post('/rest/db/ignores' + folderQuery(id), { ignore: ignores.split('\n') }) }
    catch (error) {
      await refreshService(true)
      throw new Error('文件夹配置已保存，但忽略模式保存失败：' + errorText(error))
    }
  })
}

export function saveDevice(device: Partial<Device>, folders: string[], passwords: Record<string, string>, editing: boolean, defaults: boolean) {
  return runServiceAction('设备配置已保存', async (client) => {
    const patch = { deviceID: device.id, name: device.name, group: device.group, addresses: device.addresses,
      compression: device.compression, numConnections: device.connections, maxRecvKbps: device.limitDown,
      maxSendKbps: device.limitUp, untrusted: device.untrusted, introducer: device.introducer, autoAcceptFolders: device.autoAccept }
    if (defaults) { await client.patch('/rest/config/defaults/device', patch); return }
    await updateConfig(client, (config) => {
      const existing = config.devices.find((d) => d.deviceID === device.id)
      if (editing && !existing) throw new Error('设备已被移除，请刷新后重试')
      if (existing) Object.assign(existing, patch)
      else config.devices.push({ ...config.defaults?.device, ...patch } as ApiConfig['devices'][number])
      for (const folder of config.folders) {
        const member = folder.devices.find((d) => d.deviceID === device.id)
        folder.devices = folder.devices.filter((d) => d.deviceID !== device.id)
        if (folders.includes(folder.id)) folder.devices.push({ ...member, deviceID: device.id!, encryptionPassword: passwords[folder.id] || '' })
      }
    })
  })
}

export function removeEntity(kind: 'folders' | 'devices', id: string) {
  return runServiceAction(kind === 'folders' ? '已移除文件夹，文件未受影响' : '已移除设备', (client) => client.delete('/rest/config/' + kind + '/' + encodeURIComponent(id)))
}

export function saveServiceSettings(draft: Settings, category: string) {
  return runServiceAction('设置已保存到 Syncthing', async (client) => {
    if (category === 'general') {
      await updateConfig(client, (config) => {
        Object.assign(config.options, { minHomeDiskFree: draft.minHomeDiskFree, urAccepted: draft.urAccepted })
        const self = config.devices.find((d) => d.deviceID === useAppStore.getState().data.id)
        if (self) self.name = draft.deviceName
      })
    } else if (category === 'advanced') {
      await updateConfig(client, (config) => {
        config.options.autoUpgradeIntervalH = draft.autoUpgrade === 'off' ? 0 : config.options.autoUpgradeIntervalH || 12
        config.options.upgradeToPreReleases = draft.autoUpgrade === 'candidate'
      })
    } else if (category === 'conn') {
      await client.patch('/rest/config/options', {
        listenAddresses: draft.syncListen, maxRecvKbps: draft.limitDown, maxSendKbps: draft.limitUp,
        limitBandwidthInLan: draft.limitLan, natEnabled: draft.natEnabled, localAnnounceEnabled: draft.localAnnounceEnabled,
        globalAnnounceEnabled: draft.globalAnnounceEnabled, globalAnnounceServers: draft.globalAnnounceServers, relaysEnabled: draft.relaysEnabled,
      })
    }
  })
}

export function systemAction(kind: 'restarting' | 'upgrading' | 'shutdown') {
  const endpoint = { restarting: 'restart', upgrading: 'upgrade', shutdown: 'shutdown' }[kind]
  return runServiceAction('Syncthing 已接受' + { restarting: '重启', upgrading: '升级', shutdown: '关闭' }[kind] + '请求', async (client) => {
    await client.post('/rest/system/' + endpoint)
    if (kind === 'shutdown') useService.setState({ status: 'shutdown' })
    else useService.setState({ status: 'offline', error: '服务正在重启，正在等待重新连接' })
  }, false)
}

export function nativeGuiUrl(path = '') { return serviceUrl() + path }

/** 尚未接入的旧原型入口统一给出明确反馈，不能落入模拟成功分支。 */
export function unavailable(feature: string) { toast(`${feature}尚未接入，请在 Syncthing 原生管理界面操作`) }

// 服务客户端是单例；开发热更新时必须重新初始化连接及轮询。
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

