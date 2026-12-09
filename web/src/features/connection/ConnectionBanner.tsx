import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useIsLive } from '@/store/app'
import { refreshService, serviceUrl, useService } from '@/services/runtime'
import { useAuth } from '@/services/auth'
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
  const username = useAuth((state) => state.username)
  const navigate = useNavigate()
  const [retrying, setRetrying] = useState(false)
  const active = instances.find((instance) => instance.id === activeId)
  const connected = !live || (!!active && service.status === 'connected')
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
        {live && <div className="service-current"><span>当前实例</span><strong>{active?.name || '尚未选择'}</strong></div>}
        <span className="service-address">{live ? active?.url || serviceUrl() || '先添加一个 Syncthing 服务地址' : '操作仅影响演示数据'}</span>
        <span className={`service-state ${connected ? '' : 'is-offline'}`}>
          <span className={`service-dot ${connected ? '' : 'is-offline'}`} />
          {!live ? '演示模式' : !active ? '尚未选择实例' : service.status === 'connecting' ? '连接中' : connected ? '已连接' : '连接中断'}
        </span>
        {service.busy && <span className="service-busy">正在处理…</span>}
        <div className="service-tools">
          {live && <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="instance-switch-button" disabled={switching}><span>切换实例</span><Icon name="chev" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="instance-switch-menu">
              <DropdownMenuLabel>切换实例</DropdownMenuLabel>
              {instances.map((instance) => <DropdownMenuItem key={instance.id} disabled={instance.id === activeId || switching || instance.status === 'offline'} onSelect={() => { void activateInstance(instance.id) }}>
                <MenuIcon name={instance.status === 'connected' ? 'server' : 'alert'} />
                <span className="instance-switch-item"><strong>{instance.name}</strong><small>{instance.url}</small></span>
                {instance.id === activeId && <span className="instance-switch-current">当前使用</span>}
              </DropdownMenuItem>)}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => navigate('/instances')}><MenuIcon name="settings" />管理所有实例</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
          <NotificationCenter />
          {live && <button type="button" className="text-link" onClick={() => navigate('/instances')}>服务实例</button>}
          {live && <span className="manager-account" title={username}>{username}</span>}
          <button type="button" onClick={confirmLogout}>退出登录</button>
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
