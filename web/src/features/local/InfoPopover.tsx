/* 监听程序 / 设备发现的信息弹层：固定定位，贴在触发按钮下方，放不下时翻到上方 */
import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSystem } from '@/store/app'
import { useDismissable } from '@/hooks/useDismissable'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'

const WIDTH = 400
const PAD = 16

export function InfoPopover({
  kind,
  anchor,
  onClose,
}: {
  kind: 'listeners' | 'discovery'
  anchor: React.RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const s = useSystem()
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const r = anchor.current?.getBoundingClientRect()
    const panel = ref.current
    if (!r || !panel) return
    const left = Math.max(PAD, Math.min(r.left, window.innerWidth - WIDTH - PAD))
    let top = r.bottom + 8
    if (r.bottom + panel.offsetHeight + 60 > window.innerHeight) top = r.top - panel.offsetHeight - 8
    setPos({ left, top })
  }, [anchor])

  useDismissable(true, onClose, { panelRef: ref, ignore: [anchor] })

  const goSettings = () => {
    onClose()
    navigate('/settings/conn')
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={kind === 'listeners' ? '监听程序' : '设备发现'}
      style={pos ?? { left: 0, top: 0, visibility: 'hidden' }}
      className="fixed z-55 flex w-[400px] max-w-[calc(100vw-32px)] animate-pop-in flex-col gap-3 rounded-md bg-card px-5 py-4 text-sm text-foreground shadow-info ring-1 ring-foreground/10"
    >
      {kind === 'listeners' ? (
        <>
          <h3 className="flex items-center gap-2">
            <Icon name="lan" className="size-4" />
            监听程序
          </h3>
          <div className="flex flex-col gap-2">
            {s.listeners.ok.map((addr) => (
              <div key={addr} className="flex items-center gap-3 text-[13px]">
                <Icon name="check" className="size-4 flex-none text-ok" />
                <span className="min-w-0 flex-1 font-mono wrap-anywhere">{addr}</span>
                <span className="text-xs text-muted-foreground">正在监听</span>
              </div>
            ))}
            {s.listeners.failed.map((addr) => (
              <div key={addr} className="flex items-center gap-3 text-[13px]">
                <Icon name="x" className="size-4 flex-none text-destructive" />
                <span className="min-w-0 flex-1 font-mono wrap-anywhere">{addr}</span>
                <span className="text-xs text-muted-foreground">启用失败</span>
              </div>
            ))}
          </div>
          {s.listeners.failed.length > 0 && (
            <p className="text-xs text-muted-foreground">通常为端口被占用或权限不足。</p>
          )}
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={goSettings}>
              连接设置
            </Button>
          </div>
        </>
      ) : (
        <>
          <h3 className="flex items-center gap-2">
            <Icon name="globe" className="size-4" />
            设备发现
          </h3>
          <div className="flex flex-col gap-2">
            {(
              [
                ['本地发现', s.discovery.local, ''],
                [
                  '全局发现',
                  s.discovery.global,
                  `已向 ${s.discovery.total} 个发现服务器注册，${s.discovery.count} 个可达。`,
                ],
              ] as const
            ).map(([name, o, extra]) => (
              <div key={name}>
                <div className="flex items-center gap-3 text-[13px]">
                  <Icon name={o.ok ? 'check' : 'x'} className={o.ok ? 'size-4 flex-none text-ok' : 'size-4 flex-none text-destructive'} />
                  <span className="flex-1">{name}</span>
                  <span className="text-xs text-muted-foreground">{s.source && !(name === '本地发现' ? s.settings.localAnnounceEnabled : s.settings.globalAnnounceEnabled) ? '已禁用' : o.ok ? '运行中' : '失败'}</span>
                </div>
                {o.msg && <p className="-mt-1 mb-1 ml-6 text-xs text-muted-foreground">{o.msg}</p>}
                {extra && <p className="-mt-1 mb-1 ml-6 text-xs text-muted-foreground">{extra}</p>}
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={goSettings}>
              发现设置
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
