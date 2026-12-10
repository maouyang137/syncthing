import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useIsLive } from '@/store/app'
import { refreshService, useService } from '@/services/runtime'
import { refreshEngine } from '@/services/engine'
import { confirmLogout } from '@/features/system/actions'
import { Button } from '@/components/ui/button'
import { NotificationCenter } from '@/components/overlays/NotificationCenter'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, MenuIcon } from '@/components/ui/dropdown-menu'
import { activateInstance, connectSelectedInstance, refreshInstances, useInstances } from '@/services/instances'
import { Icon } from '@/components/shared/icons'

export function ConnectionBanner() {
  const live = useIsLive()
  const service = useService()
  const { activeId, instances, switching } = useInstances()
  const navigate = useNavigate()
  const [retrying, setRetrying] = useState(false)
  const [instanceQuery, setInstanceQuery] = useState('')
  const active = instances.find((instance) => instance.id === activeId)
  const filteredInstances = useMemo(() => instances.filter((instance) => `${instance.name} ${instance.url}`.toLocaleLowerCase().includes(instanceQuery.trim().toLocaleLowerCase())), [instances, instanceQuery])
  const unavailable = live && active && (service.status === 'offline' || service.status === 'disconnected')
  const retry = async () => {
    setRetrying(true)
    try {
      await refreshInstances()
      await refreshEngine()
      if (service.status === 'disconnected') await connectSelectedInstance()
      else await refreshService(true)
    } finally { setRetrying(false) }
  }
  return (
    <>
      <div className={`service-bar${live ? ' instance-service-bar' : ''}`} role="status">
        {live ? <>
          <div className="service-current"><strong>{active?.name || '未选择实例'}</strong></div>
          {active && <span className="service-address" title={active.url}>{active.url}</span>}
        </> : <>
          <span className="service-address">操作仅影响演示数据</span>
          <span className="service-state"><span className="service-dot" />演示模式</span>
          {service.busy && <span className="service-busy">正在处理…</span>}
        </>}
        <div className="service-tools">
          {live && <DropdownMenu onOpenChange={(open) => { if (!open) setInstanceQuery('') }}>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="instance-switch-button" disabled={switching}><span>切换实例</span><Icon name="chev" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="instance-switch-menu">
              <DropdownMenuLabel>切换实例</DropdownMenuLabel>
              <label className="instance-switch-search"><Icon name="search" /><input type="search" aria-label="搜索服务实例" placeholder="搜索实例" value={instanceQuery} onChange={(event) => setInstanceQuery(event.target.value)} onKeyDown={(event) => { if (!['Escape', 'Tab'].includes(event.key)) event.stopPropagation() }} /></label>
              {filteredInstances.map((instance) => <DropdownMenuItem key={instance.id} className={instance.id === activeId ? 'is-current' : undefined} disabled={instance.id === activeId || switching || instance.status === 'offline'} onSelect={() => { void activateInstance(instance.id) }}>
                {instance.id === activeId ? <Icon name="check" className="instance-switch-check" /> : <MenuIcon name={instance.status === 'connected' ? 'server' : 'alert'} />}
                <span className="instance-switch-item"><strong>{instance.name}</strong><small>{instance.url}</small></span>
                <span className={`instance-switch-status ${instance.status}`}><i className="service-dot" />{instance.status === 'connected' ? instance.id === activeId ? '当前使用' : '可连接' : '无法连接'}</span>
              </DropdownMenuItem>)}
              {instances.length > 0 && filteredInstances.length === 0 && <p className="instance-switch-empty" role="status">没有匹配的实例</p>}
              {instances.length === 0 && <p className="instance-switch-empty" role="status">尚未添加服务实例</p>}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => navigate('/instances')}><MenuIcon name="settings" />管理所有实例</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
          <NotificationCenter />
          {!live && <button type="button" onClick={confirmLogout}>退出登录</button>}
        </div>
      </div>
      {unavailable && (
        <div className="offline-notice" role="alert">
          <div>
            <strong>无法连接「{active?.name}」</strong>
            <p>{service.lastSuccess ? '正在自动重试，页面保留最近一次读取的数据。' : '请确认该实例已运行，并检查服务地址和 API Key。'}{service.lastSuccess && <span>上次更新 {new Date(service.lastSuccess).toLocaleTimeString('zh-CN', { hour12: false })}</span>}</p>
            {service.error && <details><summary>查看连接详情</summary><p>{service.error}</p></details>}
          </div>
          <div className="page-actions">
            <Button variant="secondary" onClick={() => navigate(`/instances/${encodeURIComponent(active!.id)}/edit`)}>编辑连接</Button>
            <Button loading={retrying} disabled={retrying || service.busy} onClick={() => { void retry() }}>立即重试</Button>
          </div>
        </div>
      )}
    </>
  )
}
