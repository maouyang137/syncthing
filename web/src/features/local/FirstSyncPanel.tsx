/* 本机页顶部的首次同步引导面板：只显示当前要做的那一步 */
import type { ReactNode } from 'react'
import { pushDialog } from '@/store/ui'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { dismissFirstSync, FIRST_SYNC_BUTTON, type FirstSyncInfo } from './firstSync'

function FirstSyncHead({
  title,
  note,
  aside,
}: {
  title: ReactNode
  note?: ReactNode
  aside?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="grid min-w-0 gap-1 wrap-anywhere">
        <h2 id="first-sync-title">{title}</h2>
        {note && <p className="max-w-[56ch] leading-[1.55] text-foreground-2">{note}</p>}
      </div>
      {aside}
    </header>
  )
}

export function FirstSyncPanel({ info }: { info: FirstSyncInfo }) {
  const guide = info.mode === 'guide'
  const { device, folder, shared } = info

  let body: ReactNode
  if (info.mode === 'complete' && shared) {
    body = (
      <FirstSyncHead
        title="共享已配置"
        note={`请在对方设备的「通知」中接受「${shared.label || shared.id}」的共享。`}
        aside={
          <Button variant="ghost" data-first-sync-primary className={FIRST_SYNC_BUTTON} onClick={() => dismissFirstSync(true)}>
            完成
          </Button>
        }
      />
    )
  } else if (info.mode === 'resume') {
    body = (
      <FirstSyncHead
        title="首次同步"
        aside={
          <Button variant="secondary" data-first-sync-primary className={FIRST_SYNC_BUTTON} onClick={() => dismissFirstSync(false)}>
            继续设置
          </Button>
        }
      />
    )
  } else {
    const task = device ? '共享文件夹' : '添加远程设备'
    const note = !device
      ? '交换设备 ID，在两台设备上互相添加。'
      : folder
        ? `为「${folder.label || folder.id}」选择共享设备。`
        : '选择本地文件夹，并勾选要共享的设备。'
    body = (
      <>
        <FirstSyncHead
          title="建立第一次同步"
          aside={
            <span className="text-[13px] whitespace-nowrap text-foreground-2 tabular">
              第 {device ? 2 : 1} 步，共 2 步
            </span>
          }
        />
        <div className="grid min-w-0 gap-1 wrap-anywhere" aria-current="step">
          <h3>{task}</h3>
          <p className="max-w-[56ch] leading-[1.55] text-foreground-2">{note}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-border-soft pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {device ? (
              <Button
                data-first-sync-primary
                className={FIRST_SYNC_BUTTON}
                onClick={() => pushDialog({ kind: 'folder-form', folderId: folder?.id ?? null, options: { firstSync: true } })}
              >
                {folder ? '共享已有文件夹' : '添加并共享文件夹'}
              </Button>
            ) : (
              <Button
                data-first-sync-primary
                className={FIRST_SYNC_BUTTON}
                onClick={() => pushDialog({ kind: 'device-form', deviceId: null, options: { firstSync: true } })}
              >
                添加远程设备
              </Button>
            )}
            {!device && (
              <Button variant="secondary" className={FIRST_SYNC_BUTTON} onClick={() => pushDialog({ kind: 'show-id' })}>
                显示本机 ID
              </Button>
            )}
          </div>
          <Button variant="ghost" data-first-sync-primary className={FIRST_SYNC_BUTTON} onClick={() => dismissFirstSync(true)}>
            稍后设置
          </Button>
        </div>
      </>
    )
  }

  return (
    <section
      aria-labelledby="first-sync-title"
      data-mode={info.mode}
      data-center-main={info.hideOverview || undefined}
      className={cn('card grid min-w-0 grid-cols-1 gap-5', guide ? 'p-6 max-md:p-4' : 'px-5 py-4')}
    >
      {body}
    </section>
  )
}
