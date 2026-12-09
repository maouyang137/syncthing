/* ---------------------------------------------------------------------------
 * 领域类型：与 Syncthing 的配置 / 状态概念一一对应（文件夹、设备、连接、版本控制…）。
 * 字段命名沿用 Syncthing REST API 的 camelCase，方便之后接入真实后端。
 * -------------------------------------------------------------------------- */

export type FolderType = 'sendreceive' | 'sendonly' | 'receiveonly' | 'receiveencrypted'
export type PullOrder = 'random' | 'alphabetic' | 'smallestFirst' | 'largestFirst' | 'oldestFirst' | 'newestFirst'
export type Ownership = 'none' | 'sync' | 'send'
export type Compression = 'always' | 'metadata' | 'never'
export type ConnType = 'tcp-lan' | 'tcp-wan' | 'quic-lan' | 'quic-wan' | 'relay-lan' | 'relay-wan'
export type DeviceKind = 'desktop' | 'nas' | 'phone' | 'tablet'
export type SizeUnit = 'kB' | 'MB' | 'GB' | 'TB'
export type DiskUnit = '%' | SizeUnit

export type FolderState =
  | 'synced' | 'scanning' | 'scanqueued' | 'syncing' | 'preparing' | 'syncqueued'
  | 'starting' | 'outofsync' | 'faileditems' | 'localadditions' | 'unexpecteditems'
  | 'paused' | 'stopped' | 'unshared' | 'cleaning' | 'cleanqueued' | 'unknown' | 'error'

export type DeviceState =
  | 'connectedSynced' | 'connectedSyncing' | 'disconnected' | 'inactive' | 'paused'

export type Action = 'sync' | 'delete' | 'rmdir' | 'update' | 'modify'
export type ChangeType = 'file' | 'folder' | 'dir'
export type LogLevel = '调试' | '信息' | '警告' | '错误'

export interface FileStats {
  files: number
  dirs: number
  bytes: number
}

export interface NeedSummary {
  items: number
  bytes: number
}

export interface XattrFilter {
  allow: boolean
  expr: string
}

export interface Versioning {
  type: 'none' | 'trashcan' | 'simple' | 'staggered' | 'external'
  cleanoutDays?: number
  keep?: number
  maxAge?: string
  maxSize?: number
  maxSizeUnit?: SizeUnit
  path?: string
  interval?: number
  cmd?: string
}

export interface NeededItem {
  action: Action
  name: string
  size: number
  progress: number
  status: string
  queued?: boolean
}

export interface FailedItem {
  path: string
  error: string
}

export interface LocalItem {
  path: string
  size: number
}

export interface FileVersion {
  at: string
  size: number
  author: string
}

export interface HistoryEntry {
  name: string
  versions: FileVersion[]
}

/** 已同步文件清单里的一行 */
export interface FileEntry {
  path: string
  size: number
  at: string
  dir: boolean
  by: string
  devices: string[]
  missingOn: string[]
}

export interface LastChange {
  action: Action
  name: string
  at: string
}

export interface Folder {
  id: string
  label: string
  group: string
  path: string
  type: FolderType
  paused: boolean
  state: FolderState
  progress: number
  progressKnown?: boolean
  /** 共享给这些设备（含本机 ID） */
  devices: string[]
  /** 对这些设备加密（加密接收 / 加密密码） */
  encryptedFor: string[]
  encryptionPasswords?: Record<string, string>
  order: PullOrder
  /** true 启用；'retry' 监视失败重试中 */
  watch: boolean | 'retry'
  rescanInterval: number
  ignorePerms: boolean
  minDiskFree: { value: number; unit: DiskUnit }
  owner: Ownership
  xattr: Ownership
  xattrFilters: XattrFilter[]
  xattrMaxSingle: number
  xattrMaxTotal: number
  blockPull: number
  versioning: Versioning
  ignoreLines: string
  ignoreDelete: boolean
  global: FileStats
  local: FileStats
  need: NeedSummary
  failed: number
  localChanged: NeedSummary
  unexpected: NeedSummary
  scanRemaining: string
  blockIndex: boolean
  lastScan: string
  lastChange: LastChange | null
  error: string
  needed: NeededItem[]
  failedItems: FailedItem[]
  localAdditions: LocalItem[]
  unexpectedItems: LocalItem[]
  history: HistoryEntry[]
  /** 已同步文件清单（进入文件夹视图时填充） */
  files?: FileEntry[]
}

export interface Device {
  id: string
  kind?: DeviceKind
  name: string
  group: string
  paused: boolean
  state: DeviceState
  connType: ConnType | null
  address: string
  addresses: string[]
  discovered: string[]
  dialError: string
  seen: string
  compression: Compression
  connections: number
  configuredConnections?: number
  allowedNetworks: string
  introducer: boolean
  introducedBy: string
  autoAccept: boolean
  untrusted: boolean
  version: string
  folders: string[]
  pausedShared: string[]
  rateDown: number
  rateUp: number
  limitDown: number
  limitUp: number
  remoteGui: string
  completion: number
  progress: number
  needsItems: number
  pending: boolean
}

export type AnnouncementKind = 'password' | 'upgrade-channel' | 'watch' | 'crash'

export interface Announcement {
  id: string
  kind: AnnouncementKind
  text: string
}

export interface Upgrade {
  version: string
  major: boolean
  notes: string
}

export interface LogEntry {
  at: string
  lv: LogLevel
  m: string
  /** 可选的数值时间戳：日志追加器用 */
  when?: number
}

export type RequestKind = 'device' | 'folder'

export interface PendingRequest {
  id: string
  kind: RequestKind
  deviceId: string
  /** 仅设备请求 */
  name?: string
  address?: string
  /** 仅文件夹请求 */
  deviceName?: string
  folderId?: string
  folderLabel?: string
  at: string
}

export interface RecentChange {
  device: string
  action: Action
  type: ChangeType
  folder: string
  path: string
  at: string
}

export interface IgnoredDevice {
  at: string
  id: string
  name: string
  source: string
}

export interface IgnoredFolder {
  at: string
  id: string
  label?: string
  /** 提出共享的设备 */
  from?: string
  source: string
}

export interface Ignored {
  devices: IgnoredDevice[]
  folders: IgnoredFolder[]
}

export type ThemeMode = 'light' | 'dark'
export type UpgradeChannel = 'off' | 'stable' | 'candidate'
/** 匿名使用报告：0 版本 / -1 未决定 / -2 禁用 */
/** 正数表示接受的报告版本；非正数表示未选择或已拒绝。 */
export type UsageReportChoice = number

export interface Settings {
  deviceName: string
  minHomeDiskFree: { value: number; unit: SizeUnit }
  apiKey: string
  urAccepted: UsageReportChoice
  autoUpgrade: UpgradeChannel
  guiAddress: string
  guiUser: string
  guiPassword: string
  useTls: boolean
  openBrowser: boolean
  theme: ThemeMode
  unixSocketPermissions: string
  syncListen: string[]
  limitDown: number
  limitUp: number
  limitLan: boolean
  natEnabled: boolean
  localAnnounceEnabled: boolean
  globalAnnounceEnabled: boolean
  globalAnnounceServers: string[]
  relaysEnabled: boolean
}

/** 系统状态弹层：同时出现的标志位；reconnecting 为上次成功通信的时间 */
export interface SystemStatusFlags {
  connError?: boolean
  saving?: boolean
  restarting?: boolean
  upgrading?: boolean
  shutdown?: boolean
  reconnecting?: string
}

export interface SystemInfo {
  source?: 'syncthing-rest'
  name: string
  id: string
  version: string
  codename: string
  buildDate: string
  uptime: number
  downRate: number
  upRate: number
  downTotal: number
  upTotal: number
  limitDown: number
  limitUp: number
  localFiles: number
  localDirs: number
  localBytes: number
  listeners: { ok: string[]; failed: string[] }
  discovery: {
    local: { ok: boolean; msg: string }
    global: { ok: boolean; msg: string }
    count: number
    total: number
  }
  needsRestart: boolean
  restartNeededFor: string[]
  guiPasswordSet: boolean
  remoteAccessNoPassword: boolean
  guiOverridden: boolean
  upgrade: Upgrade | null
  announcements: Announcement[]
  errors: { at: string; msg: string }[]
  watcherErrors: { folder: string; msg: string }[]
  /** 系统状态弹层（保存中 / 重启中 / 升级中 / 已关闭 / 连接错误） */
  systemStatus: SystemStatusFlags | null
  /** 高级配置：分组后的键值，首次进入时生成 */
  adv: AdvancedConfig | null
  firstSync?: { dismissed: boolean }
  urAccepted?: UsageReportChoice
  urVersionMax?: number
  settings: Settings
  folderDefaults?: Partial<Folder>
  deviceDefaults?: Partial<Device>
  ignored: Ignored
  requests: PendingRequest[]
  recentChanges: RecentChange[]
  logs: LogEntry[]
  devices: Device[]
  folders: Folder[]
}

export interface AdvancedEntry {
  k: string
  v: string
}

export interface AdvancedGroup {
  id: string
  title: string
  kv: AdvancedEntry[]
}

export interface AdvancedConfig {
  __dirty: boolean
  groups: AdvancedGroup[]
}
