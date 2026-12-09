/* 已同步文件浏览器：搜索、共享状态筛选、类型、排序、列表 / 网格、行内详情与分页（照原型 renderSyncedPane） */
import { Fragment, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { deviceName } from '@/store/app'
import { pushDialog, setUi, useUiStore, type ViewMode } from '@/store/ui'
import { fmtBytes, fmtTime, MY_DEVICE_ID } from '@/lib/format'
import { FileGlyph, fileKind, FILE_TYPE_NAMES, Icon, type FileKind } from '@/components/shared/icons'
import { Dot } from '@/components/shared/Status'
import { IconButton, Seg } from '@/components/shared/primitives'
import { EmptyState } from '@/components/shared/layout'
import { PillTabs } from '@/components/shared/tabs'
import { SimpleSelect } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { FileEntry, Folder } from '@/lib/types'

export type FileSortKey = 'name' | 'size' | 'time'
export type FileShare = 'ready' | 'pending' | 'unshared'

interface FileRow {
  file: FileEntry
  index: number
  name: string
  directory: string
  kind: FileKind
  peers: string[]
  missing: string[]
  share: FileShare
}

const PER_PAGE = 25

/* 表头与行的栅格列：照原型 --file-columns，随容器宽度收窄（@container 查询） */
const GRID_COLS =
  'grid grid-cols-[minmax(0,2.25fr)_minmax(0,0.85fr)_minmax(68px,0.7fr)_minmax(0,1fr)_minmax(104px,0.95fr)_36px] items-center gap-3 px-3 ' +
  '@max-[42rem]:grid-cols-[minmax(0,2.15fr)_minmax(64px,0.75fr)_minmax(72px,0.8fr)_minmax(104px,0.95fr)_36px] ' +
  '@max-[32rem]:grid-cols-[minmax(0,1fr)_minmax(64px,0.36fr)_36px] @max-[32rem]:gap-2 @max-[32rem]:px-2'

const FILE_GLYPH_TONE: Record<FileKind, string> = {
  image: 'bg-ok-soft text-ok',
  sheet: 'bg-ok-soft text-ok',
  design: 'bg-ok-soft text-ok',
  video: 'bg-accent text-accent-foreground',
  audio: 'bg-accent text-accent-foreground',
  code: 'bg-accent text-accent-foreground',
  pdf: 'bg-destructive-soft text-destructive',
  archive: 'bg-warn-soft text-warn',
  doc: 'bg-surface-3 text-foreground-2',
  text: 'bg-surface-3 text-foreground-2',
  file: 'bg-surface-3 text-foreground-2',
}

const SHARE_DOT: Record<FileShare, string> = {
  ready: 'text-ok',
  pending: 'text-warn',
  unshared: 'text-muted-foreground',
}

const SHARE_NAMES: Record<FileShare, string> = { ready: '已齐全', pending: '待接收', unshared: '未共享' }

const COMPARATORS: Record<FileSortKey, (a: FileRow, b: FileRow) => number> = {
  name: (a, b) => a.file.path.localeCompare(b.file.path, 'zh'),
  size: (a, b) => b.file.size - a.file.size,
  time: (a, b) => new Date(b.file.at).getTime() - new Date(a.file.at).getTime(),
}

const SORT_CHOICES: { value: FileSortKey; label: string }[] = [
  { value: 'name', label: '按名称' },
  { value: 'size', label: '大小从大到小' },
  { value: 'time', label: '最近修改' },
]

export interface SyncedFilesPaneProps {
  folder: Folder
  search: string
  onSearch: (v: string) => void
  status: 'all' | 'ready' | 'pending'
  onStatus: (v: 'all' | 'ready' | 'pending') => void
  kind: string
  onKind: (v: string) => void
  sort: FileSortKey
  onSort: (v: FileSortKey) => void
  page: number
  onPage: (v: number) => void
}

export function SyncedFilesPane({ folder, search, onSearch, status, onStatus, kind, onKind, sort, onSort, page, onPage }: SyncedFilesPaneProps) {
  const view = useUiStore((s) => s.folderFileView)
  const openDetail = (path: string) => pushDialog({ kind: 'file-detail', folderId: folder.id, path })

  const rows = useMemo<FileRow[]>(
    () =>
      (folder.files ?? []).map((file, index) => {
        const boundary = file.path.lastIndexOf('/')
        const name = file.path.slice(boundary + 1)
        const peers = (file.devices ?? []).filter((id) => id && id !== MY_DEVICE_ID)
        const missing = (file.missingOn ?? []).filter((id) => peers.includes(id))
        return {
          file,
          index,
          name,
          directory: boundary >= 0 ? file.path.slice(0, boundary) : '',
          kind: fileKind(name),
          peers,
          missing,
          share: !peers.length ? 'unshared' : missing.length ? 'pending' : 'ready',
        }
      }),
    [folder.files],
  )

  const query = search.trim().toLowerCase()
  const eligible = rows.filter((r) => (!query || r.file.path.toLowerCase().includes(query)) && (kind === 'all' || r.kind === kind))
  const counts = eligible.reduce(
    (sum, r) => {
      sum[r.share]++
      return sum
    },
    { ready: 0, pending: 0, unshared: 0 },
  )
  const list = eligible.filter((r) => status === 'all' || r.share === status).sort(COMPARATORS[sort])
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE))
  const safePage = Math.min(pages, Math.max(1, page))
  const start = (safePage - 1) * PER_PAGE
  const pageRows = list.slice(start, start + PER_PAGE)
  const grid = view === 'grid'

  const typeOptions: { value: string; label: string }[] = [
    { value: 'all', label: '类型：全部' },
    ...[...new Set(rows.map((r) => r.kind))].map((k) => ({ value: k as string, label: `类型：${FILE_TYPE_NAMES[k]}` })),
  ]

  const filterTabs = [
    { value: 'all' as const, label: '全部', count: eligible.length },
    { value: 'ready' as const, label: '已齐全', count: counts.ready },
    { value: 'pending' as const, label: '待接收', count: counts.pending },
  ]

  return (
    <section
      aria-label="文件列表"
      className={cn(
        '@container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-lg',
        grid ? '' : 'border border-border bg-surface p-5 max-md:p-3',
      )}
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="grid gap-1">
          <h3 className="text-base">文件列表</h3>
          <span role="status" className="text-xs text-muted-foreground tabular">
            {list.length === rows.length ? `共 ${rows.length} 个文件` : `${list.length} 个结果 · 共 ${rows.length} 个文件`}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 @max-[42rem]:grow @max-[42rem]:basis-full">
          <PillTabs value={status} onChange={onStatus} tabs={filterTabs} label="按共享状态筛选" className="max-w-full flex-wrap justify-start" />
          <div className="relative flex min-w-0 grow basis-48">
            <span className="pointer-events-none absolute top-1/2 left-3 flex -translate-y-1/2 text-muted-foreground">
              <Icon name="search" className="size-4" />
            </span>
            <Input
              type="search"
              placeholder="搜索文件"
              aria-label="按名称或路径搜索文件"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              className="pl-8 text-[13px]"
            />
          </div>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <SimpleSelect value={kind} onValueChange={onKind} options={typeOptions} label="文件类型" triggerClassName="w-[124px]" />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <SimpleSelect
            value={sort}
            onValueChange={(v) => onSort(v as FileSortKey)}
            options={SORT_CHOICES}
            label="排序"
            align="end"
            triggerClassName="w-[144px]"
          />
          <Seg<ViewMode>
            value={view}
            onChange={(v) => setUi({ folderFileView: v })}
            options={[
              { value: 'list', label: '列表', icon: 'list' },
              { value: 'grid', label: '网格', icon: 'grid' },
            ]}
            label="文件视图"
            compact
            buttonClassName="h-[34px] w-9 px-0"
          />
        </div>
      </div>
      <div role="region" aria-label="文件浏览结果" tabIndex={-1} className="min-w-0">
        {pageRows.length === 0 ? (
          rows.length ? (
            <EmptyState size="sm" icon="search" title="没有匹配的文件" />
          ) : (
            <EmptyState size="sm" icon="folder" title="暂无文件" />
          )
        ) : grid ? (
          <FileGrid rows={pageRows} onOpen={openDetail} />
        ) : (
          <FileTable rows={pageRows} sort={sort} onSort={onSort} onOpen={openDetail} />
        )}
      </div>
      {pageRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 @max-[32rem]:px-2">
          <span className="text-xs text-muted-foreground tabular">
            第 {start + 1}–{start + pageRows.length} 项，共 {list.length} 项
          </span>
          {pages > 1 && (
            <nav aria-label="文件分页" className="ms-auto flex items-center gap-2 text-xs text-foreground-2">
              <Button variant="secondary" size="sm" disabled={safePage <= 1} onClick={() => onPage(safePage - 1)}>
                上一页
              </Button>
              <span className="tabular">
                {safePage} / {pages}
              </span>
              <Button variant="secondary" size="sm" disabled={safePage >= pages} onClick={() => onPage(safePage + 1)}>
                下一页
              </Button>
            </nav>
          )}
        </div>
      )}
    </section>
  )
}

/* ---------------- 列表视图 ---------------- */

function SortHead({
  label,
  colKey,
  sort,
  onSort,
  className,
}: {
  label: string
  colKey: FileSortKey
  sort: FileSortKey
  onSort: (v: FileSortKey) => void
  className?: string
}) {
  const active = sort === colKey
  return (
    <div
      role="columnheader"
      aria-sort={active ? (colKey === 'name' ? 'ascending' : 'descending') : undefined}
      className={cn(active && 'text-foreground', className)}
    >
      <button
        type="button"
        onClick={() => onSort(colKey)}
        className="inline-flex min-h-8 items-center gap-1 border-0 bg-none p-0 text-[inherit] whitespace-nowrap outline-none hover:bg-surface-2 hover:text-foreground"
      >
        {label}
        {active && <Icon name="arrowUp" className={cn('size-3', colKey !== 'name' && 'rotate-180')} />}
      </button>
    </div>
  )
}

function FileTable({ rows, sort, onSort, onOpen }: { rows: FileRow[]; sort: FileSortKey; onSort: (v: FileSortKey) => void; onOpen: (path: string) => void }) {
  const [expandedPath, setExpandedPath] = useState<Set<string>>(() => new Set())
  const toggle = (path: string) =>
    setExpandedPath((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  return (
    <div role="table" aria-label="已同步的文件">
      <div role="row" className={cn(GRID_COLS, 'min-h-9 rounded-md bg-surface-2 text-xs font-medium text-muted-foreground')}>
        <SortHead label="文件名" colKey="name" sort={sort} onSort={onSort} />
        <div role="columnheader" className="@max-[42rem]:hidden">
          类型
        </div>
        <SortHead label="大小" colKey="size" sort={sort} onSort={onSort} className="text-right" />
        <div role="columnheader">共享状态</div>
        <SortHead label="修改时间" colKey="time" sort={sort} onSort={onSort} />
        <span role="columnheader" className="sr-only">
          详情
        </span>
      </div>
      {rows.map((row) => {
        const expanded = expandedPath.has(row.file.path)
        const detailId = `synced-file-detail-${row.index}`
        const fields: [string, string][] = [
          ['路径', row.file.path],
          ['类型', FILE_TYPE_NAMES[row.kind]],
          ['大小', fmtBytes(row.file.size)],
          ['修改时间', fmtTime(row.file.at)],
          ['最后修改者', row.file.by || '—'],
          ['共享给', row.peers.map(deviceName).join('、') || '—'],
          [
            '共享状态',
            row.missing.length
              ? `待接收：${row.missing.map(deviceName).join('、')}`
              : row.share === 'ready'
                ? '所有设备都有'
                : '未共享',
          ],
        ]
        return (
          <Fragment key={row.file.path}>
            <div
              role="row"
              onClick={(e) => {
                if (e.target instanceof HTMLElement && e.target.closest('button')) return
                if (window.getSelection()?.type === 'Range') return
                onOpen(row.file.path)
              }}
              className={cn(GRID_COLS, 'min-h-14 cursor-pointer border-b border-border-soft py-2 text-[13px]', expanded && 'bg-surface-2')}
            >
              <div role="cell" className="flex min-w-0 items-center gap-3 @max-[32rem]:gap-2">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-md', FILE_GLYPH_TONE[row.kind])}>
                  <FileGlyph name={row.name} kind={row.kind} className="size-[18px]" />
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="truncate text-sm leading-[1.3] font-semibold text-foreground">{row.name}</span>
                  {row.directory && <span className="truncate text-xs text-muted-foreground">{row.directory}</span>}
                </span>
              </div>
              <span role="cell" className="@max-[42rem]:hidden">
                <span className="inline-flex max-w-full rounded-sm border border-border-soft bg-surface-2 px-2 text-xs whitespace-nowrap text-foreground-2">
                  {FILE_TYPE_NAMES[row.kind]}
                </span>
              </span>
              <span role="cell" className="justify-self-stretch text-right whitespace-nowrap text-foreground-2 tabular @max-[32rem]:hidden">
                {fmtBytes(row.file.size)}
              </span>
              <span role="cell">
                <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-foreground-2">
                  <Dot className={SHARE_DOT[row.share]} />
                  {SHARE_NAMES[row.share]}
                </span>
              </span>
              <span role="cell" className="text-muted-foreground whitespace-nowrap tabular @max-[32rem]:hidden">
                {fmtTime(row.file.at)}
              </span>
              <span role="cell" className="justify-self-end">
                <IconButton
                  label={expanded ? `收起 ${row.name} 的详情` : `查看 ${row.name} 的详情`}
                  title="文件详情"
                  // 原型 .file-row-open 占满 36px 的操作列
                  className="size-9"
                  aria-expanded={expanded}
                  aria-controls={detailId}
                  onClick={() => toggle(row.file.path)}
                >
                  <Icon name="chev" className={cn('size-4 transition-transform duration-150', expanded && 'rotate-90')} />
                </IconButton>
              </span>
            </div>
            {expanded && (
              <div role="row" id={detailId}>
                <div role="cell" aria-colspan={6}>
                  <dl className="grid gap-x-4 gap-y-3 border-b border-border-soft bg-surface-2 p-3 text-[13px] [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
                    {fields.map(([key, value]) => (
                      <div key={key} className={cn('grid min-w-0 gap-1', key === '路径' && 'col-span-full')}>
                        <dt className="text-xs text-muted-foreground">{key}</dt>
                        <dd className={cn('m-0 wrap-anywhere', key === '路径' && 'mono')}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            )}
          </Fragment>
        )
      })}
    </div>
  )
}

/* ---------------- 网格视图 ---------------- */

function FileGrid({ rows, onOpen }: { rows: FileRow[]; onOpen: (path: string) => void }) {
  return (
    <div role="grid" className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(136px,1fr))] max-md:[grid-template-columns:repeat(auto-fill,minmax(110px,1fr))]">
      {rows.map((row) => {
        const missing = (row.file.missingOn ?? []).filter((id) => id && id !== MY_DEVICE_ID)
        return (
          <button
            key={row.file.path}
            type="button"
            role="gridcell"
            title={row.file.path}
            onClick={() => onOpen(row.file.path)}
            className="flex min-h-[150px] max-md:min-h-[140px] max-md:px-2 max-md:py-3 flex-col items-center gap-2 rounded-lg border border-border bg-surface px-3 py-4 text-center transition-all outline-none select-none hover:border-primary hover:shadow-hover active:translate-y-px"
          >
            <span className="mb-1 flex size-11 max-md:size-9 items-center justify-center rounded-md bg-accent text-primary">
              <FileGlyph name={row.name} kind={row.kind} className="size-6 max-md:size-5" />
            </span>
            <span className="line-clamp-2 max-w-full text-[13px] leading-[1.35] font-medium break-all text-foreground">{row.name}</span>
            <span className="text-2xs text-muted-foreground tabular">{fmtBytes(row.file.size)}</span>
            <span className={cn('mt-auto text-2xs', missing.length ? 'text-warn' : 'text-muted-foreground')}>
              {missing.length ? `${deviceName(missing[0])}还没有` : '所有设备都有'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
