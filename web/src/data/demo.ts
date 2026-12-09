/* ---------------------------------------------------------------------------
 * 演示数据：S0–S9 十个预设场景，逐项取自原型《Syncthing-管理界面原型-v2》。
 * 界面目前运行在这份数据上；数据层按真实 Syncthing 的概念建模，之后可换成 REST API。
 * -------------------------------------------------------------------------- */

import { MY_DEVICE_ID, ago, agoD } from '@/lib/format'
import { hashCode } from '@/lib/hash'
import type { Device, Folder, Settings, SystemInfo } from '@/lib/types'

export type ScenarioKey = 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7' | 'S8' | 'S9'

export const IDS = {
  desktop: 'P56IOI7-MZJNU2Y-IQGDREY-DM2MGTI-MGL3BXN-PQ6W5BM-TBBZ4TJ-XZWICQ2',
  nas: 'E7Q5F3A-KMCPBZM-3J3UPRK-ARWZJ4H-J6LGVVX-RTQDJSO-H3TWY5N-8MFZ2AA',
  phone: 'A3G4B9C-XKQJNU2-YIQGDRE-YDM2MGT-IMGL3BX-NPQ6W5B-MTBBZ4T-JXZWICQ',
  tablet: 'K4T7YUI-QMZJNU2-VIQGDRE-WDM2MGT-UMGL3BX-TPQ6W5B-STBBZ4T-RXZWICQ',
  xiaoli: 'B2D8E1F-LSJNU2Y-ZIQGDRE-XDM2MGT-WMGL3BX-VQ6W5BM-UTBBZ4T-QXZWICQ',
}

export const HOMEPATHS = [
  '~/Syncthing/照片',
  '~/Syncthing/文档',
  '~/Music',
  '~/Downloads',
  '~/Syncthing/团队共享',
  '~/Projects',
  '~/Syncthing/旧资料',
  '~/Videos/家庭视频',
]

export function defaultSettings(): Settings {
  return {
    deviceName: '工作笔记本',
    minHomeDiskFree: { value: 1, unit: 'GB' },
    apiKey: 'kX7qP2wLm9RtZ4vB1nD6fGhJ0aS3cE5u',
    urAccepted: 0,
    autoUpgrade: 'stable',
    guiAddress: '127.0.0.1:8384',
    guiUser: '',
    guiPassword: '',
    useTls: false,
    openBrowser: true,
    theme: 'light',
    unixSocketPermissions: '',
    syncListen: ['tcp://0.0.0.0:22000', 'quic://0.0.0.0:22000'],
    limitDown: 0,
    limitUp: 0,
    limitLan: false,
    natEnabled: true,
    localAnnounceEnabled: true,
    globalAnnounceEnabled: true,
    globalAnnounceServers: ['default'],
    relaysEnabled: true,
  }
}

function baseSystem(): SystemInfo {
  return {
    name: '工作笔记本',
    id: MY_DEVICE_ID,
    version: 'v2.1.0',
    codename: 'Hafnium Hornet',
    buildDate: '2026-11-18 08:32:11 UTC',
    uptime: 3 * 86400 + 4 * 3600 + 12 * 60,
    downRate: 0,
    upRate: 0,
    downTotal: 1.42 * 1024 ** 3,
    upTotal: 3.18 * 1024 ** 3,
    limitDown: 0,
    limitUp: 0,
    localFiles: 48213,
    localDirs: 5312,
    localBytes: 318.6 * 1024 ** 3,
    listeners: { ok: ['tcp://0.0.0.0:22000', 'quic://0.0.0.0:22000'], failed: [] },
    discovery: { local: { ok: true, msg: '' }, global: { ok: true, msg: '' }, count: 3, total: 3 },
    needsRestart: false,
    restartNeededFor: [],
    guiPasswordSet: true,
    remoteAccessNoPassword: false,
    guiOverridden: false,
    upgrade: null,
    announcements: [],
    errors: [],
    watcherErrors: [],
    systemStatus: null,
    adv: null,
    settings: defaultSettings(),
    devices: [],
    folders: [],
    requests: [],
    recentChanges: [],
    ignored: { devices: [], folders: [] },
    logs: [],
  }
}

export function folderBase(o: Partial<Folder>): Folder {
  return {
    id: '',
    label: '',
    group: '',
    path: '',
    type: 'sendreceive',
    paused: false,
    state: 'synced',
    progress: 100,
    devices: [],
    encryptedFor: [],
    order: 'random',
    watch: true,
    rescanInterval: 3600,
    ignorePerms: false,
    minDiskFree: { value: 1, unit: 'GB' },
    owner: 'none',
    xattr: 'none',
    xattrFilters: [{ allow: true, expr: 'user.*' }],
    xattrMaxSingle: 1024,
    xattrMaxTotal: 4096,
    blockPull: 0,
    versioning: { type: 'none' },
    ignoreLines: '',
    ignoreDelete: false,
    global: { files: 0, dirs: 0, bytes: 0 },
    local: { files: 0, dirs: 0, bytes: 0 },
    need: { items: 0, bytes: 0 },
    failed: 0,
    localChanged: { items: 0, bytes: 0 },
    unexpected: { items: 0, bytes: 0 },
    scanRemaining: '',
    blockIndex: false,
    lastScan: ago(0.1),
    lastChange: null,
    error: '',
    needed: [],
    failedItems: [],
    localAdditions: [],
    unexpectedItems: [],
    history: [],
    ...o,
  }
}

export function deviceBase(o: Partial<Device>): Device {
  return {
    id: '',
    name: '',
    group: '',
    paused: false,
    state: 'connectedSynced',
    connType: 'tcp-lan',
    address: '192.168.1.20:22000',
    addresses: ['dynamic'],
    discovered: [],
    dialError: '',
    seen: ago(0),
    compression: 'metadata',
    connections: 2,
    allowedNetworks: '全部',
    introducer: false,
    introducedBy: '',
    autoAccept: false,
    untrusted: false,
    version: 'v2.1.0',
    folders: [],
    pausedShared: [],
    rateDown: 0,
    rateUp: 0,
    limitDown: 0,
    limitUp: 0,
    remoteGui: '',
    completion: 100,
    progress: 100,
    needsItems: 0,
    pending: false,
    ...o,
  }
}

function folderOf(s: SystemInfo, id: string): Folder {
  const f = s.folders.find((x) => x.id === id)
  if (!f) throw new Error(`演示数据缺少文件夹「${id}」`)
  return f
}

function deviceOf(s: SystemInfo, index: number): Device {
  const d = s.devices[index]
  if (!d) throw new Error(`演示数据缺少第 ${index} 台设备`)
  return d
}

/* 已同步文件清单示例：按文件夹类型生成 */
export const FILE_POOLS: Record<string, string[]> = {
  photos: ['2026/12/IMG_4260.jpg', '2026/12/IMG_4261.jpg', '2026/12/IMG_4262.jpg', '2026/12/IMG_4263.jpg', '2026/12/IMG_4264.jpg', '2026/12/IMG_4265.jpg', '2026/12/IMG_4266.jpg', '2026/12/IMG_4267.jpg', '2026/12/IMG_4268.jpg', '2026/12/IMG_4269.jpg', '2026/12/IMG_4270.jpg', '2026/12/DSC_1178.NEF', '2026/12/DSC_1179.NEF', '2026/11/周末爬山/P1050342.jpg', '2026/11/周末爬山/P1050343.jpg', '2026/11/周末爬山/P1050344.jpg', '2026/11/周末爬山/全景.jpg', '2026/11/生日/IMG_4198.jpg', '2026/11/生日/IMG_4199.jpg', '2026/11/生日/IMG_4200.jpg', '2026/10/国庆/西湖-清晨.jpg', '2026/10/国庆/西湖-夜.jpg', '2026/10/国庆/灵隐寺.jpg', '2026/10/国庆/家人合影.jpg'],
  docs: ['工作/2026-Q4-计划.md', '工作/预算.xlsx', '工作/周报/第48周.md', '工作/周报/第49周.md', '工作/周报/第50周.md', '工作/会议纪要/1210-评审.md', '工作/会议纪要/1203-同步.md', '工作/合同/服务协议-2026.pdf', '工作/合同/保密协议.pdf', '家庭/保险单.pdf', '家庭/房贷合同.pdf', '家庭/体检报告-2026.pdf', '家庭/旅行/2026-云南行程.docx', '学习/笔记/TypeScript.md', '学习/笔记/Rust所有权.md', '学习/读书笔记/置身事内.md', '个人/简历.pdf', '个人/证书/PMP.png', '归档/2025-发票汇总.xlsx', '归档/2024-合同扫描/合同-01.pdf'],
  music: ['华语/周杰伦/范特西/01 爱在西元前.flac', '华语/周杰伦/范特西/02 爸我回来了.flac', '华语/周杰伦/叶惠美/03 晴天.flac', '华语/周杰伦/叶惠美/07 以父之名.flac', '华语/陈奕迅/U87/01 夕阳无限好.flac', '华语/陈奕迅/U87/06 葡萄成熟时.flac', '欧美/Coldplay/A Rush of Blood/05 Clocks.flac', '欧美/Coldplay/Parachutes/02 Yellow.flac', '欧美/Adele/21/01 Rolling in the Deep.flac', '欧美/Adele/21/05 Someone Like You.flac', '古典/贝多芬/第九交响曲/第四乐章.flac', '古典/巴赫/Goldberg Variations/Aria.flac', '纯音乐/久石让/Summer.flac', '纯音乐/坂本龙一/Merry Christmas Mr. Lawrence.flac', '播客/科技乱炖/ep128.m4a', '播客/声动早咖啡/2026-12-05.m4a', '有声书/三体/第01章.m4b', '有声书/三体/第02章.m4b'],
  team: ['规范/前端代码规范.md', '规范/设计系统-颜色.md', '规范/Git 工作流.md', '设计/首页-v3.fig', '设计/组件库-v2.fig', '设计/图标导出.zip', '文档/架构决策/ADR-001.md', '文档/架构决策/ADR-002.md', '文档/架构决策/ADR-003.md', '文档/上线清单.md', '文档/故障演练-1128.md', '模板/需求文档模板.md', '模板/技术方案模板.md', '模板/评审记录模板.md', '资产/品牌/logo.svg', '资产/品牌/字体/Inter-Variable.woff2', '资产/照片/cover-01.jpg', '资产/照片/cover-02.jpg', '资产/照片/cover-03.jpg', '会议/1128-季度复盘.pdf'],
  old: ['2023/项目A/需求.pdf', '2023/项目A/方案.docx', '2023/项目A/总结.md', '2023/项目B/需求.pdf', '2023/项目B/方案.docx', '2023/项目B/总结.md', '2024/Q1/报告.pdf', '2024/Q1/数据.xlsx', '2024/Q2/报告.pdf', '2024/Q2/数据.xlsx', '2024/旧合同/合同-A.pdf', '2024/旧合同/合同-B.pdf', '2024/旧合同/合同-C.pdf', 'misc/旧笔记.txt', 'misc/待整理/01.jpg', 'misc/待整理/02.jpg'],
  code: ['README.md', 'go.mod', 'go.sum', 'Makefile', '.github/workflows/ci.yml', '.github/workflows/release.yml', 'cmd/syncthing/main.go', 'cmd/stcli/main.go', 'cmd/stdiscosrv/main.go', 'lib/api/api.go', 'lib/api/debug.go', 'lib/api/folderconfig.go', 'lib/config/config.go', 'lib/config/folderconfiguration.go', 'lib/config/deviceconfiguration.go', 'lib/connections/conn.go', 'lib/connections/quic.go', 'lib/connections/tcp.go', 'lib/db/backend.go', 'lib/db/lowlevel.go', 'lib/model/folderstate.go', 'lib/model/model.go', 'lib/model/puller.go', 'lib/model/scanner.go', 'lib/scanner/walk.go', 'lib/sync/scanner.go', 'lib/versioner/trashcan.go', 'lib/versioner/simple.go', 'lib/versioner/staggered.go'],
  downloads: ['2026/安装包/node-v22.11.0-x64.msi', '2026/安装包/EdgeSetup.exe', '2026/安装包/VSCodeUserSetup-x64.exe', '2026/安装包/DockerDesktopInstaller.exe', '2026/驱动/Realtek-Audio-6.0.9235.zip', '2026/驱动/NVIDIA-561.09-notebook.exe', '2026/字体/Inter-4.1.zip', '2026/字体/NotoSansSC.zip', '2026/镜像/Ubuntu-24.10-desktop-amd64.iso', '2026/镜像/archlinux-2026.12.01-x86_64.iso', '2026/工具/7zip-24.09.exe', '2026/工具/Everything-1.4.1.zip', '2026/工具/ShareX-16.0.exe', '临时/readme.txt', '临时/unblock-neteaseMusic.zip', '临时/ffmpeg-win64.zip'],
  'family-video': ['2026/春节/年夜饭.mp4', '2026/春节/拜年.mp4', '2026/春节/烟花.mp4', '2026/五一/爬山.mp4', '2026/五一/野餐.mp4', '2026/暑假/旅行vlog-01.mp4', '2026/暑假/旅行vlog-02.mp4', '2026/暑假/海边.mp4', '2026/国庆/西湖.mp4', '2026/国庆/家庭聚会.mp4', '2025/生日/吹蜡烛.mp4', '2025/圣诞/拆礼物.mp4', '家庭录像/2019-搬家.mp4', '家庭录像/2018-毕业典礼.mp4'],
  backup: ['手机/相册/IMG_20260101_001.jpg', '手机/相册/IMG_20260102_014.jpg', '手机/相册/VID_20260105_003.mp4', '手机/相册/IMG_20260214_022.jpg', '手机/相册/IMG_20260301_007.jpg', '手机/相册/VID_20260320_011.mp4', '手机/相册/IMG_20260405_019.jpg', '手机/相册/IMG_20260501_030.jpg', '手机/相册/VID_20260612_002.mp4', '手机/相册/IMG_20260720_041.jpg', '手机/相册/IMG_20260910_055.jpg', '手机/相册/IMG_20261001_063.jpg', '手机/相册/VID_20261120_070.mp4', '手机/相册/IMG_20261201_082.jpg', '手机/微信/截图-1210.png', '手机/微信/聊天图片-001.jpg', '手机/下载/发票-1203.pdf', '手机/下载/合同扫描.pdf'],
}

const FILE_BASE_MIB: Record<string, number> = {
  jpg: 3.8, nef: 24.6, png: 1.2, flac: 32, m4a: 28, m4b: 210, mp3: 8, mp4: 180, pdf: 1.4, docx: 0.3,
  xlsx: 0.9, md: 0.02, fig: 12, zip: 45, exe: 90, msi: 32, iso: 3800, go: 0.02, mod: 0.001, yml: 0.003,
  txt: 0.001, svg: 0.01, woff2: 0.3, sum: 0.05, Makefile: 0.004,
}

/** 为每个文件夹生成确定性的已同步文件清单 */
export function seedFolderFiles(s: SystemInfo): void {
  s.folders.forEach((f) => {
    if (f.files) return
    const pool = FILE_POOLS[f.id] ?? FILE_POOLS[f.label] ?? FILE_POOLS.photos
    const seed = hashCode(f.id)
    f.files = pool.map((path, i) => {
      const h = (seed ^ Math.imul(i, 2654435761)) >>> 0
      const ext = path.split('.').pop() ?? ''
      const base = FILE_BASE_MIB[ext.toLowerCase()] ?? FILE_BASE_MIB[ext] ?? 0.1
      const size = Math.round(base * 1024 * 1024 * (0.6 + (h % 1000) / 1000) + (i % 7) * 1024)
      const days = (h % 400) + 0.05
      const authors = ['家里的台式机', 'NAS', '手机', '平板', s.name]
      return {
        path,
        size,
        at: ago(days * 24),
        dir: false,
        by: authors[(h >> 8) % 5],
        devices: f.devices.filter((id) => id !== MY_DEVICE_ID),
        missingOn: (h >> 12) % 5 === 0 ? [f.devices[(h >> 14) % Math.max(1, f.devices.length)]].filter(Boolean) : [],
      }
    })
  })
}

/* S1 日常：四台设备、五个文件夹，全部已同步 */
function scenarioS1(): SystemInfo {
  const s = baseSystem()
  s.devices = [
    deviceBase({ id: IDS.desktop, kind: 'desktop', name: '家里的台式机', group: '家人', folders: ['photos', 'docs'], remoteGui: '192.168.1.20:8384' }),
    deviceBase({ id: IDS.nas, kind: 'nas', name: 'NAS', group: '家人', connType: 'relay-wan', address: 'relay://38.12.9.4:22067', folders: ['photos', 'docs'], remoteGui: 'nas.local:8384', compression: 'always' }),
    deviceBase({ id: IDS.phone, kind: 'phone', name: '手机', group: '家人', state: 'disconnected', connType: null, address: '', seen: ago(2), folders: ['photos'], dialError: '没有响应：对方可能不在同一网络' }),
    deviceBase({ id: IDS.tablet, kind: 'tablet', name: '平板', group: '家人', state: 'paused', connType: null, address: '', seen: agoD(5), folders: ['photos'] }),
  ]
  s.folders = [
    folderBase({ id: 'photos', label: '照片', group: '个人', path: '~/Syncthing/照片', devices: [IDS.desktop, IDS.nas, IDS.phone], global: { files: 12840, dirs: 212, bytes: 86.4 * 1024 ** 3 }, local: { files: 12840, dirs: 212, bytes: 86.4 * 1024 ** 3 }, lastScan: ago(0.05), lastChange: { action: 'update', name: '2026/12/IMG_4270.jpg', at: ago(1.2) }, versioning: { type: 'staggered', maxAge: '30d', path: '', interval: 3600 }, ignoreLines: '(?d).DS_Store\n(?d)Thumbs.db\n*.tmp' }),
    folderBase({ id: 'docs', label: '文档', group: '个人', path: '~/Syncthing/文档', devices: [IDS.desktop, IDS.nas], global: { files: 2318, dirs: 318, bytes: 2.1 * 1024 ** 3 }, local: { files: 2318, dirs: 318, bytes: 2.1 * 1024 ** 3 }, lastScan: ago(0.3), lastChange: { action: 'update', name: '工作/2026-Q4-计划.md', at: ago(26) }, versioning: { type: 'staggered', maxAge: '30d', path: '', interval: 3600 }, history: [
      { name: '工作/2026-Q4-计划.md', versions: [{ at: ago(26), size: 18420, author: '家里的台式机' }, { at: ago(50), size: 17912, author: 'NAS' }, { at: agoD(6), size: 17120, author: '家里的台式机' }] },
      { name: '工作/预算.xlsx', versions: [{ at: ago(96), size: 96210, author: '家里的台式机' }, { at: agoD(12), size: 91004, author: '家里的台式机' }] },
      { name: '家庭/保险单.pdf', versions: [{ at: agoD(40), size: 412300, author: 'NAS' }] },
    ] }),
    folderBase({ id: 'music', label: '音乐', group: '媒体', path: '~/Music', type: 'sendonly', devices: [IDS.desktop], order: 'alphabetic', global: { files: 9310, dirs: 812, bytes: 48.2 * 1024 ** 3 }, local: { files: 9310, dirs: 812, bytes: 48.2 * 1024 ** 3 }, lastScan: ago(1.5) }),
    folderBase({ id: 'team', label: '团队共享', group: '工作', path: '~/Syncthing/团队共享', type: 'receiveencrypted', devices: [IDS.nas], global: { files: 640, dirs: 71, bytes: 12.9 * 1024 ** 3 }, local: { files: 640, dirs: 71, bytes: 12.9 * 1024 ** 3 }, lastScan: ago(0.8), lastChange: { action: 'update', name: '规范/前端代码规范.md', at: ago(7) } }),
    folderBase({ id: 'old', label: '旧资料', group: '', path: '~/Syncthing/旧资料', devices: [IDS.desktop], paused: true, state: 'paused', global: { files: 1532, dirs: 140, bytes: 6.3 * 1024 ** 3 }, local: { files: 1532, dirs: 140, bytes: 6.3 * 1024 ** 3 }, lastScan: agoD(9) }),
  ]
  s.requests = []
  s.recentChanges = [
    { device: '家里的台式机', action: 'modify', type: 'file', folder: '照片', path: '2026/12/IMG_4270.jpg', at: ago(1.2) },
    { device: '家里的台式机', action: 'modify', type: 'file', folder: '文档', path: '工作/2026-Q4-计划.md', at: ago(26) },
    { device: 'NAS', action: 'delete', type: 'folder', folder: '文档', path: '归档/2024-发票', at: ago(51) },
  ]
  s.ignored = { devices: [{ at: agoD(20), id: IDS.xiaoli, name: '小李的手机（旧）', source: '手动忽略' }], folders: [] }
  s.logs = defaultLogs()
  return s
}

/* S0 首次使用：没有设备和文件夹，全局发现失败，未设密码 */
function scenarioS0(): SystemInfo {
  const s = baseSystem()
  s.uptime = 180
  s.localFiles = 0
  s.localDirs = 0
  s.localBytes = 0
  s.downTotal = 0
  s.upTotal = 0
  s.devices = []
  s.folders = []
  s.requests = []
  s.recentChanges = []
  s.ignored = { devices: [], folders: [] }
  s.guiPasswordSet = false
  s.discovery.count = 2
  s.discovery.global = { ok: false, msg: '连接发现服务器失败：lookup discovery.syncthing.net: no such host，正在重试' }
  s.announcements = [{ id: 'pw', kind: 'password', text: '尚未设置界面密码。' }]
  s.firstSync = { dismissed: false }
  s.urAccepted = -1
  s.logs = defaultLogs().slice(0, 4)
  return s
}

/* S2 同步中：照片 62%，文档扫描中，速率实时变化 */
function scenarioS2(): SystemInfo {
  const s = scenarioS1()
  s.downRate = 6840
  s.upRate = 2120
  const ph = folderOf(s, 'photos')
  ph.state = 'syncing'
  ph.progress = 62
  ph.need = { items: 3, bytes: 32.7 * 1024 ** 2 }
  ph.needed = [
    { action: 'sync', name: '2026/12/IMG_4271.jpg', size: 4.2 * 1024 ** 2, progress: 68, status: '下载中' },
    { action: 'sync', name: '2026/12/IMG_4272.jpg', size: 3.9 * 1024 ** 2, progress: 0, status: '排队中', queued: true },
    { action: 'sync', name: '2026/12/DSC_1183.NEF', size: 24.6 * 1024 ** 2, progress: 0, status: '排队中', queued: true },
  ]
  ph.lastChange = { action: 'update', name: '2026/12/IMG_4270.jpg', at: ago(0.3) }
  const docs = folderOf(s, 'docs')
  docs.state = 'scanning'
  docs.progress = 41
  docs.scanRemaining = '约 40 秒'
  docs.lastScan = new Date().toISOString()
  const desktop = deviceOf(s, 0)
  desktop.state = 'connectedSyncing'
  desktop.rateDown = 6840
  desktop.rateUp = 420
  desktop.completion = 62
  desktop.progress = 62
  deviceOf(s, 1).rateUp = 1700
  deviceOf(s, 1).needsItems = 3
  return s
}

/* S3 待处理：一条设备请求 + 一条文件夹请求 */
function scenarioS3(): SystemInfo {
  const s = scenarioS1()
  s.requests = [
    { id: 'r1', kind: 'device', deviceId: IDS.xiaoli, name: '小李的手机', address: '192.168.1.44:22000', at: ago(0.05) },
    { id: 'r2', kind: 'folder', deviceId: IDS.desktop, deviceName: '家里的台式机', folderId: 'family-video', folderLabel: '家庭视频', at: ago(0.4) },
  ]
  return s
}

/* S4 异常：未同步、失败的项目、本地添加、意外项目、错误列表、监视器错误 */
function scenarioS4(): SystemInfo {
  const s = scenarioS1()
  const proj = folderBase({ id: 'code', label: '项目代码', group: '工作', path: '~/Projects', devices: [IDS.desktop], state: 'outofsync', progress: 97, global: { files: 8421, dirs: 931, bytes: 1.9 * 1024 ** 3 }, local: { files: 8414, dirs: 931, bytes: 1.87 * 1024 ** 3 }, need: { items: 7, bytes: 38.4 * 1024 ** 2 }, failed: 2, lastScan: ago(0.1), watch: 'retry' })
  proj.needed = [
    { action: 'sync', name: 'src/gui/app.go', size: 48210, progress: 0, status: '排队中', queued: true },
    { action: 'update', name: 'src/gui/index.html', size: 12040, progress: 0, status: '排队中', queued: true },
    { action: 'sync', name: 'vendor/xattr/xattr_linux.go', size: 8912, progress: 0, status: '排队中', queued: true },
    { action: 'delete', name: 'src/gui/old-panel.html', size: 0, progress: 0, status: '排队中', queued: true },
    { action: 'rmdir', name: 'src/gui/legacy', size: 0, progress: 0, status: '排队中', queued: true },
    { action: 'sync', name: 'src/lib/model/folderstate.go', size: 22110, progress: 0, status: '排队中', queued: true },
    { action: 'sync', name: 'src/lib/model/model.go', size: 31040, progress: 0, status: '排队中', queued: true },
  ]
  proj.failedItems = [{ path: 'src/lib/connections/conn.go', error: '权限被拒绝（EACCES）' }, { path: 'src/lib/db/backend.go', error: '权限被拒绝（EACCES）' }]
  s.folders.splice(2, 0, proj)
  const dl = folderBase({ id: 'downloads', label: '下载', group: '', path: '~/Downloads', type: 'receiveonly', devices: [IDS.desktop], state: 'localadditions', global: { files: 212, dirs: 18, bytes: 14.2 * 1024 ** 3 }, local: { files: 215, dirs: 18, bytes: 14.6 * 1024 ** 3 }, localChanged: { items: 3, bytes: 412 * 1024 ** 2 }, lastScan: ago(0.5) })
  dl.localAdditions = [{ path: '2026/安装包/node-v22.11.0-x64.msi', size: 312 * 1024 ** 2 }, { path: '2026/安装包/EdgeSetup.exe', size: 98 * 1024 ** 2 }, { path: '临时/readme.txt', size: 2048 }]
  s.folders.splice(5, 0, dl)
  const team = folderOf(s, 'team')
  team.state = 'unexpecteditems'
  team.unexpected = { items: 1, bytes: 12 * 1024 ** 2 }
  team.unexpectedItems = [{ path: 'Thumbs.db', size: 12 * 1024 ** 2 }]
  s.errors = [
    { at: ago(0.02), msg: '文件夹「项目代码」：同步 src/lib/connections/conn.go 失败：权限被拒绝' },
    { at: ago(0.1), msg: '连接 手机 (A3G4B9C)：dial tcp 192.168.1.33:22000: connect: connection refused' },
    { at: ago(1.5), msg: '哈希「照片」/2026/12/IMG_4268.jpg：读取时文件已更改，将在下次扫描重试' },
  ]
  s.watcherErrors = [{ folder: '项目代码', msg: '监视更改失败：inotify 观察数已达上限（ENOSPC），正在每 10 秒重试' }, { folder: '文档', msg: '监视更改设置失败，正在重试' }]
  deviceOf(s, 2).dialError = 'dial tcp 192.168.1.33:22000: connect: connection refused'
  return s
}

/* S5 系统提醒：新版本、三条公告、需要重启、远程无密码 */
function scenarioS5(): SystemInfo {
  const s = scenarioS1()
  s.upgrade = { version: 'v2.2.0', major: false, notes: 'https://github.com/syncthing/syncthing/releases/tag/v2.2.0' }
  s.announcements = [
    { id: 'channel', kind: 'upgrade-channel', text: '自动升级：仅稳定版。' },
    { id: 'watch', kind: 'watch', text: '尚未为所有文件夹启用「监视更改」。' },
    { id: 'crash', kind: 'crash', text: '崩溃报告已启用。' },
  ]
  s.needsRestart = true
  s.restartNeededFor = ['界面监听地址已改为 127.0.0.1:8385']
  s.remoteAccessNoPassword = true
  s.guiPasswordSet = false
  const old = folderOf(s, 'old')
  old.state = 'cleaning'
  old.paused = false
  folderOf(s, 'music').state = 'cleanqueued'
  return s
}

/* S7 已停止：路径不存在、磁盘已满 */
function scenarioS7(): SystemInfo {
  const s = scenarioS1()
  const music = folderOf(s, 'music')
  music.state = 'stopped'
  music.error = '文件夹路径不存在：~/Music 已被移动或重命名。请在编辑里改回正确路径后恢复。'
  s.folders.splice(2, 0, folderBase({ id: 'backup', label: '备份', group: '媒体', path: '~/Backups/手机', devices: [IDS.phone], state: 'stopped', error: 'I/O 错误：目标磁盘已满，已停止拉取。释放空间后重新扫描。', minDiskFree: { value: 5, unit: 'GB' }, local: { files: 3120, dirs: 96, bytes: 58.4 * 1024 ** 3 }, global: { files: 3180, dirs: 96, bytes: 61.2 * 1024 ** 3 }, need: { items: 60, bytes: 2.8 * 1024 ** 3 }, lastScan: ago(3) }))
  s.errors = [
    { at: ago(0.4), msg: '文件夹「备份」：写入 2026-12/相册-1203.zip 失败：no space left on device' },
    { at: ago(5), msg: '文件夹「音乐」：扫描失败：lstat ~/Music: no such file or directory' },
  ]
  s.logs = [...defaultLogs(), { at: ago(5), lv: '错误', m: '文件夹「音乐」：扫描失败：lstat ~/Music: no such file or directory；文件夹已停止' }, { at: ago(0.4), lv: '错误', m: '文件夹「备份」：puller 写入失败：no space left on device；文件夹已停止' }]
  return s
}

/* S8 未知：刚共享、等待对方索引 */
function scenarioS8(): SystemInfo {
  const s = scenarioS1()
  const desktop = deviceOf(s, 0)
  desktop.state = 'connectedSyncing'
  desktop.rateDown = 0
  desktop.rateUp = 0
  desktop.completion = 100
  const docs = folderOf(s, 'docs')
  docs.state = 'unknown'
  docs.error = '刚刚添加了共享设备，正在等待对方的索引信息。'
  docs.lastScan = ago(0.02)
  const team = folderOf(s, 'team')
  team.state = 'unknown'
  team.error = '对方（NAS）尚未发送索引，连接后自动获取。'
  s.folders.splice(2, 0, folderBase({ id: 'books', label: '电子书', group: '媒体', path: '~/Syncthing/电子书', devices: [IDS.tablet], state: 'unknown', error: '共享给「平板」但对方已暂停，尚未收到任何索引。', lastScan: ago(0.1) }))
  s.logs = [...defaultLogs(), { at: ago(0.02), lv: '信息', m: '文件夹「电子书」已添加并共享给 A3G4B9C…、K4T7YUI…；等待索引交换' }]
  return s
}

/* S9 错误：路径不是目录、标记缺失、权限被拒绝 */
function scenarioS9(): SystemInfo {
  const s = scenarioS1()
  const music = folderOf(s, 'music')
  music.state = 'error'
  music.error = '文件夹路径无效：~/Music 不是目录。请检查路径或重新挂载磁盘。'
  const old = folderOf(s, 'old')
  old.paused = false
  old.state = 'error'
  old.error = '文件夹标记文件 .stfolder 缺失。这通常意味着路径被清空或指向了错误的位置；为安全起见不会自动创建。'
  s.folders.splice(2, 0, folderBase({ id: 'scan-bad', label: '扫描件', group: '工作', path: '~/Scans', devices: [IDS.desktop], state: 'error', error: '权限被拒绝：无法读取 ~/Scans。请检查该目录的访问权限。', lastScan: agoD(2) }))
  s.errors = [
    { at: ago(0.3), msg: '文件夹「扫描件」：打开 ~/Scans 失败：permission denied' },
    { at: ago(2), msg: '文件夹「旧资料」：文件夹标记丢失：~/Syncthing/旧资料/.stfolder 不存在' },
    { at: ago(20), msg: '文件夹「音乐」：路径类型错误：~/Music 不是目录' },
  ]
  s.logs = [...defaultLogs(), { at: ago(20), lv: '错误', m: '文件夹「音乐」：stat ~/Music: not a directory' }, { at: ago(2), lv: '错误', m: '文件夹「旧资料」：folder marker missing; this indicates potential data loss, refusing to start' }, { at: ago(0.3), lv: '错误', m: '文件夹「扫描件」：open ~/Scans: permission denied' }]
  return s
}

export function defaultLogs() {
  const t = (m: number) => ago(m / 60)
  return [
    { at: t(0.2), lv: '信息' as const, m: '配置已保存；版本 42' },
    { at: t(3), lv: '信息' as const, m: '与设备 P56IOI7… 建立连接 tcp 192.168.1.20:22000' },
    { at: t(3.1), lv: '信息' as const, m: '设备 P56IOI7…（家里的台式机）已连接（TCP 局域网）' },
    { at: t(9), lv: '信息' as const, m: '文件夹「照片」扫描完成：12840 个文件，0 个改动' },
    { at: t(38), lv: '信息' as const, m: '设备 E7Q5F3A…（NAS）已连接（中继广域网）' },
    { at: t(61), lv: '信息' as const, m: '完成对设备 E7Q5F3A… 的索引交换' },
    { at: t(64), lv: '信息' as const, m: '设备 A3G4B9C…（手机）已断开连接：EOF' },
    { at: t(70), lv: '警告' as const, m: '设备 A3G4B9C…（手机）连接失败：connection reset by peer；将在 1 分钟后重试' },
    { at: t(120), lv: '信息' as const, m: '全局发现：已向 discovery.syncthing.net 注册，共 3 个服务器' },
    { at: t(128), lv: '信息' as const, m: '文件夹「文档」扫描完成：2318 个文件，2 个改动' },
    { at: t(200), lv: '信息' as const, m: '已清理「文档」的历史版本：释放 38.2 MiB' },
    { at: t(240), lv: '信息' as const, m: '本地发现：在 192.168.1.0/24 上广播，发现 2 台设备' },
  ]
}

/** S6 是登录页，不单独建数据，沿用 S1 */
export const SCENARIOS: Record<ScenarioKey, () => SystemInfo> = {
  S0: scenarioS0,
  S1: scenarioS1,
  S2: scenarioS2,
  S3: scenarioS3,
  S4: scenarioS4,
  S5: scenarioS5,
  S6: scenarioS1,
  S7: scenarioS7,
  S8: scenarioS8,
  S9: scenarioS9,
}
