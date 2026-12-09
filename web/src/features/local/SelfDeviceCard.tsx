/* 本机设备卡：首屏主体，三栏（本机概况 / 最近更改与同步活动 / 文件夹与设备） */
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSystem } from '@/store/app'
import { pushDialog, setUi, toggleUnit, useUiStore } from '@/store/ui'
import { CONN_TYPES } from '@/lib/labels'
import { fmtBytes, fmtCount, fmtRate, fmtUptime, relTime, shortId } from '@/lib/format'
import { deviceSeenText, folderStateWord, isDeviceOnline, selfSummary, type WordTone } from '@/lib/status'
import type { Device, Folder } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DeviceIcon } from '@/components/shared/Identicon'
import { FolderTypeIcon, Icon } from '@/components/shared/icons'
import { TextButton } from '@/components/shared/primitives'
import { Button } from '@/components/ui/button'
import { InfoPopover } from './InfoPopover'
import { useInfoPopover } from './useInfoPopover'

const ROW = '-mx-2 grid h-10 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 rounded-sm px-2 text-left transition-colors hover:bg-surface-3'
const SUB_TONE: Partial<Record<WordTone, string>> = {
  ok: 'text-ok',
  warn: 'text-warn',
  danger: 'text-destructive',
}

/** 卡片里的列表项：图标 + 两行文字 + 右侧动作字 */
export function DeviceCardItem({
  icon,
  name,
  sub,
  subTone,
  link,
  linkMuted,
  onClick,
  act,
  id,
}: {
  icon: React.ReactNode
  name: string
  sub: string
  subTone?: WordTone
  link: string
  linkMuted?: boolean
  onClick: () => void
  /** 供返回列表后恢复焦点用的标记 */
  act: string
  id: string
}) {
  return (
    <button type="button" data-act={act} data-id={id} className={ROW} onClick={onClick}>
      <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-3 text-primary">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col gap-px">
        <span className="truncate font-medium">{name}</span>
        <span className={cn('truncate text-xs text-muted-foreground', subTone && SUB_TONE[subTone])}>{sub}</span>
      </span>
      <span className={cn('text-[13px] whitespace-nowrap text-primary', linkMuted && 'text-muted-foreground')}>{link}</span>
    </button>
  )
}

function GroupHead({ title, sub }: { title: string; sub: React.ReactNode }) {
  return (
    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
      <h4>{title}</h4>
      <div className="ml-auto text-end text-xs text-muted-foreground tabular">{sub}</div>
    </div>
  )
}

export function SelfDeviceCard() {
  const s = useSystem()
  const navigate = useNavigate()
  const unit = useUiStore((st) => st.unit)
  const notificationsOpen = useUiStore((st) => st.notificationsOpen)
  const pop = useInfoPopover()
  const sum = selfSummary(s)
  const reqs = s.requests.length
  const hasDev = s.devices.length > 0

  // 未暂停的、状态正常的排在前面
  const folders = useMemo(() => {
    const rank = (f: Folder) => (f.paused ? 2 : 0) + (folderStateWord(f).tone === 'ok' ? 0 : 1)
    return [...s.folders].sort((a, b) => rank(a) - rank(b)).slice(0, 5)
  }, [s.folders])
  const devices = useMemo(
    () => [...s.devices].sort((a, b) => Number(isDeviceOnline(b)) - Number(isDeviceOnline(a))).slice(0, 5),
    [s.devices],
  )
  const recent = s.recentChanges.slice(0, 3)

  const issues = s.folders.filter((f) => ['outofsync', 'faileditems', 'error', 'stopped', 'unexpecteditems', 'localadditions'].includes(f.state)).length
  const pendingItems = s.folders.reduce((a, f) => a + f.need.items, 0)
  const pendingBytes = s.folders.reduce((a, f) => a + f.need.bytes, 0)
  const failedTotal = s.folders.reduce((a, f) => a + (f.failed || 0), 0)
  const pausedFolders = s.folders.filter((f) => f.paused).length
  const onlineDevices = s.devices.filter(isDeviceOnline).length
  const downPct = Math.min(100, (s.downTotal / Math.max(1, s.downTotal + s.upTotal)) * 100)
  const upPct = Math.min(100, (s.upTotal / Math.max(1, s.downTotal + s.upTotal)) * 100)
  const metrics: [string, string][] = [
    ['文件', fmtCount(s.localFiles)],
    ['目录', fmtCount(s.localDirs)],
    ['总大小', fmtBytes(s.localBytes)],
    ['运行', fmtUptime(s.uptime)],
  ]

  const addDevice = () =>
    pushDialog({ kind: 'device-form', deviceId: null, options: { firstSync: !!s.firstSync && !hasDev } })
  const addFolder = () => pushDialog({ kind: 'folder-form', folderId: null, options: {} })

  let mainAction: React.ReactNode
  if (!hasDev) {
    mainAction = (
      <Button size="sm" className="rounded-full px-3" onClick={addDevice}>
        添加设备
      </Button>
    )
  } else if (reqs) {
    mainAction = (
      <Button size="sm" className="rounded-full px-3" onClick={() => setUi({ notificationsOpen: !notificationsOpen })}>
        查看 {reqs} 个请求
      </Button>
    )
  } else {
    mainAction = (
      <Button size="sm" className="rounded-full px-3" onClick={addFolder}>
        添加文件夹
      </Button>
    )
  }

  const deviceSub = (d: Device) =>
    d.paused ? '已暂停' : isDeviceOnline(d) ? CONN_TYPES[d.connType ?? 'tcp-lan'] || '已连接' : deviceSeenText(d)

  return (
    <div className="card grid min-h-[180px] min-w-0 grid-cols-[minmax(260px,1.1fr)_minmax(220px,1fr)_minmax(360px,1.6fr)] gap-6 px-6 py-5 max-hero:grid-cols-[minmax(240px,1fr)_minmax(200px,1fr)] max-lg:grid-cols-1 max-md:gap-4 max-md:p-4">
      {/* 左：本机概况 */}
      <div className="flex min-w-0 flex-col gap-3">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <span className="flex size-16 flex-none items-center justify-center rounded-md bg-surface-3 text-foreground-2 max-md:size-14">
            <Icon name="laptop" className="size-9 max-md:size-7" />
          </span>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2 text-base font-semibold">
              <span className="truncate">{s.name}</span>
              {sum.ok && (
                <span className="inline-flex text-ok" aria-label="已同步">
                  <Icon name="check" className="size-4" />
                </span>
              )}
            </div>
            <div className={cn('mt-0.5 min-w-0 text-[13px] text-foreground-2 wrap-anywhere', sum.warn && 'text-warn')}>
              {sum.text} ·{' '}
              <span
                role="button"
                tabIndex={0}
                title="显示 ID"
                className="font-mono text-xs text-muted-foreground"
                onClick={() => pushDialog({ kind: 'show-id' })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    pushDialog({ kind: 'show-id' })
                  }
                }}
              >
                {shortId(s.id)}
              </span>
              {s.remoteAccessNoPassword && (
                <span className="ml-1 inline-flex items-center gap-1 text-destructive">
                  <Icon name="shield" className="size-3" />
                  有安全提醒
                </span>
              )}
            </div>
          </div>
        </div>

        <div>{mainAction}</div>

        <div className="grid grid-cols-2 gap-2">
          {metrics.map(([k, v]) => (
            <div
              key={k}
              className="flex min-w-0 flex-row items-baseline justify-between gap-2 rounded-md border border-border-soft bg-surface-2 px-3 py-1.5"
            >
              <span className="text-2xs text-muted-foreground">{k}</span>
              <span className="text-sm leading-[1.3] font-semibold whitespace-nowrap tabular">{v}</span>
            </div>
          ))}
        </div>

        <div className="mt-auto flex flex-col gap-2 border-t border-border-soft pt-2">
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-[40px_minmax(0,1fr)_72px] items-center gap-2 text-xs">
              <span className="text-muted-foreground whitespace-nowrap">↓ 下载</span>
              <span className="h-1 overflow-hidden rounded-full bg-surface-3">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${downPct}%` }} />
              </span>
              <span className="text-right whitespace-nowrap text-foreground-2 tabular">{fmtBytes(s.downTotal)}</span>
            </div>
            <div className="grid grid-cols-[40px_minmax(0,1fr)_72px] items-center gap-2 text-xs">
              <span className="text-muted-foreground whitespace-nowrap">↑ 上传</span>
              <span className="h-1 overflow-hidden rounded-full bg-surface-3">
                <span className="block h-full rounded-full bg-ok" style={{ width: `${upPct}%` }} />
              </span>
              <span className="text-right whitespace-nowrap text-foreground-2 tabular">{fmtBytes(s.upTotal)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-0.5 pt-1 text-xs text-muted-foreground">
            <TextButton className="text-xs" title="切换单位" onClick={toggleUnit}>
              ↓ <b className="tabular">{fmtRate(s.downRate, unit)}</b>&nbsp; ↑ <b className="tabular">{fmtRate(s.upRate, unit)}</b>
            </TextButton>
            <span className="mx-0.5">·</span>
            <TextButton
              className="text-xs"
              aria-haspopup="dialog"
              aria-expanded={pop.open === 'listeners'}
              onClick={pop.toggle('listeners')}
            >
              监听 {s.listeners.ok.length}/{s.listeners.ok.length + s.listeners.failed.length}
            </TextButton>
            <span className="mx-0.5">·</span>
            <TextButton
              className="text-xs"
              aria-haspopup="dialog"
              aria-expanded={pop.open === 'discovery'}
              onClick={pop.toggle('discovery')}
            >
              发现 {s.discovery.count}/{s.discovery.total}
            </TextButton>
          </div>
        </div>
      </div>

      {/* 中：最近更改 + 同步活动 + 添加 */}
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <h4>最近更改</h4>
          {recent.length === 0 ? (
            <div className="p-2 text-[13px] text-muted-foreground">{s.source ? '更改记录请在原生界面查看' : '还没有更改'}</div>
          ) : (
            recent.map((r, i) => (
              <div key={i} className="-mx-2 grid h-9 grid-cols-[28px_minmax(0,1fr)] items-center gap-3 rounded-sm px-2">
                <span className="flex size-7 items-center justify-center rounded-sm bg-surface-3 text-foreground-2">
                  <Icon name={r.type === 'folder' ? 'folder' : 'file'} className="size-3.5" />
                </span>
                <span className="flex min-w-0 flex-col gap-px">
                  <span className="truncate text-[13px] font-medium">{r.path.split('/').pop()}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {r.folder} · {r.action === 'delete' ? '删除' : '修改'} · {relTime(r.at)}
                  </span>
                </span>
              </div>
            ))
          )}
        </div>

        <div className="mt-2 flex flex-col gap-2 rounded-md border border-border-soft bg-surface-2 px-4 py-2 text-xs text-muted-foreground">
          <div className="flex items-center justify-between gap-2">
            <span>同步活动</span>
            <span className={cn('inline-flex items-center gap-1.5', issues ? 'text-warn' : 'text-ok')}>
              <span className="size-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
              {issues ? `${issues} 个待处理` : '全部正常'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>待处理请求</span>
            <b className="font-medium text-foreground-2 tabular">{s.source ? '原生界面查看' : reqs || 0}</b>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>待拉取</span>
            <b className="font-medium text-foreground-2 tabular">
              {pendingItems} 项 · {fmtBytes(pendingBytes)}
            </b>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>失败重试</span>
            <b className="font-medium text-foreground-2 tabular">{failedTotal} 项</b>
          </div>
        </div>

        <button
          type="button"
          onClick={addFolder}
          className="group mt-auto flex min-h-12 w-full min-w-0 cursor-pointer items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-border bg-transparent text-[13px] text-muted-foreground transition-colors outline-none hover:border-primary hover:text-primary"
        >
          <Icon name="plus" className="size-4" strokeWidth={2} />
          点击添加文件夹 <b className="font-medium text-foreground-2 group-hover:text-primary">同步至其他设备</b>
        </button>
      </div>

      {/* 右：文件夹与设备（中宽度下独占一行） */}
      <div className="grid grid-cols-2 gap-6 max-hero:col-[1/-1] max-md:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-1">
          <GroupHead
            title="同步文件夹"
            sub={
              <>
                <span className="whitespace-nowrap">{s.folders.length} 个</span>
                {pausedFolders > 0 && <span className="whitespace-nowrap"> · {pausedFolders} 个已暂停</span>}
              </>
            }
          />
          {folders.length === 0 ? (
            <div className="p-2 text-[13px] text-muted-foreground">{hasDev ? '尚无文件夹' : '先添加设备'}</div>
          ) : (
            folders.map((f) => {
              const w = folderStateWord(f)
              return (
                <DeviceCardItem
                  key={f.id}
                  act="open-folder"
                  id={f.id}
                  icon={<FolderTypeIcon type={f.type} className="size-[18px]" />}
                  name={f.label || f.id}
                  sub={w.text}
                  subTone={w.tone}
                  link={f.paused ? '恢复' : w.tone === 'ok' ? '详情' : '查看'}
                  linkMuted={w.tone === 'ok'}
                  onClick={() => navigate(`/folder/${f.id}`)}
                />
              )
            })
          )}
          {s.folders.length > 5 && <div className="pl-2 text-xs text-muted-foreground">还有 {s.folders.length - 5} 个，见下方列表</div>}
        </div>

        <div className="flex min-w-0 flex-col gap-1">
          <GroupHead
            title="同步设备"
            sub={
              <>
                <span className="whitespace-nowrap">{s.devices.length} 台</span>
                <span className="whitespace-nowrap"> · {onlineDevices} 台在线</span>
              </>
            }
          />
          {devices.length === 0 ? (
            <div className="p-2 text-[13px] text-muted-foreground">暂无远程设备</div>
          ) : (
            devices.map((d) => (
              <DeviceCardItem
                key={d.id}
                act="open-device"
                id={d.id}
                icon={<DeviceIcon id={d.id} kind={d.kind} size={32} />}
                name={d.name || shortId(d.id)}
                sub={deviceSub(d)}
                subTone={!d.paused && !isDeviceOnline(d) ? 'warn' : undefined}
                link="详情"
                linkMuted
                onClick={() => navigate(`/device/${d.id}`)}
              />
            ))
          )}
          {s.devices.length > 5 && <div className="pl-2 text-xs text-muted-foreground">还有 {s.devices.length - 5} 台</div>}
        </div>
      </div>

      {pop.open && <InfoPopover kind={pop.open} anchor={pop.anchor} onClose={pop.close} />}
    </div>
  )
}
