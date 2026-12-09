import { useState } from 'react'
import { useIsLive } from '@/store/app'
import { refreshService, serviceUrl, useService } from '@/services/runtime'
import { confirmLogout } from '@/features/system/actions'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { NotificationCenter } from '@/components/overlays/NotificationCenter'

export function ConnectionBanner() {
  const live = useIsLive()
  const service = useService()
  const [retrying, setRetrying] = useState(false)
  const connected = !live || service.status === 'connected'
  const retry = async () => {
    setRetrying(true)
    try { await refreshService(true) } finally { setRetrying(false) }
  }
  return (
    <>
      <div className="service-bar" role="status">
        <span className={`service-state ${connected ? '' : 'is-offline'}`}>
          {connected ? <span className="service-dot" /> : <Icon name="alert" />}
          {live ? connected ? '已连接' : service.status === 'shutdown' ? '服务已关闭' : '连接中断' : '演示模式'}
        </span>
        <span className="service-address">{live ? serviceUrl() : '操作仅影响演示数据'}</span>
        {service.busy && <span className="service-busy">正在提交…</span>}
        <div className="service-tools">
          <NotificationCenter />
          <button type="button" onClick={confirmLogout}>切换连接</button>
        </div>
      </div>
      {!connected && (
        <div className="offline-notice" role="alert">
          <div>
            <strong>无法连接 Syncthing 服务</strong>
            <p>
              {service.status === 'shutdown' ? '请重新启动服务。' : '正在自动重试，以下为上次成功获取的数据。'}
              {service.lastSuccess && <span>上次更新 {new Date(service.lastSuccess).toLocaleTimeString('zh-CN', { hour12: false })}</span>}
            </p>
            {service.error && <details><summary>查看连接详情</summary><p>{service.error}</p></details>}
          </div>
          <div className="page-actions">
            <Button variant="secondary" onClick={confirmLogout}>切换连接</Button>
            <Button loading={retrying} disabled={retrying || service.busy} onClick={() => { void retry() }}>立即重试</Button>
          </div>
        </div>
      )}
    </>
  )
}
