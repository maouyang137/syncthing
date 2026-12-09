/* ---------------------------------------------------------------------------
 * 界面状态仓库：主题、速率单位、侧边栏、通知、对话框栈、抽屉、toast、
 * 列表筛选与分页、评审面板。与领域数据（store/app.ts）分开，避免互相触发重绘。
 * -------------------------------------------------------------------------- */

import { create } from 'zustand'
import type { ReactNode } from 'react'
import type { ThemeMode } from '@/lib/types'
import type { RateUnit } from '@/lib/format'
import { mutate } from '@/store/app'

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

export type FolderFilter = 'all' | 'issues' | 'syncing' | 'paused'
export type FolderSort = 'name' | 'state' | 'size' | 'recent'
export type DeviceFilter = 'all' | 'online' | 'offline' | 'paused'
export type ViewMode = 'list' | 'grid'
export type FolderTab = 'synced' | 'needed' | 'failed' | 'local' | 'history'
export type DeviceTab = 'connection' | 'folders' | 'needs'

export interface ConfirmOpts {
  title?: string
  danger?: boolean
  body?: ReactNode
  list?: ReactNode[]
  term?: ReactNode
  /** 放在底部左侧的附加内容（如「发行说明」链接） */
  extra?: ReactNode
  cancelText?: string
  okText?: string
  onOk?: () => void
}

export interface FolderFormOptions {
  /** 编辑「文件夹默认值」：隐藏 ID / 路径 / 共享步骤 */
  defaults?: boolean
  /** 首次同步引导里打开：直接落在共享步骤 */
  firstSync?: boolean
}

export interface DeviceFormOptions {
  defaults?: boolean
  firstSync?: boolean
  /** 保存后接着打开「添加文件夹」 */
  thenFolder?: boolean
}

export type DialogEntry =
  | { id: number; kind: 'folder-form'; folderId: string | null; options: FolderFormOptions }
  | { id: number; kind: 'device-form'; deviceId: string | null; options: DeviceFormOptions }
  | { id: number; kind: 'show-id'; target?: string }
  | { id: number; kind: 'share'; channel: 'mail' | 'sms'; target?: string }
  | { id: number; kind: 'about' }
  | { id: number; kind: 'report' }
  | { id: number; kind: 'support-bundle' }
  | { id: number; kind: 'confirm'; opts: ConfirmOpts }
  | { id: number; kind: 'accept-device'; requestId: string }
  | { id: number; kind: 'accept-folder'; requestId: string }
  | { id: number; kind: 'file-detail'; folderId: string; path: string }
  | { id: number; kind: 'needed'; folderId: string }
  | { id: number; kind: 'failed'; folderId: string }
  | { id: number; kind: 'local-changes'; folderId: string }
  | { id: number; kind: 'needed-by' }
  | { id: number; kind: 'recent-changes' }
  | { id: number; kind: 'history'; folderId: string }

export type DialogInit = Omit<DialogEntry, 'id'> | { kind: 'confirm'; opts: ConfirmOpts }

export interface ToastItem {
  id: number
  message: string
  type: 'info' | 'error'
  action?: { label: string; run: () => void }
}

export interface DrawerState {
  type: 'folder'
  id: string
}

interface UiState {
  theme: ThemeMode
  unit: RateUnit
  /** null = 跟随窗口宽度（≤1024 自动折叠） */
  sidebarCollapsed: boolean | null
  notificationsOpen: boolean
  /** 已读通知的键：`${场景}:${通知键}` */
  readKeys: string[]
  toast: ToastItem | null
  drawer: DrawerState | null
  dialogs: DialogEntry[]
  reviewOpen: boolean
  folderView: ViewMode
  deviceView: ViewMode
  folderFilter: FolderFilter
  folderSort: FolderSort
  folderListPage: number
  folderListSize: number
  deviceFilter: DeviceFilter
  folderFileView: ViewMode
  /** 从列表进入二级视图时的滚动位置，返回时恢复 */
  listReturnTop: number
}

const initial: UiState = {
  theme: typeof localStorage !== 'undefined' && localStorage.getItem('syncthing.theme') === 'dark' ? 'dark' : 'light',
  unit: 'binary',
  sidebarCollapsed: null,
  notificationsOpen: false,
  readKeys: [],
  toast: null,
  drawer: null,
  dialogs: [],
  reviewOpen: false,
  folderView: 'grid',
  deviceView: 'list',
  folderFilter: 'all',
  folderSort: 'name',
  folderListPage: 1,
  folderListSize: 5,
  deviceFilter: 'all',
  folderFileView: 'list',
  listReturnTop: 0,
}

export const useUiStore = create<UiState>(() => initial)

export const setUi = (patch: Partial<UiState>) => useUiStore.setState(patch)
export const getUi = () => useUiStore.getState()

/* ---------------- 对话框栈（后打开的叠在上面） ---------------- */

let dialogSeq = 0

type DialogWithoutId = DistributiveOmit<DialogEntry, 'id'>
export function pushDialog(init: DialogWithoutId): number {
  const id = ++dialogSeq
  useUiStore.setState((s) => ({ dialogs: [...s.dialogs, { ...init, id } as DialogEntry] }))
  return id
}

/** 确认框 */
export function confirm(opts: ConfirmOpts) {
  return pushDialog({ kind: 'confirm', opts })
}

/** 关闭指定对话框；不传则关闭最上层 */
export function closeDialog(id?: number) {
  useUiStore.setState((s) => {
    if (s.dialogs.length === 0) return {}
    const target = id ?? s.dialogs[s.dialogs.length - 1].id
    return { dialogs: s.dialogs.filter((d) => d.id !== target) }
  })
}

export function closeAllDialogs() {
  useUiStore.setState({ dialogs: [] })
}

export function useDialogs() {
  return useUiStore((s) => s.dialogs)
}

/* ---------------- 抽屉 ---------------- */

export function openFolderDrawer(id: string) {
  useUiStore.setState({ drawer: { type: 'folder', id } })
}

export function closeDrawer() {
  useUiStore.setState({ drawer: null })
}

/* ---------------- Toast ---------------- */

let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | undefined

export function toast(message: string, action?: ToastItem['action'], type: ToastItem['type'] = 'info') {
  const item: ToastItem = { id: ++toastSeq, message, action, type }
  useUiStore.setState({ toast: item })
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    useUiStore.setState((s) => (s.toast?.id === item.id ? { toast: null } : {}))
  }, action ? 5000 : type === 'error' ? 4200 : 2600)
}

export function dismissToast() {
  clearTimeout(toastTimer)
  useUiStore.setState({ toast: null })
}

/* ---------------- 其它 ---------------- */

export function toggleUnit() {
  useUiStore.setState((s) => ({ unit: s.unit === 'binary' ? 'metric' : 'binary' }))
}

/** 切换主题，并写回「设置 → 界面 → 主题」 */
export function setTheme(mode: ThemeMode) {
  localStorage.setItem('syncthing.theme', mode)
  useUiStore.setState({ theme: mode })
  mutate((s) => {
    s.data.settings.theme = mode
  })
}

export function toggleTheme() {
  setTheme(getUi().theme === 'dark' ? 'light' : 'dark')
}

export function toggleSidebar() {
  const next = !isSidebarCollapsed()
  useUiStore.setState({ sidebarCollapsed: next, notificationsOpen: false })
}

/** 当前是否处于折叠态：有偏好用偏好，否则跟随窗口宽度 */
export function isSidebarCollapsed(): boolean {
  const pref = getUi().sidebarCollapsed
  if (pref !== null) return pref
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 1024px)').matches
}

/** 切换场景时复位界面状态（评审面板的开关保留） */
export function resetUiForScenario() {
  useUiStore.setState({ ...initial, reviewOpen: getUi().reviewOpen })
}

// 仓库是全局单例：模块被热更新替换后，已挂载的组件仍订阅着旧实例。所以自己接住更新并整页刷新
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    window.location.reload()
  })
}
