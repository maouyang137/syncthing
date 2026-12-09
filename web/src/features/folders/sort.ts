/* 文件夹列表的筛选、排序与分页定位（本机页与「添加文件夹」后的定位共用） */
import { getData } from '@/store/app'
import { getUi, useUiStore, type FolderFilter, type FolderSort } from '@/store/ui'
import type { Folder } from '@/lib/types'
import { ISSUE_STATES } from '@/lib/status'

export function filterFolders(folders: Folder[], filter: FolderFilter): Folder[] {
  if (filter === 'issues') return folders.filter((f) => ISSUE_STATES.includes(f.state))
  if (filter === 'paused') return folders.filter((f) => f.paused)
  if (filter === 'syncing') return folders.filter((f) => f.state === 'syncing' || f.state === 'scanning' || f.state === 'preparing')
  return folders
}

/** 「按状态」排序的优先级：越靠前越需要留意 */
const STATE_RANK: Partial<Record<Folder['state'], number>> = {
  error: 0,
  stopped: 0,
  faileditems: 1,
  outofsync: 2,
  unexpecteditems: 2,
  localadditions: 2,
  syncing: 3,
  scanning: 3,
  preparing: 3,
  paused: 4,
  unknown: 4,
  synced: 5,
}

const byLabel = (a: Folder, b: Folder) => (a.label || a.id).localeCompare(b.label || b.id, 'zh')

const COMPARATORS: Record<FolderSort, (a: Folder, b: Folder) => number> = {
  name: byLabel,
  size: (a, b) => b.local.bytes - a.local.bytes,
  state: (a, b) => (STATE_RANK[a.state] ?? 4) - (STATE_RANK[b.state] ?? 4) || byLabel(a, b),
  recent: (a, b) => new Date(b.lastScan).getTime() - new Date(a.lastScan).getTime(),
}

export function sortFolders(list: Folder[], sort: FolderSort): Folder[] {
  return [...list].sort(COMPARATORS[sort] ?? byLabel)
}

/** 当前筛选 + 排序下的完整列表 */
export function sortedFolders(): Folder[] {
  const { folderFilter, folderSort } = getUi()
  return sortFolders(filterFolders(getData().folders, folderFilter), folderSort)
}

/** 新增 / 保存文件夹后，把列表翻到它所在的那一页 */
export function revealFolderInList(id: string) {
  const index = sortedFolders().findIndex((f) => f.id === id)
  if (index >= 0) {
    const { folderListSize } = getUi()
    useUiStore.setState({ folderListPage: Math.floor(index / folderListSize) + 1 })
  }
}
