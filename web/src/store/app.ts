/* ---------------------------------------------------------------------------
 * 领域数据仓库：本机、设备、文件夹、请求、日志、设置等。
 * 目前运行在演示数据上；数据结构按真实 Syncthing 的概念建模。
 * -------------------------------------------------------------------------- */

import { create } from 'zustand'
import { produce } from 'immer'
import { SCENARIOS, defaultSettings, seedFolderFiles, type ScenarioKey } from '@/data/demo'
import { MY_DEVICE_ID } from '@/lib/format'
import type { Device, Folder, LogEntry, SystemInfo } from '@/lib/types'
import { emptySystem } from '@/data/empty'

export interface AppState {
  mode: 'live' | 'demo'
  scenario: ScenarioKey
  loggedIn: boolean
  /** 'list' 时文件夹与设备列表显示骨架屏 */
  loading: 'list' | null
  data: SystemInfo
}

function buildScenario(key: ScenarioKey): SystemInfo {
  const data = (SCENARIOS[key] ?? SCENARIOS.S1)()
  data.settings = defaultSettings()
  if (data.firstSync) data.settings.urAccepted = data.urAccepted ?? 0
  seedFolderFiles(data)
  return data
}

const demoMode = typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1'

export const useAppStore = create<AppState>(() => ({
  mode: demoMode ? 'demo' : 'live',
  scenario: 'S1',
  loggedIn: demoMode,
  loading: null,
  data: demoMode ? buildScenario('S1') : emptySystem(),
}))

/** 在组件之外修改领域数据：各功能的动作、定时模拟都走这里 */
export function mutate(recipe: (s: AppState) => void) {
  useAppStore.setState(produce(recipe))
}

/** 追加一条日志 */
export function addLog(lv: LogEntry['lv'], m: string) {
  mutate((st) => {
    st.data.logs.push({ at: new Date().toISOString(), lv, m })
  })
}

let scenarioRevision = 0

/** 每次重置都换代，同一场景重载也会使旧的异步任务失效。 */
export const getScenarioRevision = () => scenarioRevision

/** 切换到某个预设场景（S6 为登录页），界面状态随之复位 */
export function applyScenario(key: ScenarioKey) {
  scenarioRevision++
  useAppStore.setState({
    mode: 'demo',
    scenario: key,
    loggedIn: key !== 'S6',
    loading: null,
    data: buildScenario(key),
  })
}

/* ---------------- 选择器（hook） ---------------- */

export const useSystem = () => useAppStore((s) => s.data)
export const useFolders = () => useAppStore((s) => s.data.folders)
export const useDevices = () => useAppStore((s) => s.data.devices)
export const useSettings = () => useAppStore((s) => s.data.settings)
export const useScenario = () => useAppStore((s) => s.scenario)
export const useLoggedIn = () => useAppStore((s) => s.loggedIn)
export const useIsLive = () => useAppStore((s) => s.mode === 'live')
export const isLive = () => useAppStore.getState().mode === 'live'
export const selfId = () => getData().id || MY_DEVICE_ID

export function useFolder(id?: string | null): Folder | undefined {
  return useAppStore((s) => (id ? s.data.folders.find((f) => f.id === id) : undefined))
}

export function useDevice(id?: string | null): Device | undefined {
  return useAppStore((s) => (id ? s.data.devices.find((d) => d.id === id) : undefined))
}

/** 取当前数据的快照（供定时器、回调等非渲染场景使用） */
export const getData = () => useAppStore.getState().data
export const getScenario = () => useAppStore.getState().scenario

/* ---------------- 领域小工具 ---------------- */

export function deviceName(id?: string | null): string {
  const data = getData()
  const d = id ? data.devices.find((x) => x.id === id) : undefined
  if (d) return d.name || id!.split('-')[0]
  if (id === data.id) return data.name
  return id ? '未知设备 ' + id.split('-')[0] : ''
}

export interface FolderShare {
  id: string
  name: string
  paused: boolean
  pending: boolean
  enc: boolean
}

/** 文件夹共享给了哪些远程设备（不含本机） */
export function folderShares(f: Folder): FolderShare[] {
  const data = getData()
  return f.devices
    .filter((id) => id !== data.id)
    .map((id) => {
      const d = data.devices.find((x) => x.id === id)
      return {
        id,
        name: d ? d.name || id.split('-')[0] : id.split('-')[0],
        paused: !!d?.paused,
        pending: !!d?.pending,
        enc: f.encryptedFor.includes(id),
      }
    })
}

/** 监听器、弹层等回调里用的非 hook 版本 */
export const currentFolder = (id: string) => getData().folders.find((f) => f.id === id)
export const currentDevice = (id: string) => getData().devices.find((d) => d.id === id)

// 仓库是全局单例：模块被热更新替换后，已挂载的组件仍订阅着旧实例。所以自己接住更新并整页刷新
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    window.location.reload()
  })
}
