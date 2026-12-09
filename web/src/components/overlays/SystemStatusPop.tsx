/* 系统状态弹层：重启 / 升级 / 关闭 / 保存中 / 连接错误时出现在右上角 */
import { useAppStore, useDevices } from '@/store/app'
import { fmtTime } from '@/lib/format'
import { isDeviceOnline } from '@/lib/status'
import { Icon, type IconName } from '@/components/shared/icons'
import { cn } from '@/lib/utils'

interface StatusRow {
  icon: IconName
  title: string
  sub?: string
  tone?: 'bad' | 'ok'
}

const useSystemStatus = () => useAppStore((s) => s.data.systemStatus)

export function SystemStatusPop() {
  const status = useSystemStatus()
  const devices = useDevices()
  if (!status) return null

  const rows: StatusRow[] = []
  if (status.connError) rows.push({ icon: 'alert', title: '连接错误', sub: '每 5 秒重试', tone: 'bad' })
  if (status.saving) rows.push({ icon: 'restart', title: '正在保存更改', sub: '写入配置文件' })
  if (status.restarting) rows.push({ icon: 'restart', title: '重启中', sub: '约 10 秒' })
  if (status.upgrading) rows.push({ icon: 'download', title: '升级中' })
  if (status.shutdown) rows.push({ icon: 'power', title: '已关闭', tone: 'bad' })
  if (status.reconnecting) {
    rows.push({ icon: 'loader', title: '正在重新连接', sub: '上次成功通信 ' + fmtTime(status.reconnecting) })
  }
  const online = devices.filter(isDeviceOnline).length
  rows.push({ icon: 'check', title: '运行正常', sub: `${online}/${devices.length} 台在线`, tone: 'ok' })

  return (
    <div
      role="dialog"
      aria-label="系统状态"
      className="fixed top-[calc(var(--topbar-h)+8px)] right-[var(--gutter)] z-55 flex w-80 max-w-[calc(100vw-32px)] animate-pop-in flex-col gap-3 rounded-md bg-card px-5 py-4 text-sm text-foreground shadow-info ring-1 ring-foreground/10"
    >
      {rows.map((row) => (
        <div key={row.title} className="flex items-center gap-3 py-2">
          <Icon
            name={row.icon}
            className={cn(
              'size-[18px] text-muted-foreground',
              row.tone === 'bad' && 'text-destructive',
              row.tone === 'ok' && 'text-ok',
            )}
          />
          <div className="flex flex-1 flex-col gap-px">
            <b className="font-medium">{row.title}</b>
            {row.sub && <span className="text-xs text-muted-foreground">{row.sub}</span>}
          </div>
        </div>
      ))}
    </div>
  )
}
