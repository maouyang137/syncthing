/* 首次同步引导的状态推导与动作（面板组件见 FirstSyncPanel.tsx） */
import { mutate } from '@/store/app'
import type { Device, Folder, SystemInfo } from '@/lib/types'

/** guide = 本机页的两步引导；next = 设备页的「下一步」；complete = 已配置共享；resume = 被收起后的提示 */
export type FirstSyncMode = 'complete' | 'resume' | 'guide' | 'next'

export interface FirstSyncInfo {
  mode: FirstSyncMode
  /** 引导单独占一屏：隐藏下面的设备卡与列表 */
  hideOverview: boolean
  device: Device | undefined
  folder: Folder | undefined
  shared: Folder | undefined
}

/** 当前应显示的引导状态；不需要显示时返回 null */
export function firstSyncState(s: SystemInfo, remote = false): FirstSyncInfo | null {
  const setup = s.firstSync
  if (!setup) return null
  const device = s.devices[0]
  if (remote && (!device || setup.dismissed)) return null
  const remoteIds = new Set(s.devices.map((d) => d.id))
  const shared = s.folders.find((f) => f.devices.some((id) => remoteIds.has(id)))
  if (shared && setup.dismissed) return null
  const folder = s.folders.find((f) => !f.paused) ?? s.folders[0]
  const mode: FirstSyncMode = shared ? 'complete' : setup.dismissed ? 'resume' : remote ? 'next' : 'guide'
  return {
    mode,
    hideOverview: !remote && (mode === 'guide' || (mode === 'resume' && !device && !folder)),
    device,
    folder,
    shared,
  }
}

export function dismissFirstSync(dismissed: boolean) {
  mutate((st) => {
    if (st.data.firstSync) st.data.firstSync.dismissed = dismissed
  })
}

/** 引导里的按钮：高度随文字增长（文案可能折行） */
export const FIRST_SYNC_BUTTON = 'h-auto min-h-9 max-w-full whitespace-normal leading-[1.35] py-2'
