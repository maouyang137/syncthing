import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { folderShares, useAppStore, useSystem } from '@/store/app'
import { openFolderDrawer, pushDialog, setUi, useUiStore, type FolderFilter, type FolderSort } from '@/store/ui'
import { fmtBytes, fmtCount, fmtTime } from '@/lib/format'
import { folderStateWord } from '@/lib/status'
import type { Folder } from '@/lib/types'
import { FolderIllustration } from '@/components/shared/Illustrations'
import { Icon } from '@/components/shared/icons'
import { SearchField } from '@/components/shared/PageHeader'
import { Seg } from '@/components/shared/primitives'
import { SimpleSelect } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MenuIcon } from '@/components/ui/dropdown-menu'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { filterFolders, sortFolders } from '@/features/folders/sort'
import { pauseAllFolders, pauseFolder, rescanFolder, resumeAllFolders } from '@/features/folders/actions'

export function FolderList({ compact = false }: { compact?: boolean }) {
  const system = useSystem()
  const navigate = useNavigate()
  const { canWrite } = useServiceAccess()
  const loading = useAppStore((state) => state.loading) === 'list'
  const view = useUiStore((state) => state.folderView)
  const filter = useUiStore((state) => state.folderFilter)
  const sort = useUiStore((state) => state.folderSort)
  const page = useUiStore((state) => state.folderListPage)
  const size = useUiStore((state) => state.folderListSize)
  const [query, setQuery] = useState('')
  const list = useMemo(() => sortFolders(filterFolders(system.folders, compact ? 'all' : filter).filter((folder) => `${folder.label} ${folder.id} ${folder.path}`.toLocaleLowerCase().includes(compact ? '' : query.trim().toLocaleLowerCase())), compact ? 'name' : sort), [system.folders, compact, filter, sort, query])
  const pages = Math.max(1, Math.ceil(list.length / size))
  const current = Math.max(1, Math.min(page, pages))
  const rows = list.slice((current - 1) * size, current * size)
  const filters: { value: FolderFilter; label: string; count: number }[] = [
    { value: 'all', label: '全部', count: system.folders.length },
    { value: 'syncing', label: '同步中', count: filterFolders(system.folders, 'syncing').length },
    { value: 'paused', label: '已暂停', count: filterFolders(system.folders, 'paused').length },
    { value: 'issues', label: '需处理', count: filterFolders(system.folders, 'issues').length },
  ]
  if (compact) return <section className="overview-folder-section" aria-labelledby="folder-list-title">
    <div className="section-heading"><h2 id="folder-list-title">同步文件夹</h2><Button variant="ghost" disabled={!canWrite} onClick={() => navigate('/folders/new')}><Icon name="plus" />添加文件夹</Button></div>
    {loading ? <div className="skel"><div className="k" /><div className="k h-32" /></div> : rows.length ? <div className="overview-folder-table-wrap">
      <table className="overview-folder-table">
        <thead><tr><th scope="col">名称 / 路径</th><th scope="col">状态</th><th scope="col">共享对端设备</th><th scope="col">操作</th></tr></thead>
        <tbody>{list.slice(0, 2).map((folder) => {
          const word = folderStateWord(folder)
          const shares = folderShares(folder).map((device) => device.name).join('、')
          return <tr key={folder.id}>
            <td><button type="button" className="overview-folder-name" onClick={() => navigate(`/folder/${encodeURIComponent(folder.id)}`)}><Icon name="folder" /><span><strong>{folder.label || folder.id}</strong><small>{folder.path}</small></span></button></td>
            <td><div className={`overview-folder-state tone-${word.tone}`}><span>{word.text}</span>{folder.state === 'syncing' && !folder.paused && folder.progressKnown !== false && <div><progress max={100} value={folder.progress} /><small>{Math.round(folder.progress)}%</small></div>}</div></td>
            <td>{shares || '尚未共享'}</td>
            <td><div className="overview-folder-actions">
              <button type="button" disabled={!canWrite || folder.paused} onClick={() => rescanFolder(folder.id)}>重新扫描</button>
              <button type="button" disabled={!canWrite} onClick={() => pauseFolder(folder.id, !folder.paused)}>{folder.paused ? '恢复' : '暂停'}</button>
              <DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label={`${folder.label || folder.id}的更多操作`} disabled={!canWrite}><Icon name="more" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => navigate(`/folder/${encodeURIComponent(folder.id)}`)}><MenuIcon name="folderOpen" />打开文件夹</DropdownMenuItem><DropdownMenuItem onSelect={() => pushDialog({ kind: 'folder-form', folderId: folder.id, options: {} })}><MenuIcon name="edit" />编辑文件夹</DropdownMenuItem><DropdownMenuItem onSelect={() => openFolderDrawer(folder.id)}><MenuIcon name="info" />详细状态</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
            </div></td>
          </tr>
        })}</tbody>
      </table>
    </div> : <div className="overview-folder-empty"><p>尚未添加同步文件夹</p><Button disabled={!canWrite} onClick={() => navigate('/folders/new')}><Icon name="plus" />添加文件夹</Button></div>}
  </section>
  return <section className="folder-section" aria-labelledby="folder-list-title">
    <div className="folder-toolbar">
      <div><h2 id="folder-list-title">同步文件夹</h2><div className="filter-tabs" role="group" aria-label="文件夹筛选">{filters.filter((option) => option.value !== 'issues' || option.count > 0 || filter === 'issues').map((option) => <button type="button" key={option.value} aria-pressed={filter === option.value} onClick={() => setUi({ folderFilter: option.value, folderListPage: 1 })}>{option.label} <span>{option.count}</span></button>)}</div></div>
      <div className="list-tools">
        <SearchField value={query} onChange={(value) => { setQuery(value); setUi({ folderListPage: 1 }) }} placeholder="搜索文件夹" />
        <Seg label="文件夹视图" compact value={view} onChange={(value) => setUi({ folderView: value })} options={[{ value: 'grid', label: '网格', icon: 'grid' }, { value: 'list', label: '列表', icon: 'list' }]} />
        {!!system.folders.length && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="文件夹批量操作" disabled={!canWrite}><Icon name="more" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={pauseAllFolders}><MenuIcon name="pause" />暂停全部文件夹</DropdownMenuItem>
              <DropdownMenuItem onSelect={resumeAllFolders}><MenuIcon name="play" />恢复全部文件夹</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
    <div id="folder-results" role="region" aria-labelledby="folder-list-title" tabIndex={-1}>
      {loading ? <div className="skel"><div className="k h-32" /><div className="k" /></div> : rows.length ? <>
        <div className={view === 'grid' ? 'folder-grid' : 'folder-rows'} role="list">{rows.map((folder) => <FolderCard key={folder.id} folder={folder} list={view === 'list'} />)}</div>
      </> : <div className="empty-content" role="status"><FolderIllustration /><h3>{system.folders.length ? '没有符合条件的文件夹' : '开始同步你的文件'}</h3><p>{system.folders.length ? '尝试其他关键词或筛选条件。' : '添加本地文件夹，并选择要共享的设备。'}</p>{!system.folders.length && <Button disabled={!canWrite} onClick={() => navigate('/folders/new')}><Icon name="plus" />添加文件夹</Button>}</div>}
    </div>
    {list.length > 3 && <nav className="list-pagination" aria-label="文件夹分页"><span>共 {list.length} 个文件夹</span><SimpleSelect label="文件夹排序" value={sort} onValueChange={(value) => setUi({ folderSort: value as FolderSort })} options={[{ value: 'name', label: '按名称' }, { value: 'state', label: '按状态' }, { value: 'size', label: '按大小' }, { value: 'recent', label: '最近扫描' }]} /><SimpleSelect label="每页文件夹数量" value={String(size)} onValueChange={(value) => setUi({ folderListSize: Number(value), folderListPage: 1 })} options={[5, 10, 25, 50].map((count) => ({ value: String(count), label: `${count} 个 / 页` }))} /><Button variant="secondary" size="icon-sm" aria-label="上一页" disabled={current <= 1} onClick={() => setUi({ folderListPage: current - 1 })}><Icon name="chev" className="rotate-180" /></Button><span>{current} / {pages}</span><Button variant="secondary" size="icon-sm" aria-label="下一页" disabled={current >= pages} onClick={() => setUi({ folderListPage: current + 1 })}><Icon name="chev" /></Button></nav>}
  </section>
}

function FolderCard({ folder, list }: { folder: Folder; list: boolean }) {
  const navigate = useNavigate()
  const { offline, canWrite } = useServiceAccess()
  const word = folderStateWord(folder)
  const shares = folderShares(folder).map((device) => device.name).join('、')
  const open = () => navigate(`/folder/${encodeURIComponent(folder.id)}`)
  const progressing = folder.state === 'syncing' && !folder.paused && folder.progressKnown !== false
  return <article className={`folder-card ${list ? 'as-row' : ''}`} role="listitem" data-id={folder.id}>
    <button type="button" className="folder-preview" data-folder-open onClick={open} aria-label={`打开${folder.label || folder.id}`}><FolderIllustration /></button>
    <div className="folder-card-content"><div className="folder-card-title"><button type="button" onClick={open}>{folder.label || folder.id}</button><span className={`folder-state ${offline ? 'is-historical' : `tone-${word.tone}`}`}><Icon name={offline ? 'clock' : folder.paused ? 'pause' : folder.state === 'synced' ? 'check' : folder.state === 'syncing' ? 'refresh' : 'info'} />{offline ? '上次：' : ''}{word.text}</span></div>
      <p className="folder-path" title={folder.path}>{folder.path}</p><p>{fmtCount(folder.local.files)} 个文件 · {fmtBytes(folder.local.bytes)}</p>
      {progressing && <div className={`folder-progress ${offline ? 'is-historical' : ''}`}><progress max={100} value={folder.progress} aria-label={`${folder.label || folder.id}${offline ? '上次' : ''}同步进度`} /><span>{Math.round(folder.progress)}%</span></div>}
      <p className="folder-shares" title={shares}>{shares ? `共享给 ${shares}` : '尚未共享'}{list && <span className="last-scan"> · {fmtTime(folder.lastScan)}</span>}</p>
    </div>
    <div className="folder-card-actions">
      <button type="button" disabled={!canWrite || folder.paused} onClick={() => rescanFolder(folder.id)}><Icon name="search" />扫描</button>
      <button type="button" disabled={!canWrite} onClick={() => pauseFolder(folder.id, !folder.paused)}><Icon name={folder.paused ? 'play' : 'pause'} />{folder.paused ? '恢复' : '暂停'}</button>
      <DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label={`${folder.label || folder.id}的更多操作`} disabled={!canWrite}><Icon name="more" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={open}><MenuIcon name="folderOpen" />打开文件夹</DropdownMenuItem><DropdownMenuItem onSelect={() => pushDialog({ kind: 'folder-form', folderId: folder.id, options: {} })}><MenuIcon name="edit" />编辑文件夹</DropdownMenuItem><DropdownMenuItem onSelect={() => openFolderDrawer(folder.id)}><MenuIcon name="info" />详细状态</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    </div>
  </article>
}
