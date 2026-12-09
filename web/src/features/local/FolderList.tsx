/* 文件夹列表：工具条（筛选 / 排序 / 视图 / 全部重新扫描）+ 列表或网格 + 分页 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { folderShares, useAppStore, useSystem } from '@/store/app'
import { pushDialog, setUi, useUiStore, type FolderFilter, type FolderSort } from '@/store/ui'
import { FOLDER_TYPES } from '@/lib/labels'
import { fmtBytes, fmtTime, relTime } from '@/lib/format'
import { folderStateWord, type WordTone } from '@/lib/status'
import type { Folder } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Dot } from '@/components/shared/Status'
import { FolderGlyph, Icon } from '@/components/shared/icons'
import { IconButton, Seg } from '@/components/shared/primitives'
import { IconSelect, type SelectOption } from '@/components/shared/select'
import { SimpleSelect } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { filterFolders, sortFolders } from '@/features/folders/sort'
import { rescanAllFolders } from '@/features/folders/actions'

const PAGE_SIZES = [5, 10, 25, 50]
const FILTERS: SelectOption<FolderFilter>[] = [
  { value: 'all', label: '全部' },
  { value: 'issues', label: '需处理' },
  { value: 'syncing', label: '同步中' },
  { value: 'paused', label: '已暂停' },
]
const SORTS: SelectOption<FolderSort>[] = [
  { value: 'name', label: '名称' },
  { value: 'state', label: '状态' },
  { value: 'size', label: '大小' },
  { value: 'recent', label: '最近扫描' },
]
const WORD_COLOR: Record<WordTone, string> = {
  ok: 'text-ok',
  info: 'text-primary',
  warn: 'text-warn',
  danger: 'text-destructive',
  paused: 'text-muted-foreground',
}
/* 列：勾选 / 文件名 / 共享给 / 状态 / 最近更改；中宽度起隐藏「最近更改」，窄屏再隐藏「共享给」 */
const COLUMNS =
  'grid grid-cols-[28px_minmax(0,2.4fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-4 max-lg:grid-cols-[24px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] max-md:grid-cols-[24px_minmax(0,2fr)_minmax(0,1fr)]'

/** 只有点在行本身（而非其中的勾选框等控件）上才打开 */
function hitsRow(target: EventTarget, row: HTMLElement) {
  if (!(target instanceof Element)) return false
  const control = target.closest('button, [role=button], a, input')
  return !control || control === row
}

function sharesText(f: Folder) {
  const shares = folderShares(f)
  if (!shares.length) return '非共享'
  const names = shares.slice(0, 2).map((x) => x.name).join('、')
  return shares.length > 2 ? `${names} 等 ${shares.length} 台` : names
}

export function FolderList() {
  const s = useSystem()
  const navigate = useNavigate()
  const loading = useAppStore((st) => st.loading) === 'list'
  const view = useUiStore((st) => st.folderView)
  const filter = useUiStore((st) => st.folderFilter)
  const sort = useUiStore((st) => st.folderSort)
  const page = useUiStore((st) => st.folderListPage)
  const size = useUiStore((st) => st.folderListSize)
  const [selected, setSelected] = useState<string[]>([])

  const list = useMemo(() => sortFolders(filterFolders(s.folders, filter), sort), [s.folders, filter, sort])
  const total = list.reduce((a, f) => a + f.local.bytes, 0)
  const pages = Math.max(1, Math.ceil(list.length / size))
  const current = Math.max(1, Math.min(page, pages))
  const start = (current - 1) * size
  const rows = list.slice(start, start + size)

  const resultsRef = useRef<HTMLDivElement>(null)
  const pagerRef = useRef<HTMLElement>(null)
  // 翻页后：结果区被顶出可视区就滚回去；翻页按钮失效时把焦点挪到仍可用的那个
  const afterPage = useRef<{ moved: boolean; trigger: HTMLButtonElement | null }>({ moved: false, trigger: null })

  useEffect(() => {
    if (page !== current) setUi({ folderListPage: current })
  }, [page, current])

  useEffect(() => {
    const pending = afterPage.current
    if (!pending.moved) return
    pending.moved = false
    const main = document.querySelector<HTMLElement>('main.main-area')
    const results = resultsRef.current
    if (!main || !results) return
    const offset = results.getBoundingClientRect().top - main.getBoundingClientRect().top
    if (offset < 0) {
      main.scrollTop += offset - 8
      results.focus({ preventScroll: true })
    } else if (pending.trigger?.disabled) {
      const enabled = pagerRef.current?.querySelector<HTMLElement>('button:not(:disabled)')
      ;(enabled ?? results).focus({ preventScroll: true })
    }
  }, [page, size])

  const showPage = (next: number, trigger?: HTMLButtonElement | null) => {
    afterPage.current = { moved: true, trigger: trigger ?? null }
    setUi({ folderListPage: next })
  }

  const checkedRows = rows.filter((f) => selected.includes(f.id))
  const allChecked = checkedRows.length > 0 && checkedRows.length === rows.length
  const toggleRow = (id: string, on: boolean) => setSelected((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)))
  const toggleAll = (on: boolean) => setSelected((prev) => (on ? [...new Set([...prev, ...rows.map((f) => f.id)])] : prev.filter((id) => !rows.some((f) => f.id === id))))

  const open = (f: Folder) => navigate(`/folder/${f.id}`)

  return (
    <>
      <div className="flex min-h-9 items-start gap-3 px-1">
        <div className="flex items-baseline gap-3 pt-2 text-sm">
          <b id="lb-count" className="font-semibold">{filter !== 'all' ? '筛选结果' : '已同步文件夹'}</b>
          <span id="lb-sub" className="text-xs text-muted-foreground">
            共 {list.length} 个{total ? `，${fmtBytes(total)}` : ''}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <IconSelect
            icon="filter"
            label="筛选"
            labelOnly="筛选"
            value={filter}
            onValueChange={(v) => {
              setUi({ folderFilter: v, folderListPage: 1 })
            }}
            options={FILTERS}
            side="top"
            align="end"
          />
          <IconSelect
            icon="sort"
            label="排序"
            labelOnly="排序"
            value={sort}
            onValueChange={(v) => {
              setUi({ folderSort: v, folderListPage: 1 })
            }}
            options={SORTS}
            side="top"
            align="end"
          />
          <Seg
            label="视图"
            compact
            className="ml-0.5"
            value={view}
            onChange={(v) => setUi({ folderView: v })}
            options={[
              { value: 'list', label: '列表', icon: 'list' },
              { value: 'grid', label: '网格', icon: 'grid' },
            ]}
          />
          <IconButton label="全部重新扫描" onClick={rescanAllFolders}>
            <Icon name="refresh" />
          </IconButton>
        </div>
      </div>

      <div>
        <div ref={resultsRef} id="folder-results" role="region" aria-labelledby="lb-count" tabIndex={-1} className="outline-none">
          {loading ? (
            <div className="skel">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-4">
                  <div className="k size-10" />
                  <div className="k flex-1" />
                  <div className="k w-30" />
                  <div className="k w-30" />
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            s.folders.length > 0 ? (
              <div role="status" className="flex flex-col items-center gap-3 px-6 py-8 text-center text-muted-foreground">
                <span className="flex size-12 items-center justify-center rounded-lg bg-surface-3 text-foreground-2">
                  <Icon name="folderOpen" className="size-6" />
                </span>
                <h3>没有符合条件的文件夹</h3>
              </div>
            ) : (
              <FoldersHero hasDevice={s.devices.length > 0} />
            )
          ) : view === 'grid' ? (
            <div role="list" className="grid grid-cols-[repeat(auto-fill,minmax(236px,1fr))] gap-4 max-md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] max-md:gap-3">
              {rows.map((f) => (
                <FolderTile key={f.id} f={f} onOpen={open} />
              ))}
            </div>
          ) : (
            <div role="list" className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
              <div className={cn('h-10 border-b border-border bg-surface-2 px-4 text-[13px] font-medium text-muted-foreground', COLUMNS)}>
                <span className="flex items-center justify-center">
                  <Checkbox
                    tabIndex={-1}
                    aria-label="全选"
                    checked={allChecked ? true : checkedRows.length ? 'indeterminate' : false}
                    onCheckedChange={(v) => toggleAll(v === true)}
                  />
                </span>
                <span>文件名</span>
                <span className="max-md:hidden">共享给</span>
                <span>状态</span>
                <span className="text-right max-lg:hidden">最近更改</span>
              </div>
              {rows.map((f) => {
                const w = folderStateWord(f)
                const name = f.label || f.id
                const picked = selected.includes(f.id)
                return (
                  <div
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    data-id={f.id}
                    aria-label={`${name}，${w.text}`}
                    data-selected={picked || undefined}
                    onClick={(e) => {
                      if (hitsRow(e.target, e.currentTarget)) open(f)
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                        e.preventDefault()
                        open(f)
                      }
                    }}
                    className={cn(
                      'group grid h-[52px] w-full cursor-pointer border-0 border-b border-border-soft px-4 text-left transition-colors outline-none hover:bg-surface-2 data-selected:bg-accent',
                      COLUMNS,
                    )}
                  >
                    <span className="flex items-center justify-center">
                      <Checkbox
                        tabIndex={-1}
                        aria-label={`选择 ${name}`}
                        checked={picked}
                        onCheckedChange={(v) => toggleRow(f.id, v === true)}
                      />
                    </span>
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={cn('size-8 flex-none text-primary', f.paused && 'opacity-40')}>
                        <FolderGlyph className="block size-8" />
                      </span>
                      <span className="flex min-w-0 flex-1 items-baseline gap-2">
                        <span className="max-w-[60%] flex-none truncate font-medium">{name}</span>
                        <span className="min-w-0 truncate text-xs text-muted-foreground">
                          来自：{FOLDER_TYPES[f.type]}
                          {f.group ? ` · ${f.group}` : ''}
                        </span>
                      </span>
                    </span>
                    <span className="truncate text-[13px] text-muted-foreground max-md:hidden">{sharesText(f)}</span>
                    <span className="truncate text-[13px] text-foreground-2">
                      <span className={cn('inline-flex items-center gap-1.5', WORD_COLOR[w.tone])}>
                        <Dot className="size-1.5" />
                        {w.text}
                      </span>
                    </span>
                    <span className="text-right text-[13px] text-muted-foreground tabular max-lg:hidden">
                      {f.lastChange ? relTime(f.lastChange.at) : fmtTime(f.lastScan)}
                      <span className="inline-flex opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
                        <Icon name="chev" />
                      </span>
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {list.length > 0 && !loading && (
          <nav ref={pagerRef} aria-label="文件夹分页" className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 py-2 text-[13px] text-muted-foreground">
            <span className="tabular" role="status">
              第 {start + 1 === start + rows.length ? start + 1 : `${start + 1}–${start + rows.length}`} 项，共 {list.length} 项
            </span>
            <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-2">
              <div className="inline-flex items-center gap-2 whitespace-nowrap">
                <span>每页</span>
                <SimpleSelect
                  label="每页文件夹数量"
                  value={String(size)}
                  onValueChange={(v) => {
                    setUi({ folderListSize: Number(v) })
                    showPage(1, null)
                  }}
                  options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} 个` }))}
                  side="top"
                  align="end"
                  triggerClassName="w-auto"
                />
              </div>
              <div className="inline-flex items-center gap-2 whitespace-nowrap">
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-8 px-0"
                  aria-label="上一页"
                  aria-controls="folder-results"
                  disabled={current <= 1}
                  onClick={(e) => showPage(current - 1, e.currentTarget)}
                >
                  <Icon name="chev" className="size-4 rotate-180" />
                </Button>
                <span className="tabular text-foreground-2">第 {current} / {pages} 页</span>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-8 px-0"
                  aria-label="下一页"
                  aria-controls="folder-results"
                  disabled={current >= pages}
                  onClick={(e) => showPage(current + 1, e.currentTarget)}
                >
                  <Icon name="chev" className="size-4" />
                </Button>
              </div>
            </div>
          </nav>
        )}
      </div>
    </>
  )
}

function FolderTile({ f, onOpen }: { f: Folder; onOpen: (f: Folder) => void }) {
  const w = folderStateWord(f)
  const name = f.label || f.id
  return (
    <div
      role="button"
      tabIndex={0}
      data-id={f.id}
      aria-label={`${name}，${w.text}`}
      onClick={() => onOpen(f)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(f)
        }
      }}
      className={cn(
        'flex cursor-pointer flex-col gap-2 rounded-lg border border-border bg-card p-4 text-left transition-[border-color,box-shadow] duration-150 ease-out-quart outline-none hover:border-primary hover:shadow-hover',
      )}
    >
      <span className={cn('size-12 text-primary', f.paused && 'opacity-40')}>
        <FolderGlyph className="block size-12" />
      </span>
      <span className="truncate font-medium">{name}</span>
      <span className="truncate text-xs text-muted-foreground">
        {FOLDER_TYPES[f.type]} · {fmtBytes(f.local.bytes)}
      </span>
      <span className={cn('text-xs', WORD_COLOR[w.tone])}>{w.text}</span>
    </div>
  )
}

/** 一个文件夹都没有时的空状态 */
function FoldersHero({ hasDevice }: { hasDevice: boolean }) {
  return (
    <div role="status" className="flex flex-col items-center gap-4 px-6 py-12 text-center text-muted-foreground">
      <span className="flex size-12 items-center justify-center rounded-lg bg-surface-3 text-foreground-2">
        <Icon name="folder" className="size-6" />
      </span>
      <h3>{hasDevice ? '尚无文件夹' : '开始使用 Syncthing'}</h3>
      {!hasDevice && <p className="max-w-[48ch]">显示 ID → 添加设备 → 添加文件夹。</p>}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={() => pushDialog({ kind: 'folder-form', folderId: null, options: {} })}>
          <Icon name="plus" />
          添加文件夹
        </Button>
        {!hasDevice && (
          <Button variant="secondary" onClick={() => pushDialog({ kind: 'device-form', deviceId: null, options: { firstSync: true } })}>
            <Icon name="devices" />
            添加远程设备
          </Button>
        )}
        <Button variant="secondary" onClick={() => pushDialog({ kind: 'show-id' })}>
          <Icon name="qr" />
          显示 ID
        </Button>
      </div>
    </div>
  )
}
