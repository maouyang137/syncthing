/* 文件夹二级视图的标签定义、计数与默认标签（照原型 FOLDER_TABS / folderTabCount / defaultFolderTab） */
import type { FolderTab } from '@/store/ui'
import type { Folder } from '@/lib/types'

export const FOLDER_TABS: { key: FolderTab; label: string }[] = [
  { key: 'synced', label: '已同步' },
  { key: 'needed', label: '未同步' },
  { key: 'failed', label: '失败的项目' },
  { key: 'local', label: '本地更改' },
  { key: 'history', label: '历史版本' },
]

export function folderTabCount(f: Folder | undefined, tab: FolderTab): number {
  if (!f) return 0
  if (tab === 'synced') return f.local.files || (f.files ?? []).length
  if (tab === 'needed') return f.need.items || (f.needed ?? []).length
  if (tab === 'failed') return f.failed || 0
  if (tab === 'local') return f.state === 'localadditions' ? f.localChanged.items : 0
  if (tab === 'history') return (f.history ?? []).reduce((a, h) => a + h.versions.length, 0)
  return 0
}

/** 进入二级视图时的默认标签：有待处理内容时直接落在对应标签 */
export function defaultFolderTab(f: Folder | undefined): FolderTab {
  if (folderTabCount(f, 'needed')) return 'needed'
  if (folderTabCount(f, 'failed')) return 'failed'
  if (folderTabCount(f, 'local')) return 'local'
  return 'synced'
}
