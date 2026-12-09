import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFolders, useIsLive } from '@/store/app'
import { pushDialog, useUiStore } from '@/store/ui'
import { COMPRESSION, CONN_TYPES } from '@/lib/labels'
import { fmtBytes, fmtRate, shortId } from '@/lib/format'
import { deviceSeenText, folderStateWord, isDeviceOnline } from '@/lib/status'
import type { Device, Folder } from '@/lib/types'
import { DeviceIllustration, FolderIllustration } from '@/components/shared/Illustrations'
import { Icon } from '@/components/shared/icons'
import { UnderlineTabs } from '@/components/shared/tabs'
import { Button } from '@/components/ui/button'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { pauseDevice } from './actions'

export function DeviceInside({ device }: { device: Device }) {
  const navigate = useNavigate()
  const live = useIsLive()
  const folders = useFolders()
  const unit = useUiStore((state) => state.unit)
  const { offline, canWrite } = useServiceAccess()
  const [tab, setTab] = useState('folders')
  const online = !offline && isDeviceOnline(device)
  const shared = device.folders.map((folderId) => folders.find((folder) => folder.id === folderId)).filter((folder): folder is Folder => !!folder)
  const edit = () => pushDialog({ kind: 'device-form', deviceId: device.id, options: {} })
  return <div className="detail-page device-detail">
    <nav aria-label="面包屑" className="breadcrumbs"><button onClick={() => navigate('/devices')}>{live ? '对端设备' : '远程设备'}</button><span>/</span><span>{device.name || shortId(device.id)}</span></nav>
    <header className="detail-heading device-detail-heading"><DeviceIllustration kind={device.kind} /><div className="detail-identity"><h1>{device.name || shortId(device.id)} <span className={`status-pill ${online ? 'tone-ok' : ''}`}>{offline ? '上次：' : ''}{device.paused ? '已暂停' : isDeviceOnline(device) ? '在线' : '离线'}</span></h1><p>{shortId(device.id)} <span>·</span> <button className="text-link" onClick={() => pushDialog({ kind: 'show-id', target: device.id })}>显示完整 ID</button></p></div><div className="page-actions"><Button variant="secondary" disabled={!canWrite} onClick={() => pauseDevice(device.id, !device.paused)}><Icon name={device.paused ? 'play' : 'pause'} />{device.paused ? '恢复设备' : '暂停设备'}</Button><Button disabled={!canWrite} onClick={edit}><Icon name="edit" />编辑设备</Button></div></header>
    <UnderlineTabs value={tab} onValueChange={setTab} label="设备详情" className="page-tabs" tabs={[{ value: 'folders', label: '共享文件夹' }, { value: 'connection', label: '连接信息' }]} />
    <div className="device-connection-summary"><span><Icon name="network" />{online ? CONN_TYPES[device.connType || 'tcp-lan'] : device.paused ? '已暂停' : '未连接'}</span><span><Icon name="lan" />{online ? device.address || '—' : '—'}</span><span><Icon name="download" />接收 {online ? fmtRate(device.rateDown, unit) : '—'}</span><span><Icon name="upload" />发送 {online ? fmtRate(device.rateUp, unit) : '—'}</span></div>
    {tab === 'folders' ? <section><div className="section-heading"><h2>共享文件夹 <small>{shared.length} 个文件夹</small></h2><Button variant="secondary" disabled={!canWrite} onClick={edit}><Icon name="list" />管理共享</Button></div><div className="shared-folder-table"><div className="shared-folder-head"><span>文件夹</span><span>同步状态</span><span>本地大小</span><span /></div>{shared.map((folder) => { const word = folderStateWord(folder); return <button className="shared-folder-row" key={folder.id} onClick={() => navigate(`/folder/${encodeURIComponent(folder.id)}`)}><span className="shared-folder-name"><FolderIllustration /><span><strong>{folder.label || folder.id}</strong><small>{folder.id}</small></span></span><span className={`shared-folder-state ${offline ? 'is-historical' : `tone-${word.tone}`}`}><Icon name={offline ? 'clock' : folder.paused ? 'pause' : folder.state === 'syncing' ? 'refresh' : 'check'} /><span>{offline ? '上次：' : ''}{word.text}{folder.state === 'syncing' && folder.progressKnown !== false && <progress aria-label={`${folder.label || folder.id}同步进度`} max={100} value={folder.progress} />}</span></span><span>{fmtBytes(folder.local.bytes)}</span><Icon name="chev" /></button> })}{!shared.length && <div className="empty-content">没有共享文件夹</div>}</div></section> : <section className="detail-panel"><h2>连接信息</h2><dl className="detail-facts"><dt>最后可见</dt><dd>{offline ? '上次状态：' : ''}{deviceSeenText(device)}</dd><dt>连接地址</dt><dd>{online ? device.address || '—' : '—'}</dd><dt>发现的地址</dt><dd>{device.discovered.join('、') || '—'}</dd><dt>对方版本</dt><dd>{device.version || '—'}</dd><dt>连接数</dt><dd>{online ? device.connections : '—'}</dd><dt>对方需要的项目</dt><dd>{online ? `${device.needsItems} 项` : '—'}</dd><dt>允许的网络</dt><dd>{device.allowedNetworks || '全部'}</dd></dl>{device.dialError && <p className="text-destructive">{device.dialError}</p>}</section>}
    <section className="device-config"><div className="section-heading"><h2>设备配置</h2><button disabled={!canWrite} className="text-link" onClick={edit}>编辑配置 →</button></div><dl className="detail-facts compact-facts"><dt>地址</dt><dd>{device.addresses.join('、') || 'dynamic'}</dd><dt>压缩</dt><dd>{COMPRESSION[device.compression]}</dd>{device.untrusted && <><dt>信任</dt><dd>不受信任（加密设备）</dd></>}{device.introducer && <><dt>作为中介</dt><dd>已启用</dd></>}</dl></section>
  </div>
}
