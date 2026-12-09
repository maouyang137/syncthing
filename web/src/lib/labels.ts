import type {
  Action,
  ChangeType,
  Compression,
  ConnType,
  DeviceState,
  FolderState,
  FolderType,
  PullOrder,
  LogLevel,
} from './types'

/* 术语与状态文案：全稿统一，只说下一步或原因 */

export const FOLDER_TYPES: Record<FolderType, string> = {
  sendreceive: '发送和接收',
  sendonly: '仅发送',
  receiveonly: '仅接收',
  receiveencrypted: '加密接收',
}

export const PULL_ORDERS: Record<PullOrder, string> = {
  random: '随机',
  alphabetic: '字母序',
  smallestFirst: '最小优先',
  largestFirst: '最大优先',
  oldestFirst: '最旧优先',
  newestFirst: '最新优先',
}

export const CONN_TYPES: Record<ConnType, string> = {
  'tcp-lan': 'TCP 局域网',
  'tcp-wan': 'TCP 广域网',
  'quic-lan': 'QUIC 局域网',
  'quic-wan': 'QUIC 广域网',
  'relay-lan': '中继局域网',
  'relay-wan': '中继广域网',
}

export const COMPRESSION: Record<Compression, string> = {
  always: '全部数据',
  metadata: '仅元数据',
  never: '关闭',
}

export const LOG_LEVELS: LogLevel[] = ['调试', '信息', '警告', '错误']

export const ACTION_LABEL: Record<Action, string> = {
  sync: '同步',
  delete: '删除',
  rmdir: '删除目录',
  update: '更新',
  modify: '修改',
}

export const TYPE_LABEL: Record<ChangeType, string> = {
  file: '文件',
  folder: '文件夹',
  dir: '目录',
}

/** 状态标签的语义色调 */
export type TagTone = 'ok' | 'warn' | 'danger' | 'info' | 'paused' | 'neutral'

export interface StateMeta {
  tone: TagTone
  text: string
  /** 标签旁的一句原因，12 字内 */
  why: string
}

/** 文件夹状态全集（18 种） */
export const FOLDER_STATE: Record<FolderState, StateMeta> = {
  synced: { tone: 'ok', text: '已同步', why: '' },
  scanning: { tone: 'info', text: '扫描中', why: '正在检查本地改动' },
  scanqueued: { tone: 'info', text: '等待扫描', why: '排队中' },
  syncing: { tone: 'info', text: '同步中', why: '' },
  preparing: { tone: 'info', text: '准备同步', why: '' },
  syncqueued: { tone: 'info', text: '等待同步', why: '排队中' },
  starting: { tone: 'neutral', text: '启动中', why: '' },
  outofsync: { tone: 'warn', text: '未同步', why: '' },
  faileditems: { tone: 'danger', text: '失败的项目', why: '' },
  localadditions: { tone: 'warn', text: '本地添加', why: '本机新增文件' },
  unexpecteditems: { tone: 'warn', text: '意外项目', why: '不该出现的文件' },
  paused: { tone: 'paused', text: '已暂停', why: '直到恢复' },
  stopped: { tone: 'paused', text: '已停止', why: '见错误信息' },
  unshared: { tone: 'neutral', text: '非共享', why: '没有共享给任何设备' },
  cleaning: { tone: 'info', text: '清理历史版本中', why: '正在清理过期的历史版本' },
  cleanqueued: { tone: 'info', text: '等待清理', why: '排队中' },
  unknown: { tone: 'neutral', text: '未知', why: '等待对方索引' },
  error: { tone: 'danger', text: '错误', why: '' },
}

export type DeviceStateKey = DeviceState | 'unusedConnected' | 'unusedDisconnected' | 'unusedPaused'

/** 设备状态全集（8 种，含 3 种「未使用」变体） */
export const DEVICE_STATE: Record<DeviceStateKey, StateMeta> = {
  connectedSynced: { tone: 'ok', text: '已连接', why: '已同步' },
  connectedSyncing: { tone: 'info', text: '已连接', why: '同步中' },
  disconnected: { tone: 'warn', text: '已断开连接', why: '' },
  inactive: { tone: 'neutral', text: '已断开连接', why: '不活跃' },
  paused: { tone: 'paused', text: '已暂停', why: '直到恢复' },
  unusedConnected: { tone: 'ok', text: '已连接', why: '未使用' },
  unusedDisconnected: { tone: 'warn', text: '已断开连接', why: '未使用' },
  unusedPaused: { tone: 'paused', text: '已暂停', why: '未使用' },
}
