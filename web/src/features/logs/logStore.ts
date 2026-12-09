/* ---------------------------------------------------------------------------
 * 日志页界面状态：搜索、级别、行数和跟随。切换页面时保留。
 * -------------------------------------------------------------------------- */

import { create } from 'zustand'
import type { LogLevel } from '@/lib/types'

type LogLvFilter = 'all' | LogLevel

interface LogUiState {
  query: string
  level: LogLvFilter
  limit: number
  follow: boolean
  /** 手动暂停（按钮 / 快捷键）：回到底部也不自动恢复 */
  manualPause: boolean
}

const initial: LogUiState = {
  query: '',
  level: 'all',
  limit: 100,
  follow: true,
  manualPause: false,
}

export const useLogStore = create<LogUiState>(() => initial)

export const setLogUi = (patch: Partial<LogUiState>) => useLogStore.setState(patch)

/** 切换跟随；manual = 用户手动操作（按钮 / 快捷键 C），与滚动自动暂停区分开 */
export function setLogFollow(follow: boolean, manual = false) {
  useLogStore.setState({ follow, manualPause: !follow && manual })
}

/** 清空视图后恢复跟随。 */
export function resetLogSource() {
  useLogStore.setState({ follow: true, manualPause: false })
}
