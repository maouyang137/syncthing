import { emptySystem } from '@/data/empty'
import { folderBase, deviceBase } from '@/data/demo'
import type { Device, Folder, FolderState, LogEntry, Settings, SystemInfo, Versioning } from '@/lib/types'
import { folderQuery, SyncthingApi } from './api'

export interface FolderConfig {
  [key: string]: unknown
  id: string
  label: string
  path: string
  type: Folder['type']
  group?: string
  devices: { deviceID: string; encryptionPassword?: string; introducedBy?: string }[]
  paused?: boolean
  rescanIntervalS?: number
  fsWatcherEnabled?: boolean
  ignorePerms?: boolean
  minDiskFree?: Folder['minDiskFree']
  order?: Folder['order']
  syncOwnership?: boolean
  sendOwnership?: boolean
  syncXattrs?: boolean
  sendXattrs?: boolean
  xattrFilter?: { entries: { permit: boolean; match: string }[]; maxSingleEntrySize: number; maxTotalSize: number }
  versioning?: { type: string; params: Record<string, string>; fsPath: string; cleanupIntervalS: number }
  ignoreDelete?: boolean
}

export interface DeviceConfig {
  [key: string]: unknown
  deviceID: string
  name: string
  group?: string
  paused?: boolean
  addresses?: string[]
  compression?: Device['compression']
  numConnections?: number
  allowedNetworks?: string[]
  introducer?: boolean
  introducedBy?: string
  autoAcceptFolders?: boolean
  untrusted?: boolean
  maxRecvKbps?: number
  maxSendKbps?: number
}

export interface ApiConfig {
  [key: string]: unknown
  folders: FolderConfig[]
  devices: DeviceConfig[]
  gui: { [key: string]: unknown; address: string; user: string; password: string; apiKey: string; useTLS: boolean; unixSocketPermissions: string }
  options: {
    [key: string]: unknown
    minHomeDiskFree: Settings['minHomeDiskFree']; urAccepted: Settings['urAccepted']; autoUpgradeIntervalH: number
    upgradeToPreReleases: boolean; startBrowser: boolean; listenAddresses: string[]
    maxRecvKbps: number; maxSendKbps: number; limitBandwidthInLan: boolean; natEnabled: boolean
    localAnnounceEnabled: boolean; globalAnnounceEnabled: boolean; globalAnnounceServers: string[]; relaysEnabled: boolean
  }
  defaults?: { folder: FolderConfig; device: DeviceConfig; ignores?: { lines: string[] } }
}

export interface FolderStatus {
  state?: string; error?: string; watchError?: string; errors?: number; pullErrors?: number
  globalFiles?: number; globalDirectories?: number; globalBytes?: number
  localFiles?: number; localDirectories?: number; localBytes?: number
  needTotalItems?: number; needBytes?: number; receiveOnlyTotalItems?: number; receiveOnlyChangedBytes?: number
}

interface Status {
  myID: string; uptime: number; guiAddressOverridden?: boolean; urVersionMax?: number
  connectionServiceStatus?: Record<string, { error?: string; wanAddresses?: string[] }>
  discoveryStatus?: Record<string, { error?: string }>
}

interface ConnectionStats {
  inBytesTotal: number; outBytesTotal: number; connected?: boolean; type?: string
  isLocal?: boolean; address?: string; clientVersion?: string
  secondary?: unknown[]
}
interface Connections { total: ConnectionStats; connections: Record<string, ConnectionStats> }
interface ApiLine { when: string; level?: string | number; message: string }

export interface Snapshot {
  config: ApiConfig
  data: SystemInfo
  counters: { at: number; connections: Connections }
}

const states: Record<string, FolderState> = {
  idle: 'synced', scanning: 'scanning', 'scan-waiting': 'scanqueued', 'sync-waiting': 'syncqueued',
  syncing: 'syncing', 'sync-preparing': 'preparing', 'error': 'error',
  'clean-waiting': 'cleanqueued', cleaning: 'cleaning',
}

export function mapFolder(config: FolderConfig, status: FolderStatus = {}, lastScan = ''): Folder {
  const localChanged = { items: status.receiveOnlyTotalItems ?? 0, bytes: status.receiveOnlyChangedBytes ?? 0 }
  const need = { items: status.needTotalItems ?? 0, bytes: status.needBytes ?? 0 }
  const failed = status.errors ?? status.pullErrors ?? 0
  const ver = config.versioning
  const params = ver?.params ?? {}
  const state = config.paused ? 'paused' : status.error ? 'error'
    : status.state === 'idle' ? failed ? 'faileditems' : need.items ? 'outofsync'
      : localChanged.items ? config.type === 'receiveencrypted' ? 'unexpecteditems' : 'localadditions' : 'synced'
      : states[status.state ?? ''] ?? 'unknown'
  const versioning: Versioning = {
    type: (ver?.type || 'none') as Versioning['type'], cleanoutDays: Number(params.cleanoutDays || 0),
    keep: Number(params.keep || 5), maxAge: params.maxAge ? `${Number(params.maxAge) / 86400}d` : '30d',
    maxSize: Number(params.maxSize || 0) / 1e9, maxSizeUnit: 'GB', path: ver?.fsPath ?? '',
    interval: ver?.cleanupIntervalS ?? 3600, cmd: params.command ?? '',
  }
  return folderBase({
    id: config.id, label: config.label || '', path: config.path, type: config.type,
    group: config.group ?? '', devices: (config.devices ?? []).map((d) => d.deviceID),
    encryptedFor: (config.devices ?? []).filter((d) => d.encryptionPassword).map((d) => d.deviceID),
    encryptionPasswords: Object.fromEntries((config.devices ?? []).map((d) => [d.deviceID, d.encryptionPassword || ''])),
    paused: !!config.paused, state, order: config.order ?? 'random',
    watch: status.watchError ? 'retry' : !!config.fsWatcherEnabled, rescanInterval: config.rescanIntervalS ?? 3600,
    ignorePerms: !!config.ignorePerms, minDiskFree: config.minDiskFree ?? { value: 1, unit: '%' },
    owner: config.syncOwnership ? 'sync' : config.sendOwnership ? 'send' : 'none',
    xattr: config.syncXattrs ? 'sync' : config.sendXattrs ? 'send' : 'none',
    xattrFilters: config.xattrFilter?.entries.map((e) => ({ allow: e.permit, expr: e.match })) ?? [],
    xattrMaxSingle: config.xattrFilter?.maxSingleEntrySize ?? 1024, xattrMaxTotal: config.xattrFilter?.maxTotalSize ?? 4096,
    blockPull: 0, blockIndex: false, versioning, ignoreDelete: !!config.ignoreDelete,
    global: { files: status.globalFiles ?? 0, dirs: status.globalDirectories ?? 0, bytes: status.globalBytes ?? 0 },
    local: { files: status.localFiles ?? 0, dirs: status.localDirectories ?? 0, bytes: status.localBytes ?? 0 },
    need, failed, localChanged: config.type === 'receiveencrypted' ? { items: 0, bytes: 0 } : localChanged,
    unexpected: config.type === 'receiveencrypted' ? localChanged : { items: 0, bytes: 0 },
    progress: config.paused || state === 'unknown' || state === 'error' ? 0 : need.bytes
      ? Math.max(0, Math.min(100, (1 - need.bytes / Math.max(1, status.globalBytes ?? 0)) * 100))
      : need.items ? 0 : 100,
    progressKnown: state !== 'scanning' && state !== 'preparing',
    lastScan, error: status.error ?? '', files: undefined,
  })
}

export function mapDevice(config: DeviceConfig, folders: Folder[], connection?: ConnectionStats, seen = '', completion = 0, needsItems = 0): Device {
  const connected = !!connection?.connected
  const protocol = connection?.type?.toLowerCase() ?? ''
  const connType = connected ? `${protocol.includes('relay') ? 'relay' : protocol.includes('quic') ? 'quic' : 'tcp'}-${connection?.isLocal ? 'lan' : 'wan'}` as Device['connType'] : null
  return deviceBase({
    id: config.deviceID, name: config.name || '', group: config.group ?? '', paused: !!config.paused,
    state: config.paused ? 'paused' : connected ? completion >= 100 ? 'connectedSynced' : 'connectedSyncing' : 'disconnected',
    connType, address: connection?.address ?? '', addresses: config.addresses ?? ['dynamic'], discovered: [], dialError: '',
    seen, compression: config.compression ?? 'metadata', connections: connected ? 1 + (connection?.secondary?.length ?? 0) : 0,
    configuredConnections: config.numConnections ?? 0,
    allowedNetworks: config.allowedNetworks?.join(', ') || '全部', introducer: !!config.introducer,
    introducedBy: config.introducedBy ?? '', autoAccept: !!config.autoAcceptFolders, untrusted: !!config.untrusted,
    version: connection?.clientVersion ?? '', folders: folders.filter((f) => f.devices.includes(config.deviceID)).map((f) => f.id),
    pausedShared: [], rateDown: 0, rateUp: 0, limitDown: config.maxRecvKbps ?? 0, limitUp: config.maxSendKbps ?? 0,
    remoteGui: '', completion, progress: completion, needsItems, pending: false,
  })
}

const line = (entry: ApiLine): LogEntry => ({
  at: entry.when, m: entry.message,
  lv: String(entry.level).includes('ERROR') || (typeof entry.level === 'number' && entry.level >= 8) ? '错误'
    : String(entry.level).includes('WARN') || (typeof entry.level === 'number' && entry.level >= 4) ? '警告'
      : String(entry.level).includes('DEBUG') || (typeof entry.level === 'number' && entry.level < 0) ? '调试' : '信息',
})

export async function readSnapshot(api: SyncthingApi, previous?: Snapshot): Promise<Snapshot> {
  const [config, status, version, connections, folderStats, deviceStats, restart, logs, errors] = await Promise.all([
    api.get<ApiConfig>('/rest/config'), api.get<Status>('/rest/system/status'),
    api.get<{ version: string; codename?: string; date?: string }>('/rest/system/version'),
    api.get<Connections>('/rest/system/connections'), api.get<Record<string, { lastScan: string }>>('/rest/stats/folder'),
    api.get<Record<string, { lastSeen: string }>>('/rest/stats/device'),
    api.get<{ requiresRestart: boolean }>('/rest/config/restart-required'),
    api.get<{ messages: ApiLine[] | null }>('/rest/system/log'), api.get<{ errors: ApiLine[] | null }>('/rest/system/error'),
  ])
  if (!status.myID || !Array.isArray(config.folders) || !Array.isArray(config.devices)) throw new Error('服务返回的数据不符合 Syncthing API 格式')
  const folders = await Promise.all(config.folders.map(async (f) => {
    let summary: FolderStatus
    try { summary = await api.get<FolderStatus>('/rest/db/status' + folderQuery(f.id)) }
    catch (error) { summary = { error: error instanceof Error ? error.message : '无法读取文件夹状态' } }
    return mapFolder(f, summary, folderStats[f.id]?.lastScan)
  }))
  const devices = await Promise.all(config.devices.filter((d) => d.deviceID !== status.myID).map(async (d) => {
    const shared = folders.some((f) => f.devices.includes(d.deviceID))
    let completion = { completion: shared ? 0 : 100, needItems: 0 }
    if (shared) {
      try { completion = await api.get<typeof completion>('/rest/db/completion?device=' + encodeURIComponent(d.deviceID)) }
      catch { /* 无可用索引时不能把未知完成率显示成已同步。 */ }
    }
    return mapDevice(d, folders, connections.connections[d.deviceID], deviceStats[d.deviceID]?.lastSeen, completion.completion, completion.needItems)
  }))
  const data = emptySystem()
  data.source = 'syncthing-rest'
  const opts = config.options
  data.id = status.myID
  data.name = config.devices.find((d) => d.deviceID === status.myID)?.name || status.myID.slice(0, 7)
  data.version = version.version
  data.urVersionMax = status.urVersionMax
  data.codename = version.codename ?? ''
  data.buildDate = version.date ?? ''
  data.uptime = status.uptime
  data.devices = devices
  data.folders = folders
  data.needsRestart = restart.requiresRestart
  data.restartNeededFor = restart.requiresRestart ? ['Syncthing 报告有配置需要重启生效'] : []
  data.guiPasswordSet = !!config.gui.password
  data.guiOverridden = !!status.guiAddressOverridden
  data.remoteAccessNoPassword = !config.gui.password && !/^(127\.|localhost:|\[::1\]:|unix:)/.test(config.gui.address)
  data.logs = (logs.messages ?? []).map(line)
  data.errors = (errors.errors ?? []).map((e) => ({ at: e.when, msg: e.message }))
  data.settings = {
    ...data.settings, deviceName: config.devices.find((d) => d.deviceID === status.myID)?.name || '', apiKey: api.connection.apiKey,
    minHomeDiskFree: opts.minHomeDiskFree, urAccepted: opts.urAccepted,
    autoUpgrade: !opts.autoUpgradeIntervalH ? 'off' : opts.upgradeToPreReleases ? 'candidate' : 'stable',
    guiAddress: config.gui.address, guiUser: config.gui.user, guiPassword: '', useTls: config.gui.useTLS,
    openBrowser: opts.startBrowser, unixSocketPermissions: config.gui.unixSocketPermissions,
    syncListen: opts.listenAddresses, limitDown: opts.maxRecvKbps, limitUp: opts.maxSendKbps,
    limitLan: opts.limitBandwidthInLan, natEnabled: opts.natEnabled, localAnnounceEnabled: opts.localAnnounceEnabled,
    globalAnnounceEnabled: opts.globalAnnounceEnabled, globalAnnounceServers: opts.globalAnnounceServers, relaysEnabled: opts.relaysEnabled,
  }
  data.limitDown = opts.maxRecvKbps
  data.limitUp = opts.maxSendKbps
  data.localFiles = folders.reduce((n, f) => n + f.local.files, 0)
  data.localDirs = folders.reduce((n, f) => n + f.local.dirs, 0)
  data.localBytes = folders.reduce((n, f) => n + f.local.bytes, 0)
  data.downTotal = connections.total?.inBytesTotal ?? 0
  data.upTotal = connections.total?.outBytesTotal ?? 0
  const now = Date.now()
  if (previous && now > previous.counters.at) {
    const seconds = (now - previous.counters.at) / 1000
    data.downRate = Math.max(0, data.downTotal - previous.data.downTotal) / seconds / 1024
    data.upRate = Math.max(0, data.upTotal - previous.data.upTotal) / seconds / 1024
    for (const device of devices) {
      const last = previous.counters.connections.connections[device.id]
      const current = connections.connections[device.id]
      if (!last || !current) continue
      device.rateDown = Math.max(0, current.inBytesTotal - last.inBytesTotal) / seconds / 1024
      device.rateUp = Math.max(0, current.outBytesTotal - last.outBytesTotal) / seconds / 1024
    }
  }
  for (const [address, entry] of Object.entries(status.connectionServiceStatus ?? {})) {
    if (entry.error) data.listeners.failed.push(address + '：' + entry.error)
    else data.listeners.ok.push(address)
  }
  const discoveries = Object.values(status.discoveryStatus ?? {})
  data.discovery = {
    local: { ok: opts.localAnnounceEnabled, msg: opts.localAnnounceEnabled ? '' : '已禁用' },
    global: { ok: opts.globalAnnounceEnabled && discoveries.every((e) => !e.error), msg: discoveries.map((e) => e.error).filter(Boolean).join('；') },
    count: discoveries.filter((e) => !e.error).length, total: discoveries.length,
  }
  if (config.defaults?.folder) data.folderDefaults = { ...mapFolder(config.defaults.folder), ignoreLines: (config.defaults.ignores?.lines ?? []).join('\n') }
  if (config.defaults?.device) data.deviceDefaults = mapDevice(config.defaults.device, [])
  return { config, data, counters: { at: now, connections } }
}
