/* 通知中心：侧边栏底部的铃铛 + 弹层。按「安全 → 待处理请求 → 错误 → 系统」分组 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useScenario, useSystem } from '@/store/app'
import { setUi, useUiStore } from '@/store/ui'
import { useDismissable } from '@/hooks/useDismissable'
import { fmtTime, relTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { TextButton } from '@/components/shared/primitives'
import { GROUP_LABEL, collectNotifications, notifKey, type NotifItem } from '@/features/notifications/model'

const SEV_ICON = {
  danger: 'bg-destructive-soft text-destructive',
  warn: 'bg-warn-soft text-warn',
  info: 'bg-accent text-accent-foreground',
  request: 'bg-accent text-accent-foreground',
} as const

const ACTION_VARIANT = {
  primary: 'default',
  secondary: 'secondary',
  ghost: 'ghost',
} as const

function NotificationItem({
  item,
  unread,
  onRead,
  onAction,
}: {
  item: NotifItem
  unread: boolean
  onRead: () => void
  onAction: (index: number) => void
}) {
  const hasList = !!item.list
  return (
    <div
      data-nitem
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button')) return
        onRead()
      }}
      className={cn(
        'relative grid grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 gap-y-2 rounded-md bg-card px-3 py-2',
        unread && 'bg-surface-2',
        hasList && 'grid-cols-[28px_minmax(0,1fr)]',
      )}
    >
      <span
        className={cn(
          'col-start-1 row-start-1 flex size-7 items-center justify-center rounded-sm',
          SEV_ICON[item.sev],
        )}
      >
        <Icon name={item.icon} className="size-[15px]" />
      </span>
      <div className="col-start-2 row-start-1 flex min-w-0 flex-col gap-0.5">
        <div className={cn('text-[13px] leading-[1.4] wrap-anywhere', unread ? 'font-semibold' : 'font-medium')}>
          {item.title}
        </div>
        {item.desc && !hasList && (
          <div className="text-xs leading-[1.45] wrap-anywhere text-muted-foreground">{item.desc}</div>
        )}
        {hasList ? (
          item.list?.map((row, i) => (
            <div
              key={i}
              className="mt-0.5 grid grid-cols-[40px_minmax(0,1fr)] items-baseline gap-2 py-[3px] text-xs leading-normal text-foreground-2 has-[>_:only-child]:grid-cols-1 [&+&]:border-t [&+&]:border-dashed [&+&]:border-border-soft"
            >
              {row.t && (
                <time className="font-mono text-2xs leading-normal whitespace-nowrap text-muted-foreground">
                  {row.hm ? new Date(row.t).toTimeString().slice(0, 5) : fmtTime(row.t)}
                </time>
              )}
              <span className="min-w-0">{row.m}</span>
            </div>
          ))
        ) : item.time ? (
          <div className="text-xs leading-normal text-muted-foreground">{relTime(item.time)}</div>
        ) : null}
      </div>
      {item.actions && item.actions.length > 0 && (
        <div
          className={cn(
            'col-start-3 row-start-1 flex flex-none flex-col items-end gap-1',
            hasList &&
              'col-start-2 row-start-2 mt-1 w-full flex-row flex-wrap items-center justify-start gap-2 border-t border-border-soft pt-2',
          )}
        >
          {item.actions.map((action, i) => (
            <Button
              key={action.label}
              size="sm"
              variant={ACTION_VARIANT[action.kind]}
              className="h-7 px-3 text-xs"
              onClick={() => onAction(i)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}

export function NotificationCenter() {
  const navigate = useNavigate()
  const open = useUiStore((s) => s.notificationsOpen)
  const readKeys = useUiStore((s) => s.readKeys)
  const scenario = useScenario()
  const data = useSystem()
  const bellRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => setUi({ notificationsOpen: false }), [])

  const nav = useMemo(
    () => ({
      go: (view: 'settings' | 'logs', cat?: string) =>
        navigate(view === 'settings' ? `/settings/${cat ?? 'general'}` : '/logs'),
      openFolder: (id: string) => navigate(`/folder/${id}`),
    }),
    [navigate],
  )
  const { items, groups } = useMemo(() => collectNotifications(data, nav), [data, nav])
  const readSet = useMemo(() => new Set(readKeys), [readKeys])
  const isRead = (key: string) => readSet.has(notifKey(scenario, key))
  const unread = items.filter((item) => !isRead(item.key))

  useDismissable(open, close, {
    panelRef: popRef,
    ignore: [bellRef],
    onEscape: () => {
      close()
      bellRef.current?.focus()
    },
  })

  // 打开时把焦点放到第一条通知的操作按钮上
  useEffect(() => {
    if (!open) return
    const first = popRef.current?.querySelector<HTMLElement>('[data-nitem] button')
    first?.focus({ preventScroll: true })
  }, [open])

  const markRead = (key: string) => {
    const k = notifKey(scenario, key)
    useUiStore.setState((s) => (s.readKeys.includes(k) ? {} : { readKeys: [...s.readKeys, k] }))
  }
  const markAll = () => {
    const keys = items.map((item) => notifKey(scenario, item.key))
    useUiStore.setState((s) => ({ readKeys: [...new Set([...s.readKeys, ...keys])] }))
  }

  const hasDanger = unread.some((item) => item.sev === 'danger')

  return (
    <>
      <button
        ref={bellRef}
        type="button"
        className="sb-tool"
        aria-label={unread.length ? `通知，${unread.length} 条未读` : '通知'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setUi({ notificationsOpen: !open })}
      >
        <Icon name="bell" />
        <span className="sb-tool-text">通知</span>
        {unread.length > 0 && (
          <span className="sb-badge" data-danger={hasDanger || undefined} aria-hidden="true">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div ref={popRef} role="dialog" aria-label="通知" className="notif-pop">
          <div className="flex items-center gap-3 border-b border-border-soft px-5 pt-4 pb-3">
            <h3 className="flex-1 text-sm font-semibold">通知</h3>
            {items.length > 0 && (
              <span className="text-xs text-muted-foreground tabular">{items.length} 条</span>
            )}
            {items.length > 0 && (
              <TextButton className="text-xs" onClick={markAll}>
                全部标为已读
              </TextButton>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-muted-foreground">
                <span className="flex size-10 items-center justify-center rounded-md bg-surface-3">
                  <Icon name="bell" className="size-5" />
                </span>
                <b className="text-[13px] font-medium text-foreground">暂无通知</b>
                <span className="text-xs">有待处理的请求、错误或系统提醒时会出现在这里。</span>
              </div>
            ) : (
              groups.map((group) => (
                <div
                  key={group}
                  className="flex flex-col gap-0.5 border-t border-border-soft pt-2 mt-2 first:mt-0 first:border-t-0 first:pt-0"
                >
                  <div
                    className={cn(
                      'flex items-center gap-1.5 px-3 pt-2 pb-0.5 text-2xs font-semibold tracking-[0.04em] text-muted-foreground uppercase',
                      group === 'danger' && 'text-destructive',
                    )}
                  >
                    {GROUP_LABEL[group]}
                  </div>
                  {items
                    .filter((item) => item.group === group)
                    .map((item) => (
                      <NotificationItem
                        key={item.key}
                        item={item}
                        unread={!isRead(item.key)}
                        onRead={() => markRead(item.key)}
                        onAction={(i) => {
                          close()
                          item.actions?.[i]?.run()
                        }}
                      />
                    ))}
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-border-soft px-5 py-3">
            <TextButton className="text-xs" onClick={() => navigate('/logs')}>
              查看日志
            </TextButton>
            <span className="flex-1" />
            <span className="text-xs text-muted-foreground">Esc 关闭</span>
          </div>
        </div>
      )}
    </>
  )
}
