import { useIsLive } from '@/store/app'
import { refreshService, serviceUrl, useService } from '@/services/runtime'
import { confirmLogout } from '@/features/system/actions'
import { Button } from '@/components/ui/button'

export function ConnectionBanner() {
  const live = useIsLive()
  const service = useService()
  if (!live) return <div role="status" className="px-6 py-2 text-sm text-warn">演示模式，操作仅影响演示数据</div>
  const connected = service.status === 'connected'
  return (
    <div role={connected ? 'status' : 'alert'} className={`flex flex-wrap items-center gap-3 border-b border-border px-6 py-2 text-xs ${connected ? 'bg-surface-2 text-muted-foreground' : 'bg-warn-soft text-foreground'}`}>
      <span className={connected ? 'text-ok' : 'text-warn'}>{connected ? '已连接' : service.status === 'shutdown' ? '服务已关闭' : '连接中断'}</span>
      <span className="break-all">{serviceUrl()}</span>
      <span>{connected ? '每 5 秒刷新' : service.error || '从 Syncthing 服务重新启动后连接'}</span>
      {!connected && service.lastSuccess && <span>上次成功：{new Date(service.lastSuccess).toLocaleTimeString()}</span>}
      {service.busy && <span>正在提交操作…</span>}
      <div className="ml-auto flex gap-2">
        {service.status !== 'shutdown' && <Button size="sm" variant="ghost" disabled={service.busy} onClick={() => { void refreshService() }}>刷新</Button>}
        <Button size="sm" variant="ghost" onClick={confirmLogout}>切换连接</Button>
      </div>
    </div>
  )
}
