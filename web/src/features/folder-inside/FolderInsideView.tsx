/* 文件夹二级视图：面包屑、头部（图形 / 标题 / 副标题 / 动作）、内容标签与各面板（照原型 renderFolderInside） */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { folderShares, useFolder } from '@/store/app'
import { getUi, openFolderDrawer, pushDialog, type FolderTab } from '@/store/ui'
import { FOLDER_TYPES } from '@/lib/labels'
import { fmtBytes, fmtCount } from '@/lib/format'
import { folderStateWord, folderStatusMeta } from '@/lib/status'
import { FolderGlyph, Icon } from '@/components/shared/icons'
import { StatusTag } from '@/components/shared/Status'
import { UnderlineTabs } from '@/components/shared/tabs'
import { Button } from '@/components/ui/button'
import { pauseFolder, rescanFolder } from '@/features/folders/actions'
import { useIsLive } from '@/store/app'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { defaultFolderTab, FOLDER_TABS, folderTabCount } from './tabs'
import { SyncedFilesPane, type FileSortKey } from './SyncedFilesPane'
import { FailedPane, HistoryPane, LocalChangesPane, NeededPane } from './ItemPanes'
import type { Folder } from '@/lib/types'

const VERSION_NAMES = { trashcan: '回收站', simple: '简单', staggered: '阶段', external: '外部' } as const

function versioningText(f: Folder): string {
  const type = f.versioning?.type ?? 'none'
  return type === 'none' ? '无版本控制' : VERSION_NAMES[type] + '版本控制'
}

function shareText(f: Folder): string {
  const shares = folderShares(f)
  if (!shares.length) return '非共享'
  const names = shares
    .slice(0, 3)
    .map((x) => x.name)
    .join('、')
  return shares.length > 3 ? `共享给 ${names} 等 ${shares.length} 台` : `共享给 ${names}`
}

export function FolderInsideView({ folderId }: { folderId: string }) {
  const live = useIsLive()
  const navigate = useNavigate()
  const folder = useFolder(folderId)
  const [tab, setTab] = useState<FolderTab>(() => defaultFolderTab(folder))
  // 文件浏览器的筛选状态：切换标签时只重置页码（照原型，搜索 / 筛选 / 排序保留）
  const [fileSearch, setFileSearch] = useState('')
  const [fileStatus, setFileStatus] = useState<'all' | 'ready' | 'pending'>('all')
  const [fileKind, setFileKind] = useState('all')
  const [fileSort, setFileSort] = useState<FileSortKey>('name')
  const [filePage, setFilePage] = useState(1)

  // Esc 退出二级视图：对话框 / 抽屉 / 通知 / 评审面板都没开时才生效（照原型 Esc 的兜底顺序）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const ui = getUi()
      if (ui.dialogs.length > 0 || ui.drawer || ui.notificationsOpen || ui.reviewOpen) return
      navigate('/')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  if (!folder) return null
  const meta = folderStatusMeta(folder)
  const word = folderStateWord(folder)

  const changeTab = (next: string) => {
    setTab(next as FolderTab)
    setFilePage(1)
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <nav aria-label="面包屑" className="flex min-h-7 items-center gap-2 text-[13px] text-muted-foreground">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="border-0 bg-none p-0 font-[inherit] text-inherit outline-none hover:text-foreground hover:underline"
        >
          本机
        </button>
        <span className="text-border">/</span>
        <span className="font-medium text-foreground">{folder.label || folder.id}</span>
      </nav>

      <div className="flex flex-wrap items-center gap-4">
        <FolderGlyph className={cn('size-10 shrink-0 text-primary', folder.paused && 'opacity-40')} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="flex flex-wrap items-center gap-2 text-lg">
            <span>{folder.label || folder.id}</span>
            <StatusTag tone={meta.tone} dot>
              {word.text}
            </StatusTag>
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span>{FOLDER_TYPES[folder.type]}</span>
            <span>·</span>
            <span>{shareText(folder)}</span>
            <span>·</span>
            <span>{versioningText(folder)}</span>
            <span>·</span>
            <span>
              {fmtCount(folder.local.files)} 个文件 · {fmtBytes(folder.local.bytes)}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => rescanFolder(folder.id)}>
            <Icon name="refresh" />
            重新扫描
          </Button>
          {folder.paused ? (
            <Button variant="secondary" size="sm" onClick={() => pauseFolder(folder.id, false)}>
              <Icon name="play" />
              恢复
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => pauseFolder(folder.id, true)}>
              <Icon name="pause" />
              暂停
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => pushDialog({ kind: 'folder-form', folderId: folder.id, options: {} })}>
            <Icon name="edit" />
            编辑
          </Button>
          <Button size="sm" onClick={() => openFolderDrawer(folder.id)}>
            <Icon name="list" />
            详情
          </Button>
        </div>
      </div>

      <UnderlineTabs
        value={tab}
        onValueChange={changeTab}
        label="文件夹内容"
        tabs={FOLDER_TABS.map(({ key, label }) => {
          const count = folderTabCount(folder, key)
          return { value: key, label, count: live && key === 'history' ? undefined : count, alert: count > 0 && key !== 'synced' && key !== 'history' }
        })}
      />

      <div role="tabpanel" className="flex min-w-0 flex-col gap-3">
        {live ? <NativeFeature title="文件清单、项目明细与历史版本" /> : tab === 'synced' ? (
          <SyncedFilesPane
            folder={folder}
            search={fileSearch}
            onSearch={(v) => {
              setFileSearch(v)
              setFilePage(1)
            }}
            status={fileStatus}
            onStatus={(v) => {
              setFileStatus(v)
              setFilePage(1)
            }}
            kind={fileKind}
            onKind={(v) => {
              setFileKind(v)
              setFilePage(1)
            }}
            sort={fileSort}
            onSort={(v) => {
              setFileSort(v)
              setFilePage(1)
            }}
            page={filePage}
            onPage={setFilePage}
          />
        ) : tab === 'needed' ? (
          <NeededPane folder={folder} />
        ) : tab === 'failed' ? (
          <FailedPane folder={folder} />
        ) : tab === 'local' ? (
          <LocalChangesPane folder={folder} />
        ) : (
          <HistoryPane folder={folder} />
        )}
      </div>
    </div>
  )
}
