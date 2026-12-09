/* 状态推导：文件夹 / 设备的状态标签、一句原因、整体概况 */
import { FOLDER_STATE, DEVICE_STATE, type DeviceStateKey, type StateMeta, type TagTone } from './labels'
import { fmtBytes, relTime } from './format'
import type { Device, Folder, FolderState, SystemInfo } from './types'

/** 需要处理的文件夹状态 */
export const ISSUE_STATES: FolderState[] = [
  'outofsync',
  'faileditems',
  'error',
  'stopped',
  'unexpecteditems',
  'localadditions',
]

const SYNCING_STATES: FolderState[] = ['syncing', 'scanning', 'preparing']

export function folderStatusMeta(f: Folder): StateMeta {
  if (f.paused) return FOLDER_STATE.paused
  const m = FOLDER_STATE[f.state] ?? FOLDER_STATE.unknown
  switch (f.state) {
    case 'outofsync':
      return { ...m, why: f.need.items ? `${f.need.items} 个项目等待拉取，共 ${fmtBytes(f.need.bytes)}` : '等待对方上线' }
    case 'faileditems':
      return { ...m, why: `${f.failed} 个项目失败，会自动重试` }
    case 'error':
      return { ...m, why: f.error || '路径无效或无法访问' }
    case 'stopped':
      return { ...m, why: f.error || '发生错误后已停止，查看错误信息' }
    case 'unknown':
      return { ...m, why: f.error || '尚未从对方获取状态' }
    case 'localadditions':
      return { ...m, why: `${f.localChanged.items} 个本地新增项目，共 ${fmtBytes(f.localChanged.bytes)}` }
    case 'unexpecteditems':
      return { ...m, why: `${f.unexpected.items} 个意外项目` }
    default:
      return m
  }
}

/** 列表里「状态词」的色调：中性状态按「已暂停」的灰处理 */
export type WordTone = 'ok' | 'warn' | 'danger' | 'info' | 'paused'

const WORD_TONE: Record<TagTone, WordTone> = {
  ok: 'ok',
  warn: 'warn',
  danger: 'danger',
  info: 'info',
  paused: 'paused',
  neutral: 'paused',
}

/** 状态词：进行中的状态带百分比 */
export function folderStateWord(f: Folder): { tone: WordTone; text: string } {
  const m = folderStatusMeta(f)
  const pct = f.progressKnown !== false && SYNCING_STATES.includes(f.state) ? ` ${Math.round(f.progress)}%` : ''
  return { tone: WORD_TONE[m.tone], text: m.text + pct }
}

export function deviceStatusMeta(d: Device): StateMeta {
  const shares = d.folders.length > 0
  if (d.paused) return shares ? DEVICE_STATE.paused : DEVICE_STATE.unusedPaused
  if (d.state === 'connectedSynced') return shares ? DEVICE_STATE.connectedSynced : DEVICE_STATE.unusedConnected
  if (d.state === 'connectedSyncing') return shares ? DEVICE_STATE.connectedSyncing : DEVICE_STATE.unusedConnected
  if (d.state === 'inactive') return shares ? DEVICE_STATE.inactive : DEVICE_STATE.unusedDisconnected
  return shares ? DEVICE_STATE.disconnected : DEVICE_STATE.unusedDisconnected
}

export function deviceStateWord(d: Device): { tone: WordTone; text: string } {
  const m = deviceStatusMeta(d)
  const tone: WordTone = m.tone === 'ok' ? 'ok' : m.tone === 'warn' ? 'warn' : m.tone === 'info' ? 'info' : 'paused'
  const text =
    d.paused
      ? '已暂停'
      : d.state === 'connectedSyncing'
        ? '同步中'
        : d.state.startsWith('connected')
          ? '已连接'
          : d.state === 'inactive'
            ? '不活跃'
            : '已断开'
  return { tone, text }
}

/** 最后可见：分级提醒（超过一周 / 一个月 / 一年） */
export function deviceSeenText(d: Device): string {
  if (d.state.startsWith('connected')) return '刚刚'
  const days = (Date.now() - new Date(d.seen).getTime()) / 86400000
  const level = days > 365 ? '（超过一年）' : days > 30 ? '（超过一个月）' : days > 7 ? '（超过一周）' : ''
  return relTime(d.seen) + level
}

export const isDeviceOnline = (d: Device) => d.state.startsWith('connected') && !d.paused

/** 本机设备卡名字下方的一句话 */
export function selfSummary(s: SystemInfo): { ok: boolean; warn?: boolean; text: string } {
  const issues = s.folders.filter((f) => ISSUE_STATES.includes(f.state)).length
  const active = s.folders.filter((f) => SYNCING_STATES.includes(f.state)).length
  if (!s.folders.length && !s.devices.length) return { ok: false, text: '尚未开始同步' }
  if (issues) return { ok: false, warn: true, text: `${issues} 个文件夹需要处理` }
  if (active) return { ok: false, text: `${active} 个文件夹同步中` }
  return { ok: true, text: s.folders.length ? '已同步至最新' : '尚无文件夹' }
}

export type DeviceStateMetaKey = DeviceStateKey
