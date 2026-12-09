import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useIsLive, useSystem } from '@/store/app'
import { pushDialog, setUi, useUiStore, type DeviceFilter } from '@/store/ui'
import { CONN_TYPES } from '@/lib/labels'
import { fmtRate, shortId } from '@/lib/format'
import { deviceSeenText, deviceStateWord, isDeviceOnline } from '@/lib/status'
import type { Device } from '@/lib/types'
import { DeviceIllustration } from '@/components/shared/Illustrations'
import { Icon } from '@/components/shared/icons'
import { PageHeader, SearchField } from '@/components/shared/PageHeader'
import { Seg } from '@/components/shared/primitives'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MenuIcon } from '@/components/ui/dropdown-menu'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { addDevice, pauseAllDevices, pauseDevice, resumeAllDevices } from './actions'

export function DevicesList() {
  const system = useSystem()
  const live = useIsLive()
  const navigate = useNavigate()
  const filter = useUiStore((state) => state.deviceFilter)
  const view = useUiStore((state) => state.deviceView)
  const [query, setQuery] = useState('')
  const { offline, canWrite } = useServiceAccess()
  const online = system.devices.filter(isDeviceOnline).length
  const list = useMemo(() => system.devices.filter((device) => {
    if (filter === 'online' && !isDeviceOnline(device)) return false
    if (filter === 'offline' && (isDeviceOnline(device) || device.paused)) return false
    if (filter === 'paused' && !device.paused) return false
    return `${device.name} ${device.id}`.toLowerCase().includes(query.trim().toLowerCase())
  }), [system.devices, filter, query])
  const filters: { value: DeviceFilter; label: string; count: number }[] = [
    { value: 'all', label: '全部', count: system.devices.length },
    { value: 'online', label: '在线', count: online },
    { value: 'offline', label: '离线', count: system.devices.filter((device) => !isDeviceOnline(device) && !device.paused).length },
    { value: 'paused', label: '已暂停', count: system.devices.filter((device) => device.paused).length },
  ]
  return <>
    <PageHeader title={live ? '对端设备' : '远程设备'} description="管理与当前实例共享文件夹的同步伙伴" actions={<><Button variant="secondary" onClick={() => pushDialog({ kind: 'show-id' })}><Icon name="qrId" />{live ? '显示实例 ID' : '显示本机 ID'}</Button><Button disabled={!canWrite} onClick={() => addDevice(!!system.firstSync)}><Icon name="plus" />添加设备</Button></>} />
    <p className="device-summary">
      {system.devices.length} 台设备 · {offline ? '上次：' : ''}{online} 台在线 · {filters[2].count} 台离线
      {filters[3].count > 0 && ` · ${filters[3].count} 台暂停`}
    </p>
    <div className="device-toolbar">
      <div className="filter-tabs" role="group" aria-label="设备筛选">
        {filters.filter((option) => option.value !== 'paused' || option.count || filter === 'paused').map((option) => (
          <button type="button" key={option.value} aria-pressed={option.value === filter} onClick={() => setUi({ deviceFilter: option.value })}>{option.label} {option.count}</button>
        ))}
      </div>
      <div className="list-tools">
        <SearchField value={query} onChange={setQuery} placeholder="搜索设备名称或 ID" />
        <Seg label="设备视图" compact value={view} onChange={(value) => setUi({ deviceView: value })} options={[{ value: 'grid', label: '网格', icon: 'grid' }, { value: 'list', label: '列表', icon: 'list' }]} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="icon" aria-label="设备批量操作" disabled={!canWrite}><Icon name="more" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={pauseAllDevices}><MenuIcon name="pause" />暂停全部设备</DropdownMenuItem>
            <DropdownMenuItem onSelect={resumeAllDevices}><MenuIcon name="play" />恢复全部设备</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
    {view === 'list' && <div className="devices-table-head"><span>设备</span><span>连接状态</span><span>共享文件夹</span><span>传输速率</span><span /></div>}
    <div role="list" className={`devices-list ${view === 'grid' ? 'device-grid' : ''}`}>{list.map((device) => <DeviceRow key={device.id} device={device} />)}</div>
    {!list.length && <div className="empty-content" role="status"><Icon name="devices" /><h3>没有符合条件的设备</h3><p>尝试其他关键词或筛选条件。</p></div>}
    <aside className="connection-help"><Icon name="refresh" /><div><h3>连接新设备</h3><p>双方添加彼此的设备 ID 后，才能建立连接。</p></div><button className="text-link" onClick={() => navigate('/help')}>查看连接帮助 →</button></aside>
  </>
}

function DeviceRow({ device }: { device: Device }) {
  const system = useSystem()
  const navigate = useNavigate()
  const unit = useUiStore((state) => state.unit)
  const { offline, canWrite } = useServiceAccess()
  const word = deviceStateWord(device)
  const online = isDeviceOnline(device)
  const open = () => navigate(`/device/${encodeURIComponent(device.id)}`)
  return <article role="listitem" className="device-row" data-drow data-id={device.id}>
    <button type="button" className="device-identity" onClick={open}><DeviceIllustration kind={device.kind} /><span><strong>{device.name || shortId(device.id)}</strong><small>{shortId(device.id)}</small></span></button>
    <div className="device-connection"><span><i className={`service-dot ${online && !offline ? '' : 'is-offline'}`} />{offline ? '上次：' : ''}{device.paused ? '已暂停' : online ? '在线' : '离线'}</span><small>{online ? CONN_TYPES[device.connType || 'tcp-lan'] : `上次连接 ${deviceSeenText(device)}`}</small></div>
    <div className="device-folder-chips">{device.folders.map((folderId) => <button type="button" key={folderId} onClick={() => navigate(`/folder/${encodeURIComponent(folderId)}`)}><Icon name="folder" />{system.folders.find((folder) => folder.id === folderId)?.label || folderId}</button>)}{!device.folders.length && <span className="text-muted-foreground">尚未共享</span>}</div>
    <div className="device-rates">{offline || !online ? '—' : device.rateDown || device.rateUp ? <><span>↓ {fmtRate(device.rateDown, unit)}</span><span>↑ {fmtRate(device.rateUp, unit)}</span></> : '空闲'}</div>
    <div className="device-row-actions"><button type="button" disabled={!canWrite} aria-label={`${device.paused ? '恢复' : '暂停'}${device.name || shortId(device.id)}`} onClick={() => pauseDevice(device.id, !device.paused)}><Icon name={device.paused ? 'play' : 'pause'} /></button><DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label={`${device.name || shortId(device.id)}的更多操作`}><Icon name="more" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={open}><MenuIcon name="info" />查看详情（{word.text}）</DropdownMenuItem><DropdownMenuItem disabled={!canWrite} onSelect={() => pushDialog({ kind: 'device-form', deviceId: device.id, options: {} })}><MenuIcon name="edit" />编辑设备</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div>
  </article>
}
