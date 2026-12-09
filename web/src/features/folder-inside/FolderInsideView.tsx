import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { folderShares, mutate, useDevices, useFolder, useIsLive } from '@/store/app'
import { openFolderDrawer, pushDialog } from '@/store/ui'
import { FOLDER_TYPES } from '@/lib/labels'
import { fmtBytes, fmtCount, fmtTime } from '@/lib/format'
import { folderStateWord, isDeviceOnline } from '@/lib/status'
import { copyText } from '@/lib/clipboard'
import { DeviceIllustration, FolderIllustration } from '@/components/shared/Illustrations'
import { Icon } from '@/components/shared/icons'
import { UnderlineTabs } from '@/components/shared/tabs'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { pauseFolder, rescanFolder } from '@/features/folders/actions'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { loadFolderIgnores, runServiceAction } from '@/services/runtime'
import { folderQuery } from '@/services/api'

const VERSION_NAMES = { none: '未启用', trashcan: '回收站版本控制', simple: '简单版本控制', staggered: '阶段版本控制', external: '外部版本控制' }

export function FolderInsideView({ folderId }: { folderId: string }) {
  const live = useIsLive()
  const navigate = useNavigate()
  const folder = useFolder(folderId)
  const devices = useDevices()
  const { offline, canWrite } = useServiceAccess()
  const [tab, setTab] = useState('overview')
  const [ignores, setIgnores] = useState('')
  const [original, setOriginal] = useState<string | null>(null)
  const [loadingIgnores, setLoadingIgnores] = useState(false)
  const readingIgnores = useRef(false)
  const [error, setError] = useState('')
  if (!folder) return null
  const word = folderStateWord(folder)
  const shares = folderShares(folder)
  const edit = () => pushDialog({ kind: 'folder-form', folderId, options: {} })
  const sharedDevices = shares.map((share) => ({ share, device: devices.find((item) => item.id === share.id) }))
  const ignoresChanged = original !== null && ignores !== original
  const loadIgnores = async () => {
    if (!folder || offline || readingIgnores.current) return
    readingIgnores.current = true
    setError('')
    setLoadingIgnores(true)
    try {
      const lines = live ? await loadFolderIgnores(folderId) : folder.ignoreLines
      setIgnores(lines)
      setOriginal(lines)
    } catch (reason) {
      setOriginal(null)
      setError(reason instanceof Error ? reason.message : '无法读取忽略规则')
    } finally {
      readingIgnores.current = false
      setLoadingIgnores(false)
    }
  }
  const saveIgnores = async () => {
    if (!canWrite || loadingIgnores || !ignoresChanged) return
    setError('')
    setLoadingIgnores(true)
    try {
      const saved = !live || await runServiceAction('忽略规则已保存', (client) => client.post('/rest/db/ignores' + folderQuery(folderId), { ignore: ignores.split('\n') }))
      if (!saved) { setError('忽略规则未能保存，请检查连接后重试'); return }
      mutate((state) => { const current = state.data.folders.find((item) => item.id === folderId); if (current) current.ignoreLines = ignores })
      setOriginal(ignores)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '忽略规则未能保存，请检查连接后重试')
    } finally {
      setLoadingIgnores(false)
    }
  }
  return <div className="detail-page folder-detail">
    <nav aria-label="面包屑" className="breadcrumbs"><button onClick={() => navigate(live ? '/folders' : '/')}>{live ? '文件夹' : '本机'}</button><span>/</span><span>{folder.label || folder.id}</span></nav>
    <header className="detail-heading"><FolderIllustration /><div className="detail-identity"><h1>{folder.label || folder.id} <span className={`detail-status ${offline ? 'is-historical' : `tone-${word.tone}`}`}><Icon name={offline ? 'clock' : folder.paused ? 'pause' : folder.state === 'synced' ? 'check' : 'refresh'} />{offline ? '上次：' : ''}{word.text}</span></h1><p>{FOLDER_TYPES[folder.type]} · 共享给 {shares.length} 台设备</p></div><div className="page-actions"><Button variant="secondary" disabled={!canWrite || folder.paused} onClick={() => rescanFolder(folderId)}><Icon name="refresh" />重新扫描</Button><Button variant="secondary" disabled={!canWrite} onClick={() => pauseFolder(folderId, !folder.paused)}><Icon name={folder.paused ? 'play' : 'pause'} />{folder.paused ? '恢复' : '暂停'}</Button><Button disabled={!canWrite} onClick={edit}><Icon name="edit" />编辑文件夹</Button></div></header>
    <UnderlineTabs
      value={tab}
      onValueChange={(value) => {
        setTab(value)
        if (value === 'ignores' && original === null) void loadIgnores()
      }}
      label="文件夹详情"
      className="page-tabs"
      tabs={[{ value: 'overview', label: '概览' }, { value: 'shares', label: '共享设备' }, { value: 'ignores', label: '忽略规则' }]}
    />
    {tab === 'ignores' ? (
      <section className="detail-panel ignore-editor">
        <h2>忽略规则</h2>
        <p>每行一个匹配规则，例如 *.tmp。规则仅作用于当前设备。</p>
        <Textarea
          aria-label="忽略规则"
          value={ignores}
          onChange={(event) => { setIgnores(event.target.value); setError('') }}
          disabled={original === null || !canWrite || loadingIgnores}
          rows={12}
        />
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="page-actions">
          {!ignoresChanged ? (
            <Button variant="secondary" disabled={offline || loadingIgnores} onClick={() => { void loadIgnores() }}>读取规则</Button>
          ) : (
            <Button variant="secondary" disabled={!ignoresChanged || loadingIgnores} onClick={() => { setIgnores(original); setError('') }}>放弃更改</Button>
          )}
          <Button loading={loadingIgnores} disabled={!canWrite || !ignoresChanged || loadingIgnores} onClick={() => { void saveIgnores() }}>保存规则</Button>
        </div>
      </section>
    ) : <div className={tab === 'overview' ? 'folder-detail-grid' : ''}>
      {tab === 'overview' && <section className="detail-panel"><h2>文件夹信息</h2><dl className="detail-facts"><dt>本地路径</dt><dd className="path-fact"><span>{folder.path}</span><button type="button" aria-label="复制本地路径" onClick={() => { void copyText(folder.path) }}><Icon name="copy" /></button></dd><dt>文件夹 ID</dt><dd>{folder.id}</dd><dt>同步方向</dt><dd>{FOLDER_TYPES[folder.type]}</dd><dt>本地文件</dt><dd>{fmtCount(folder.local.files)} 个文件 · {fmtBytes(folder.local.bytes)}</dd><dt>最近扫描</dt><dd>{fmtTime(folder.lastScan)}</dd><dt>文件监视</dt><dd>{folder.watch === true ? '已启用' : folder.watch === 'retry' ? '正在重试' : '未启用'}</dd><dt>重新扫描间隔</dt><dd>{folder.rescanInterval === 0 ? '不自动扫描' : folder.rescanInterval % 3600 === 0 ? `${folder.rescanInterval / 3600} 小时` : `${folder.rescanInterval} 秒`}</dd></dl>{folder.error && <p className="text-destructive">{folder.error}</p>}<button className="text-link detail-extra" onClick={() => openFolderDrawer(folderId)}>查看完整状态 →</button></section>}
      <div className="folder-detail-side"><section className="detail-panel"><h2>共享设备</h2><div className="folder-shared-devices">{sharedDevices.map(({ share, device }) => <button key={share.id} onClick={() => navigate(`/device/${encodeURIComponent(share.id)}`)}><DeviceIllustration kind={device?.kind} /><span>{share.name}</span><span className={!offline && device && isDeviceOnline(device) ? 'text-ok' : 'text-muted-foreground'}>{offline ? '上次' : ''}{share.paused ? '已暂停' : device ? isDeviceOnline(device) ? '在线' : '离线' : '状态未知'}</span><Icon name="chev" /></button>)}{!shares.length && <p className="text-muted-foreground">尚未共享给其他设备</p>}</div><Button variant="secondary" className="w-full" disabled={!canWrite} onClick={edit}>管理共享</Button></section>{tab === 'overview' && <section className="detail-panel version-panel"><h3>版本控制</h3><div><span>{VERSION_NAMES[folder.versioning.type]}</span><button className="text-link" disabled={!canWrite} onClick={edit}>编辑</button></div></section>}</div>
    </div>}
    <NativeFeature title="文件清单与历史版本" />
  </div>
}
