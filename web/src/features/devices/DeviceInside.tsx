/* 设备二级视图：面包屑、头部、连接信息 / 共享的文件夹 / 对方需要的项目（照原型 renderDeviceInside） */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { deviceName, useFolders, useIsLive } from '@/store/app'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { getUi, pushDialog, useUiStore, type DeviceTab } from '@/store/ui'
import { COMPRESSION, CONN_TYPES, FOLDER_TYPES } from '@/lib/labels'
import { ago, fmtBytes, fmtRate, fmtRateNum, fmtRateUnit, relTime, shortId } from '@/lib/format'
import { deviceSeenText, deviceStateWord, deviceStatusMeta, folderStateWord } from '@/lib/status'
import type { Device, Folder } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DeviceIcon } from '@/components/shared/Identicon'
import { ConnIcon, FileGlyph, FolderGlyph, Icon, type IconName } from '@/components/shared/icons'
import { StatusTag, Dot } from '@/components/shared/Status'
import { UnderlineTabs } from '@/components/shared/tabs'
import { Notice } from '@/components/shared/primitives'
import { Button } from '@/components/ui/button'
import { pauseDevice } from './actions'

/** Esc 退出（对话框 / 抽屉 / 通知 / 评审面板都没开时才生效，照原型 Esc 的兜底顺序） */
function useEscExit(navigate: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const ui = getUi()
      if (ui.dialogs.length > 0 || ui.drawer || ui.notificationsOpen || ui.reviewOpen) return
      navigate()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])
}

export function DeviceInside({ device }: { device: Device }) {
  const live = useIsLive()
  const navigate = useNavigate()
  const folders = useFolders()
  const [tab, setTab] = useState<DeviceTab>('connection')
  const exit = useCallback(() => navigate('/devices'), [navigate])
  useEscExit(exit)

  const d = device
  const meta = deviceStatusMeta(d)
  const word = deviceStateWord(d)
  const on = d.state.startsWith('connected') && !d.paused
  const shared = d.folders.map((fid) => folders.find((f) => f.id === fid)).filter((f): f is Folder => !!f)

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <nav aria-label="面包屑" className="flex min-h-7 items-center gap-2 text-[13px] text-muted-foreground">
        <button
          type="button"
          onClick={() => navigate('/devices')}
          className="border-0 bg-none p-0 font-[inherit] text-inherit outline-none hover:text-foreground hover:underline"
        >
          远程设备
        </button>
        <span className="text-border">/</span>
        <span className="font-medium text-foreground">{d.name || shortId(d.id)}</span>
      </nav>

      <div className="flex flex-wrap items-center gap-4">
        {/* 头部图形撑满色块（原型 .fi-icon svg 为 100%） */}
        <span className="inline-flex shrink-0">
          <DeviceIcon id={d.id} kind={d.kind} size={48} glyph={48} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="flex flex-wrap items-center gap-2 text-lg">
            <span>{d.name || shortId(d.id)}</span>
            <StatusTag tone={meta.tone} dot>
              {word.text}
            </StatusTag>
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
            <span>
              {on
                ? (d.connType ? CONN_TYPES[d.connType] : undefined) || '已连接'
                : d.paused
                  ? '已暂停'
                  : `最后可见 ${deviceSeenText(d)}`}
            </span>
            <span>·</span>
            <span>{shared.length} 个共享文件夹</span>
            <span>·</span>
            <span>{d.version}</span>
            {d.untrusted && (
              <StatusTag tone="warn" className="h-[18px]">
                不受信任
              </StatusTag>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {d.paused ? (
            <Button variant="secondary" size="sm" onClick={() => pauseDevice(d.id, false)}>
              <Icon name="play" />
              恢复
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => pauseDevice(d.id, true)}>
              <Icon name="pause" />
              暂停
            </Button>
          )}
          <Button size="sm" onClick={() => pushDialog({ kind: 'device-form', deviceId: d.id, options: {} })}>
            <Icon name="edit" />
            编辑
          </Button>
        </div>
      </div>

      <UnderlineTabs
        value={tab}
        onValueChange={(v) => setTab(v as DeviceTab)}
        label="设备详情"
        wrap
        tabs={[
          { value: 'connection', label: '连接信息' },
          { value: 'folders', label: '共享的文件夹', count: shared.length },
          { value: 'needs', label: '对方需要的项目', count: d.needsItems || 0, alert: (d.needsItems || 0) > 0 },
        ]}
      />

      <div role="tabpanel" className="flex min-w-0 flex-col gap-3">
        {tab === 'connection' ? (
          <ConnectionDashboard d={d} on={on} sharedCount={shared.length} />
        ) : tab === 'folders' ? (
          <FoldersPane d={d} shared={shared} />
        ) : (
          live ? <NativeFeature title="对方需要的项目明细" /> : <NeedsPane d={d} shared={shared} on={on} />
        )}
      </div>
    </div>
  )
}

/* ---------------- 共享的文件夹 ---------------- */

function FoldersPane({ d, shared }: { d: Device; shared: Folder[] }) {
  const navigate = useNavigate()
  if (!shared.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-muted-foreground">
        <span className="flex size-10 items-center justify-center rounded-md bg-surface-3 text-foreground-2">
          <Icon name="folder" />
        </span>
        <h3 className="text-sm text-foreground">没有共享的文件夹</h3>
        <p className="max-w-[48ch]">在文件夹的「共享」设置里勾选这台设备后，它会出现在这里。</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
      {shared.map((f) => {
        const fw = folderStateWord(f)
        const paused = f.paused || d.pausedShared.includes(f.id)
        return (
          <button
            key={f.id}
            type="button"
            data-id={f.id}
            onClick={() => navigate(`/folder/${f.id}`)}
            className="grid min-h-12 w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 border-0 border-t border-t-border-soft px-4 text-left transition-colors outline-none hover:bg-surface-2 first:border-t-0 max-md:grid-cols-[32px_minmax(0,1fr)]"
          >
            <FolderGlyph className="size-8 text-primary" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="truncate font-medium">{f.label || f.id}</b>
              <span className="truncate text-xs text-muted-foreground">
                {f.type === 'receiveencrypted' ? '加密接收' : FOLDER_TYPES[f.type]} · {paused ? '已暂停' : fw.text}
              </span>
            </span>
            <span
              className={cn(
                'text-[13px] whitespace-nowrap max-md:hidden',
                paused || fw.tone !== 'ok' ? 'text-warn' : 'text-accent-foreground',
              )}
            >
              {paused ? '查看' : '打开'}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- 对方需要的项目 ---------------- */

function NeedsPane({ d, shared, on }: { d: Device; shared: Folder[]; on: boolean }) {
  const needsRows: { folder: Folder; path: string; size: number; at: string }[] = []
  if (d.needsItems) {
    shared.forEach((f) => {
      for (let i = 0; i < Math.min(2, d.needsItems); i++) {
        needsRows.push({
          folder: f,
          path: f.id === 'photos' ? `2026/12/IMG_42${71 + i}.jpg` : `${f.id === 'docs' ? '工作' : '草稿'}/草稿-${i + 1}.md`,
          size: (3 + i) * 1024 ** 2,
          at: ago(0.2 + i),
        })
      }
    })
  }
  if (!needsRows.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-muted-foreground">
        <span className="flex size-10 items-center justify-center rounded-md bg-surface-3 text-foreground-2">
          <Icon name="check" />
        </span>
        <h3 className="text-sm text-foreground">没有对方需要的项目</h3>
        <p className="max-w-[48ch]">{on ? '这台设备已经拿到了所有它需要的文件。' : '设备连接后，它需要的项目会列在这里。'}</p>
      </div>
    )
  }
  /* 列：文件 / 所属文件夹 / 大小 / 请求时间；中宽度起隐藏「大小」，窄屏再隐藏文件夹与时间 */
  const columns =
    'grid grid-cols-[minmax(0,2.2fr)_120px_140px_minmax(0,1fr)_40px] items-center gap-4 max-lg:grid-cols-[minmax(0,2fr)_100px_minmax(0,1fr)_40px] max-md:grid-cols-[minmax(0,1fr)_36px]'
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className={cn('h-10 border-b border-border bg-surface-2 px-4 text-[13px] font-medium text-muted-foreground', columns)}>
        <span>文件</span>
        <span className="max-md:hidden">所属文件夹</span>
        <span className="max-lg:hidden">大小</span>
        <span className="max-md:hidden">请求时间</span>
        <span />
      </div>
      {needsRows.map((r, i) => (
        <div key={i} role="row" className={cn('min-h-[42px] border-t border-border-soft px-4', columns)}>
          <span className="flex min-w-0 items-center gap-3">
            <FileGlyph name={r.path} className="size-5 flex-none text-primary" />
            <span className="min-w-0">
              <span className="block truncate text-[13px]">{r.path.split('/').pop()}</span>
            </span>
          </span>
          <span className="truncate text-xs text-foreground-2 max-md:hidden">{r.folder.label || r.folder.id}</span>
          <span className="truncate text-right text-xs text-foreground-2 tabular max-lg:hidden">{fmtBytes(r.size)}</span>
          <span className="truncate text-xs text-muted-foreground max-md:hidden">{relTime(r.at)}</span>
          <span />
        </div>
      ))}
    </div>
  )
}

/* ---------------- 连接信息面板 ---------------- */

function Reading({ value, unit }: { value: string; unit?: string }) {
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap leading-[1.2] text-foreground">
      <strong className="text-[clamp(20px,2.5cqi,24px)] font-[650]">{value}</strong>
      {unit && <span className="text-xs text-foreground-2">{unit}</span>}
    </span>
  )
}

function Metric({ label, icon, children }: { label: string; icon?: IconName; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-2 rounded-md border border-border-soft bg-surface-2 p-3">
      <dt className="flex items-center justify-between gap-1 text-[13px] font-medium text-foreground-2">
        <span>{label}</span>
        {icon && <Icon name={icon} className="size-4 text-muted-foreground" />}
      </dt>
      <dd className="grid min-w-0 gap-1">{children}</dd>
    </div>
  )
}

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn('grid min-w-0 content-start gap-1', wide && 'col-span-full')}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0 min-w-0 text-[13px] text-foreground wrap-anywhere">{children}</dd>
    </div>
  )
}

function addresses(values?: string[]) {
  return values && values.length ? (
    <div className="grid gap-1">
      {values.map((v, i) => (
        <code key={i}>{v}</code>
      ))}
    </div>
  ) : (
    '—'
  )
}

function ConnectionDashboard({ d, on, sharedCount }: { d: Device; on: boolean; sharedCount: number }) {
  const unit = useUiStore((st) => st.unit)
  const syncing = on && d.state === 'connectedSyncing'
  const syncText = d.paused
    ? '已暂停'
    : !on
      ? d.state === 'inactive'
        ? '不活跃'
        : '未连接'
      : !sharedCount
        ? '未使用'
        : syncing
          ? '同步中'
          : '已同步'
  const tone = d.paused || (on && !sharedCount) ? 'neutral' : !on ? 'warn' : syncing ? 'active' : 'ok'
  const dotColor =
    tone === 'ok' ? 'text-ok' : tone === 'active' ? 'text-accent-foreground' : tone === 'warn' ? 'text-warn' : 'text-muted-foreground'
  let progress: number | null = null
  if (on && sharedCount) {
    if (syncing && Number.isFinite(d.completion) && d.completion >= 0 && d.completion < 100) {
      progress = Math.min(99, Math.round(d.completion))
    }
    if (d.state === 'connectedSynced' && !d.needsItems) progress = 100
  }
  const rate = (label: string, icon: IconName, value: number, limit: number) => (
    <Metric label={label} icon={icon}>
      {on && Number.isFinite(value) ? (
        <Reading value={fmtRateNum(value, unit)} unit={fmtRateUnit(value, unit)} />
      ) : (
        <Reading value="—" />
      )}
      {limit > 0 && <span className="text-xs text-foreground-2">限速 {fmtRate(limit, unit)}</span>}
    </Metric>
  )

  const compression = COMPRESSION[d.compression] || '—'
  const flags = [
    d.introducer ? (
      <StatusTag key="introducer" tone="outline">
        作为中介
      </StatusTag>
    ) : null,
    d.autoAccept ? (
      <StatusTag key="autoAccept" tone="outline">
        自动接受
      </StatusTag>
    ) : null,
    d.untrusted ? (
      <StatusTag key="untrusted" tone="warn">
        不受信任
      </StatusTag>
    ) : null,
  ].filter(Boolean)

  return (
    <div className="@container min-w-0 rounded-lg border border-border bg-surface">
      <div className="grid gap-5 p-4 @min-[42rem]:px-5">
        <dl aria-label="同步指标" className="m-0 grid grid-cols-1 gap-3 @min-[20rem]:grid-cols-2 @min-[42rem]:grid-cols-4">
          <Metric label="同步状态">
            <span className="flex min-h-[28.8px] items-center gap-2 text-lg leading-[1.3] font-semibold text-foreground">
              <Dot className={cn('size-2', dotColor)} />
              {syncText}
            </span>
            {progress != null && (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <progress
                  max={100}
                  value={progress}
                  aria-label="同步进度"
                  className="block h-1 w-full appearance-none rounded-full border-0 bg-border accent-accent-foreground [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-accent-foreground [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-accent-foreground"
                />
                <span className="text-xs text-foreground-2 tabular" aria-hidden="true">
                  {progress}%
                </span>
              </div>
            )}
          </Metric>
          {rate('下载速率', 'download', d.rateDown, d.limitDown)}
          {rate('上传速率', 'upload', d.rateUp, d.limitUp)}
          <Metric label="对方需要的项目">
            <Reading value={String(d.needsItems || 0)} unit="项" />
          </Metric>
        </dl>
        <div className="grid grid-cols-1 gap-4 @min-[42rem]:grid-cols-2 @min-[42rem]:gap-6">
          <section className="grid min-w-0 content-start gap-3">
            <h3 className="text-sm">网络连接</h3>
            <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-3 @min-[20rem]:grid-cols-2">
              <Fact label="连接类型">
                {on && d.connType && CONN_TYPES[d.connType] ? (
                  <span className="inline-flex items-center gap-1">
                    <ConnIcon type={d.connType} className="size-3.5" />
                    {CONN_TYPES[d.connType]}
                  </span>
                ) : (
                  '—'
                )}
              </Fact>
              <Fact label="连接数">{String(on ? d.connections : 0)}</Fact>
              <Fact label={on ? '连接地址' : '配置的地址'} wide>
                {addresses(on ? (d.address ? [d.address] : []) : d.addresses)}
              </Fact>
              {!on && d.discovered.length > 0 && (
                <Fact label="发现的地址" wide>
                  {addresses(d.discovered)}
                </Fact>
              )}
              <Fact label="允许的网络">{d.allowedNetworks || '全部'}</Fact>
              <Fact label="压缩">{compression}</Fact>
            </dl>
            {!on && d.dialError && (
              <Notice tone="danger">
                <Icon name="alert" />
                <span>拨号错误：{d.dialError}</span>
              </Notice>
            )}
          </section>
          <section className="grid min-w-0 content-start gap-3 border-t border-t-border-soft pt-4 @min-[42rem]:border-t-0 @min-[42rem]:pt-0 @min-[42rem]:border-l @min-[42rem]:pl-6">
            <h3 className="text-sm">设备信息</h3>
            <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-3 @min-[20rem]:grid-cols-2">
              <Fact label="最后可见">{Date.parse(d.seen) > 0 || on ? deviceSeenText(d) : '从未'}</Fact>
              <Fact label="对方版本">{d.version || '—'}</Fact>
              <Fact label="短 ID">
                <code>{shortId(d.id)}</code>
              </Fact>
              {d.introducedBy && (
                <Fact label="由谁介绍">{deviceName(d.introducedBy)}</Fact>
              )}
              <Fact label="远程管理界面地址" wide>
                {d.remoteGui ? <code>{d.remoteGui}</code> : '未设置'}
              </Fact>
            </dl>
            {flags.length > 0 && (
              <div role="group" aria-label="设备选项" className="flex flex-wrap gap-2">
                {flags}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
