/* ---------------------------------------------------------------------------
 * 日志页界面状态：搜索词、级别筛选、行数上限、跟随开关、当前标签、
 * 各调试设施的级别与高级选项（日志包 / 设施表达式）。
 * 离开日志页再回来要保留，与原型一致，故独立于路由之外。
 * -------------------------------------------------------------------------- */

import { create } from 'zustand'
import type { LogLevel } from '@/lib/types'

export type LogTab = 'log' | 'fac'
export type LogLvFilter = 'all' | LogLevel
/** 日志包预设：默认 / 全部 / 都不选 */
export type FacPreset = 'default' | 'all' | 'none'

interface LogUiState {
  tab: LogTab
  query: string
  level: LogLvFilter
  limit: number
  follow: boolean
  /** 手动暂停（按钮 / 快捷键）：回到底部也不自动恢复 */
  manualPause: boolean
  /** 选中行的序号（全量日志里 1 起始的下标，追加式日志下保持稳定） */
  selected: number | null
  /** 各调试设施的日志级别，未设置过按「信息」显示 */
  facilityLevels: Record<string, LogLevel>
  preset: FacPreset
  expr: string
  facExtraOpen: boolean
}

const initial: LogUiState = {
  tab: 'log',
  query: '',
  level: 'all',
  limit: 200,
  follow: true,
  manualPause: false,
  selected: null,
  facilityLevels: {},
  preset: 'default',
  expr: 'default',
  facExtraOpen: false,
}

export const useLogStore = create<LogUiState>(() => initial)

export const setLogUi = (patch: Partial<LogUiState>) => useLogStore.setState(patch)
export const getLogUi = () => useLogStore.getState()

/** 切换跟随；manual = 用户手动操作（按钮 / 快捷键 C），与滚动自动暂停区分开 */
export function setLogFollow(follow: boolean, manual = false) {
  useLogStore.setState({ follow, manualPause: !follow && manual })
}

/** 单个调试设施的级别 */
export function setFacilityLevel(name: string, lv: LogLevel) {
  useLogStore.setState((s) => ({ facilityLevels: { ...s.facilityLevels, [name]: lv } }))
}

/** 日志数据被整体替换（清空 / 切换场景）后复位跟随与选中行（对应原型 logSource 变化） */
export function resetLogSource() {
  useLogStore.setState({ follow: true, manualPause: false, selected: null })
}
