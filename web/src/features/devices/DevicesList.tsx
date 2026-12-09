/* 设备列表：汇总卡（devcard-devices）、工具条（筛选 / 视图 / 更多）、列表行与网格磁贴 */
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore, useSystem } from '@/store/app'
import { pushDialog, setUi, useUiStore, type DeviceFilter } from '@/store/ui'
import { addDevice, pauseAllDevices, resumeAllDevices } from './actions'
import { CONN_TYPES } from '@/lib/labels'
import { shortId } from '@/lib/format'
import { deviceSeenText, deviceStateWord, isDeviceOnline } from '@/lib/status'
import type { Device } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DeviceIcon } from '@/components/shared/Identicon'
import { Icon } from '@/components/shared/icons'
import { IconButton, Seg } from '@/components/shared/primitives'
import { StatusWord } from '@/components/shared/Status'
import { IconSelect, type SelectOption } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  MenuIcon,
} from '@/components/ui/dropdown-menu'

const FILTERS: SelectOption<DeviceFilter>[] = [
  { value: 'all', label: '全部' },
  { value: 'online', label: '在线' },
  { value: 'offline', label: '已断开' },
  { value: 'paused', label: '已暂停' },
]
/* 列：勾选 / 设备 / 连接 / 状态 / 共享；中宽度起隐藏「共享」，窄屏再隐藏「连接」 */
const COLUMNS =
  'grid grid-cols-[28px_minmax(0,2.4fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)] items-center gap-4 max-lg:grid-cols-[24px_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] max-md:grid-cols-[24px_minmax(0,2fr)_minmax(0,1fr)]'
const DC_ROW =
  '-mx-2 grid h-10 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 rounded-sm px-2 text-left transition-colors outline-none hover:bg-surface-3'

/** 只有点在行本身（而非其中的勾选框等控件）上才打开 */
function hitsRow(target: EventTarget, row: HTMLElement) {
  if (!(target instanceof Element)) return false
  const control = target.closest('button, [role=button], a, input')
  return !control || control === row
}

/** 连接列 / 副标题里的连接说明 */
function connLabel(d: Device) {
  return (d.connType ? CONN_TYPES[d.connType] : undefined) || '已连接'
}

/* ---------------- 汇总卡 ---------------- */

export function DevicesSummaryCard() {
  const s = useSystem()
  const navigate = useNavigate()
  const online = s.devices.filter(isDeviceOnline).length
  const paused = s.devices.filter((d) => d.paused).length
  const groups = [...new Set(s.devices.map((d) => d.group).filter(Boolean))]
  const top = useMemo(() => [...s.devices].sort((a, b) => b.folders.length - a.folders.length).slice(0, 5), [s.devices])

  return (
    <div className="card grid min-h-[180px] min-w-0 grid-cols-[minmax(260px,1fr)_minmax(360px,2fr)] gap-6 px-6 py-5 max-hero:grid-cols-[minmax(240px,1fr)_minmax(320px,2fr)] max-lg:grid-cols-1 max-md:gap-4 max-md:p-4">
      <div className="flex min-w-0 flex-col gap-3">
        <span className="flex size-16 flex-none items-center justify-center rounded-md bg-surface-3 text-foreground-2">
          <Icon name="devices" className="size-9" />
        </span>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2 text-base font-semibold">
            <span className="truncate">远程设备</span>
          </div>
          <div className="mt-0.5 min-w-0 text-[13px] text-foreground-2 wrap-anywhere">
            {s.devices.length} 台 · {online} 台在线
            {paused > 0 && ` · ${paused} 台已暂停`}
            {groups.length > 0 && ` · ${groups.join(' / ')}`}
          </div>
          <div>
            <Button size="sm" className="rounded-full px-3" onClick={() => addDevice(!!s.firstSync && s.devices.length === 0)}>
              添加设备
            </Button>
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <h4>共享最多的设备</h4>
        {top.map((d) => (
          <button
            key={d.id}
            type="button"
            data-act="open-device"
            data-id={d.id}
            className={DC_ROW}
            onClick={() => navigate(`/device/${d.id}`)}
          >
            <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-3 text-primary">
              <DeviceIcon id={d.id} kind={d.kind} size={32} />
            </span>
            <span className="flex min-w-0 flex-col gap-px">
              <span className="truncate font-medium">{d.name || shortId(d.id)}</span>
              <span className="truncate text-xs text-muted-foreground">{d.folders.length} 个共享文件夹</span>
            </span>
            <span className="text-[13px] whitespace-nowrap text-muted-foreground">
              {isDeviceOnline(d) ? connLabel(d) : d.paused ? '已暂停' : deviceSeenText(d)}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/* ---------------- 工具条 ---------------- */

export function DeviceListTools() {
  const s = useSystem()
  const filter = useUiStore((st) => st.deviceFilter)
  const view = useUiStore((st) => st.deviceView)

  return (
    <div className="flex min-h-9 flex-wrap items-start gap-3 px-1 max-md:flex-wrap">
      <div className="flex items-baseline gap-3 pt-2 text-sm">
        <b className="font-semibold">设备</b>
        <span className="text-xs text-muted-foreground">共 {s.devices.length} 台</span>
      </div>
      <div className="ml-auto flex items-center gap-2 max-md:ml-0 max-md:w-full">
        <IconSelect
          icon="filter"
          label="筛选"
          labelOnly="筛选"
          value={filter}
          onValueChange={(v) => setUi({ deviceFilter: v })}
          options={FILTERS}
          side="top"
          align="end"
        />
        <Seg
          label="视图"
          compact
          className="ml-0.5"
          value={view}
          onChange={(v) => setUi({ deviceView: v })}
          options={[
            { value: 'list', label: '列表', icon: 'list' },
            { value: 'grid', label: '网格', icon: 'grid' },
          ]}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton label="更多">
              <Icon name="more" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => pauseAllDevices()}>
              <MenuIcon name="pause" />
              暂停全部
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => resumeAllDevices()}>
              <MenuIcon name="play" />
              全部恢复
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => pushDialog({ kind: 'recent-changes' })}>
              <MenuIcon name="history" />
              最近更改
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => addDevice(!!s.firstSync && s.devices.length === 0)}>
              <MenuIcon name="plus" />
              添加远程设备
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}

/* ---------------- 列表 / 网格 ---------------- */

export function DeviceListBody() {
  const s = useSystem()
  const navigate = useNavigate()
  const loading = useAppStore((st) => st.loading) === 'list'
  const view = useUiStore((st) => st.deviceView)
  const filter = useUiStore((st) => st.deviceFilter)

  const open = (d: Device) => navigate(`/device/${d.id}`)

  const list = useMemo(() => {
    let fl = [...s.devices]
    if (filter === 'online') fl = fl.filter((d) => isDeviceOnline(d))
    else if (filter === 'offline') fl = fl.filter((d) => !isDeviceOnline(d) && !d.paused)
    else if (filter === 'paused') fl = fl.filter((d) => d.paused)
    fl.sort(
      (a, b) =>
        Number(isDeviceOnline(b)) - Number(isDeviceOnline(a)) || (a.name || '').localeCompare(b.name || '', 'zh'),
    )
    return fl
  }, [s.devices, filter])

  if (loading) return null

  if (view === 'grid') {
    const groups = new Map<string, Device[]>()
    for (const d of list) {
      const g = d.group || ''
      const bucket = groups.get(g)
      if (bucket) bucket.push(d)
      else groups.set(g, [d])
    }
    const keys = ['', ...[...groups.keys()].filter((g) => g !== '')]
    return (
      <>
        {keys.map((g) => {
          const items = groups.get(g)
          if (!items) return null
          return (
            <div key={g} className="group">
              <div className="group-head">
                <span>{g || '未分组'}</span>
                <span className="count">{items.length} 台</span>
              </div>
              <div
                role="list"
                className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 max-md:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] max-md:gap-2"
              >
                {items.map((d) => (
                  <DeviceTile key={d.id} d={d} onOpen={open} />
                ))}
              </div>
            </div>
          )
        })}
      </>
    )
  }

  return (
    <div role="list" className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className={cn('h-10 border-b border-border bg-surface-2 px-4 text-[13px] font-medium text-muted-foreground', COLUMNS)}>
        <span className="flex items-center justify-center">
          <Checkbox tabIndex={-1} aria-label="全选" />
        </span>
        <span>设备</span>
        <span className="max-md:hidden">连接</span>
        <span>状态</span>
        <span className="text-right max-lg:hidden">共享</span>
      </div>
      {list.length === 0 && (
        <div role="status" className="flex flex-col items-center gap-3 px-8 py-8 text-center text-muted-foreground">
          <h3 className="text-foreground">没有符合的设备</h3>
        </div>
      )}
      {list.map((d) => (
        <DeviceRow key={d.id} d={d} onOpen={open} />
      ))}
    </div>
  )
}

function DeviceRow({ d, onOpen }: { d: Device; onOpen: (d: Device) => void }) {
  const w = deviceStateWord(d)
  const name = d.name || shortId(d.id)
  return (
    <div
      role="button"
      tabIndex={0}
      data-drow
      data-id={d.id}
      aria-label={`${name}，${w.text}`}
      onClick={(e) => {
        if (hitsRow(e.target, e.currentTarget)) onOpen(d)
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault()
          onOpen(d)
        }
      }}
      className={cn(
        COLUMNS,
        'h-[52px] w-full cursor-pointer border-0 border-b border-b-border-soft px-4 text-left transition-colors outline-none hover:bg-surface-2',
      )}
    >
      <span className="flex items-center justify-center">
        <Checkbox tabIndex={-1} aria-label={`选择 ${name}`} />
      </span>
      <span className="flex min-w-0 items-center gap-3">
        {/* 列表行里的图形撑满色块（原型 .frow .fi svg 的 100% 压过了 .devkind 的 18px） */}
        <DeviceIcon id={d.id} kind={d.kind} size={32} glyph={32} />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="max-w-[60%] flex-none truncate font-medium">{name}</span>
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {shortId(d.id)}
            {d.group ? ` · ${d.group}` : ''}
          </span>
        </span>
      </span>
      <span className="truncate text-[13px] text-muted-foreground max-md:hidden">
        {isDeviceOnline(d) ? connLabel(d) : d.paused ? '已暂停' : `最后可见 ${deviceSeenText(d)}`}
      </span>
      <span className="truncate text-[13px] text-foreground-2">
        <StatusWord tone={w.tone}>{w.text}</StatusWord>
      </span>
      <span className="text-right text-[13px] text-muted-foreground tabular max-lg:hidden">{d.folders.length} 个共享文件夹</span>
    </div>
  )
}

function DeviceTile({ d, onOpen }: { d: Device; onOpen: (d: Device) => void }) {
  const w = deviceStateWord(d)
  const name = d.name || shortId(d.id)
  return (
    <div
      role="button"
      tabIndex={0}
      data-drow
      data-id={d.id}
      aria-label={`${name}，${w.text}`}
      onClick={() => onOpen(d)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(d)
        }
      }}
      className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 pt-5 pb-4 text-center transition-[border-color,box-shadow] duration-150 ease-out-quart outline-none hover:border-primary hover:shadow-hover"
    >
      <span className="inline-flex">
        <DeviceIcon id={d.id} kind={d.kind} size={48} className="max-md:size-9! max-md:[&>svg]:size-5!" />
      </span>
      <span className="mt-1 max-w-full truncate text-sm font-semibold">{name}</span>
      <span className="mono max-w-full truncate text-2xs text-muted-foreground">
        {shortId(d.id)}
        {d.group ? ` · ${d.group}` : ''}
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        <StatusWord tone={w.tone}>{w.text}</StatusWord>
        <span>·</span>
        <span>{d.folders.length} 个共享文件夹</span>
      </span>
    </div>
  )
}
