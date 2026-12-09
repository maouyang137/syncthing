/* ---------------------------------------------------------------------------
 * 日志页：终端风格的日志控制台（搜索 / 级别 / 行数 / 跟随 / 行选中）与
 * 「调试设施」标签（各模块的日志级别、日志包预设、设施表达式）。
 * 日志数据在 store/app 的 data.logs 里，本页只管界面状态（logStore）。
 * -------------------------------------------------------------------------- */

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { addLog, getData, isLive, mutate, useAppStore, useIsLive, useScenario } from '@/store/app'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { isTauri, saveTextExport } from '@/lib/env'
import { formatLogExport } from '@/lib/export'
import { toast } from '@/store/ui'
import { LOG_LEVELS } from '@/lib/labels'
import type { LogEntry, LogLevel } from '@/lib/types'
import { Icon } from '@/components/shared/icons'
import { IconButton } from '@/components/shared/primitives'
import { SimpleSelect } from '@/components/shared/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  MenuIcon,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import {
  resetLogSource,
  setFacilityLevel,
  setLogFollow,
  setLogUi,
  useLogStore,
  type FacPreset,
  type LogTab,
} from './logStore'

/* 深色控制台的固定配色与控件样式（原型 .log-workspace 的局部变量），不随明暗主题切换 */
const OUTPUT_BG = 'bg-[oklch(0.18_0.005_260)]'
const FG = 'text-[oklch(0.93_0.006_260)]'
const FG2 = 'text-[oklch(0.81_0.01_260)]'
const MUTED_TEXT = 'text-[oklch(0.71_0.012_260)]'
const BORDER = 'border-[oklch(0.39_0.009_260)]'
const BORDER_SOFT = 'border-[oklch(0.32_0.008_260)]'
const OK_TEXT = 'text-[oklch(0.81_0.12_160)]'
const WARN_TEXT = 'text-[oklch(0.83_0.13_85)]'
const ERR_TEXT = 'text-[oklch(0.78_0.14_25)]'
const INK_TEXT = 'text-[oklch(0.79_0.12_230)]'
/* 焦点环：原型 .log-workspace 内的 --focus（2px brand-ink） */
const FOCUS_RING =
  'focus-visible:border-[oklch(0.79_0.12_230)] focus-visible:shadow-[0_0_0_2px_oklch(0.79_0.12_230)]'

const DARK_INPUT = cn(
  'h-8 w-full min-w-0 rounded-md border bg-[oklch(0.235_0.006_260)] px-3 ps-7 text-[13px]',
  'outline-none transition-[border-color,box-shadow] [color-scheme:dark]',
  FG,
  BORDER,
  'placeholder:text-[oklch(0.71_0.012_260)]',
  FOCUS_RING,
)

/* SimpleSelect 触发器的深色覆盖（原型 .sel-trigger；工具条里再叠 h-8） */
const DARK_TRIGGER = cn(
  'border bg-[oklch(0.235_0.006_260)] text-[13px] shadow-none',
  FG,
  BORDER,
  'hover:bg-[oklch(0.265_0.007_260)]',
  'focus-visible:ring-0 data-[state=open]:border-[oklch(0.79_0.12_230)] data-[state=open]:shadow-[0_0_0_2px_oklch(0.79_0.12_230)]',
  '[&_svg]:text-[oklch(0.71_0.012_260)]',
  FOCUS_RING,
)

/* SimpleSelect 下拉内容的深色覆盖（原型 .sel-content 在工作区内的暗色） */
const DARK_SELECT_CONTENT = cn(
  'bg-[oklch(0.235_0.006_260)] shadow-overlay ring-[oklch(0.39_0.009_260)]',
  FG,
  '[&_[data-slot=select-item]]:text-[oklch(0.93_0.006_260)]',
  '[&_[data-slot=select-item]:focus]:bg-[oklch(0.28_0.035_242)] [&_[data-slot=select-item]:focus]:text-[oklch(0.79_0.12_230)]',
)

/* 日志操作菜单（原型 .log-workspace .menu，最小宽 160px） */
const DARK_MENU_CONTENT = cn(
  'min-w-40 bg-[oklch(0.235_0.006_260)] shadow-overlay ring-[oklch(0.39_0.009_260)]',
  FG,
  '[&_[data-slot=dropdown-menu-item]]:text-[oklch(0.93_0.006_260)]',
  '[&_[data-slot=dropdown-menu-item][data-highlighted]]:bg-[oklch(0.28_0.035_242)] [&_[data-slot=dropdown-menu-item][data-highlighted]]:text-[oklch(0.79_0.12_230)]',
)

/* 级别筛选与行数：原型 LOG_LEVELS（级别筛选没有「调试」） */
const LEVEL_FILTERS: { value: 'all' | LogLevel; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: '信息', label: '信息' },
  { value: '警告', label: '警告' },
  { value: '错误', label: '错误' },
]
const LIMIT_OPTIONS = [50, 100, 200, 300].map((n) => ({ value: String(n), label: String(n) }))

/* 调试设施：分组与模块名逐字取自原型 FACILITY_GROUPS */
const FACILITY_GROUPS: { id: string; title: string; modules: [string, string][] }[] = [
  {
    id: 'network',
    title: '连接与发现',
    modules: [
      ['connections', '设备连接的建立与断开'],
      ['discovery', '本地与全局设备发现'],
      ['relay', '中继客户端'],
      ['stun', 'NAT 穿透'],
    ],
  },
  {
    id: 'sync',
    title: '文件同步',
    modules: [
      ['model', '文件夹扫描、同步与状态机'],
      ['scanner', '文件系统扫描与哈希'],
      ['folder', '单个文件夹的读写与拉取'],
      ['sync', '块级同步与索引交换'],
      ['watcher', '文件系统监视'],
      ['db', '本地数据库与版本清理'],
    ],
  },
  {
    id: 'system',
    title: '系统与接口',
    modules: [
      ['gui', '管理界面'],
      ['api', 'REST API 请求'],
      ['events', '事件总线（API 输出）'],
      ['config', '配置保存与重载'],
      ['upgrade', '自动升级检查'],
      ['main', '启动与关机'],
    ],
  },
]
const FACILITY_COUNT = FACILITY_GROUPS.reduce((total, g) => total + g.modules.length, 0)
const FAC_PRESETS: { value: FacPreset; label: string }[] = [
  { value: 'default', label: '默认' },
  { value: 'all', label: '全部' },
  { value: 'none', label: '都不选' },
]

/** 日志时间：本地时间带毫秒（原型 logTime） */
function logTime(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return '—'
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

/** 消息主题：前 2–28 个非全角冒号字符作为主题加色（原型 makeLogRow 的正则） */
function logTopic(m: string): [string, string] | null {
  const match = /^([^：\r\n]{2,28})(：.*)$/s.exec(m)
  return match ? [match[1], match[2]] : null
}

/** 跟随按钮图标：原型里「下箭头到横线」，共享图标表没有这条路径，按原型数据补的本地 SVG */
function FollowIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
    </svg>
  )
}

export function LogsPage() {
  const live = useIsLive()
  const tab = useLogStore((s) => s.tab)
  const scenario = useScenario()
  // 日志数据被整体替换（清空 / 切换场景）时复位跟随与选中行（对应原型 logSource 变化）
  useEffect(() => {
    resetLogSource()
  }, [scenario])

  return (
    <section className="section min-w-0 flex-[1_0_auto] gap-4">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-4">
        <h1 className="leading-[1.2]">日志</h1>
      </div>
      <div
        className={cn(
          '@container/log flex min-w-0 flex-[1_0_auto] flex-col rounded-lg border',
          'border-[oklch(0.32_0.008_260)] bg-[oklch(0.235_0.006_260)]',
          FG,
        )}
      >
        <header className="flex flex-wrap items-center gap-3 border-b px-3 py-2 border-[oklch(0.32_0.008_260)]">
          <div className="inline-flex items-center gap-2 font-mono text-[13px] leading-[1.4] font-semibold whitespace-nowrap">
            <span className={cn('flex size-6 items-center justify-center rounded-sm bg-[oklch(0.31_0.009_260)]', OK_TEXT)}>
              <Icon name="terminal" className="size-3.5" />
            </span>
            <span>syncthing.log</span>
          </div>
          <LogTabs />
          <div className="ms-auto">
            <LogActionsMenu />
          </div>
        </header>
        <LogPane />
        {live ? tab === 'fac' && <div className="p-4"><NativeFeature title="调试设施配置" /></div> : <LogFacilities />}
      </div>
    </section>
  )
}

/* ---------------- 标签：日志 / 调试设施（方向键、Home、End 可切换） ---------------- */

function LogTabs() {
  const tab = useLogStore((s) => s.tab)
  const ref = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    const tabs = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button[data-tab]') ?? [])
    const current = tabs.indexOf(e.target as HTMLButtonElement)
    if (current < 0) return
    e.preventDefault()
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? tabs.length - 1
          : (current + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    setLogUi({ tab: tabs[next].dataset.tab as LogTab })
    tabs[next].focus({ preventScroll: true })
  }

  const tabCls = (selected: boolean) =>
    cn(
      'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-transparent px-3 text-[13px] font-medium whitespace-nowrap transition-colors outline-none',
      selected
        ? cn('bg-[oklch(0.31_0.009_260)]', FG)
        : cn(MUTED_TEXT, 'hover:text-[oklch(0.93_0.006_260)]'),
    )

  return (
    <div ref={ref} role="tablist" aria-label="日志视图" onKeyDown={onKeyDown} className="flex gap-1">
      <button
        type="button"
        role="tab"
        aria-controls="tab-log"
        aria-selected={tab === 'log'}
        tabIndex={tab === 'log' ? 0 : -1}
        data-tab="log"
        onClick={() => setLogUi({ tab: 'log' })}
        className={tabCls(tab === 'log')}
      >
        日志
      </button>
      <button
        type="button"
        role="tab"
        aria-controls="tab-fac"
        aria-selected={tab === 'fac'}
        tabIndex={tab === 'fac' ? 0 : -1}
        data-tab="fac"
        onClick={() => setLogUi({ tab: 'fac' })}
        className={tabCls(tab === 'fac')}
      >
        调试设施
      </button>
    </div>
  )
}

/* ---------------- 日志操作菜单：下载日志 / 清空 ---------------- */

function LogActionsMenu() {
  const [exporting, setExporting] = useState(false)
  const download = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const data = getData()
      const saved = await saveTextExport('logs', formatLogExport(data.logs, data))
      if (saved) toast(isTauri ? '已保存 syncthing.log' : '已开始下载 syncthing.log')
    } catch {
      toast('日志导出失败。请重试，或检查保存位置是否可写。')
    } finally {
      setExporting(false)
    }
  }
  const clear = () => {
    mutate((st) => {
      st.data.logs = []
    })
    resetLogSource()
    toast(isLive() ? '已清空当前视图，下一次刷新会重新读取服务日志' : '日志已清空')
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="日志操作">
          <Icon name="more" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={DARK_MENU_CONTENT}>
        <DropdownMenuItem disabled={exporting} aria-label={isLive() ? '下载最近最多 500 条服务日志' : '下载最近最多 500 条演示日志'} onSelect={() => { void download() }}>
          <MenuIcon name="download" className={MUTED_TEXT} />
          下载日志
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={clear}>
          <MenuIcon name="trash" className={MUTED_TEXT} />
          清空
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/* ---------------- 日志面板：工具条 / 状态行 / 输出区 ---------------- */

function LogPane() {
  const tab = useLogStore((s) => s.tab)
  return (
    <div
      role="tabpanel"
      id="tab-log"
      aria-labelledby="log-tab"
      hidden={tab !== 'log'}
      className={cn('min-w-0 flex-[1_0_auto] flex-col gap-2 p-3', tab === 'log' ? 'flex' : 'hidden')}
    >
      <LogToolbar />
      <LogStatus />
      <LogOutput />
    </div>
  )
}

function LogToolbar() {
  const query = useLogStore((s) => s.query)
  const level = useLogStore((s) => s.level)
  const limit = useLogStore((s) => s.limit)
  const follow = useLogStore((s) => s.follow)

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex min-w-0 max-w-80 flex-[1_1_11rem] items-center gap-2 @max-[32rem]/log:max-w-none @max-[32rem]/log:basis-full">
        <label htmlFor="log-search" className={cn('text-xs whitespace-nowrap', FG2)}>
          搜索
        </label>
        <div className="relative flex min-w-0 flex-1">
          <Icon
            name="search"
            className={cn('pointer-events-none absolute inset-y-0 start-2 my-auto size-3.5', MUTED_TEXT)}
          />
          <input
            id="log-search"
            type="search"
            placeholder="日志关键词"
            value={query}
            onChange={(e) => setLogUi({ query: e.target.value })}
            className={DARK_INPUT}
          />
        </div>
      </div>
      <div className="inline-flex items-center gap-2">
        <span className={cn('text-xs whitespace-nowrap', FG2)}>级别</span>
        <SimpleSelect
          value={level}
          onValueChange={(v) => setLogUi({ level: v })}
          options={LEVEL_FILTERS}
          label="级别"
          size="sm"
          triggerClassName={DARK_TRIGGER}
          className={DARK_SELECT_CONTENT}
        />
      </div>
      <div className="inline-flex items-center gap-2">
        <span className={cn('text-xs whitespace-nowrap', FG2)}>行数</span>
        <SimpleSelect
          value={String(limit)}
          onValueChange={(v) => setLogUi({ limit: Number(v) })}
          options={LIMIT_OPTIONS}
          label="行数"
          size="sm"
          triggerClassName={DARK_TRIGGER}
          className={DARK_SELECT_CONTENT}
        />
      </div>
      <button
        type="button"
        aria-pressed={follow}
        aria-label="自动跟随"
        aria-keyshortcuts="C"
        onClick={() => setLogFollow(!follow, true)}
        className={cn(
          'ms-auto inline-flex h-8 items-center justify-center gap-2 rounded-sm border px-3 text-[13px] font-medium whitespace-nowrap transition-colors outline-none',
          FG,
          BORDER,
          'bg-[oklch(0.235_0.006_260)] hover:bg-[oklch(0.265_0.007_260)]',
          'aria-pressed:bg-[oklch(0.31_0.009_260)]',
          FOCUS_RING,
        )}
      >
        <FollowIcon className="size-[13px]" />
        跟随
      </button>
    </div>
  )
}

/** 满足当前筛选的行数（状态行用，与输出区的筛选规则一致） */
function countMatches(logs: LogEntry[], level: 'all' | LogLevel, q: string): number {
  if (level === 'all' && !q) return logs.length
  return logs.filter((l) => (level === 'all' || l.lv === level) && (!q || l.m.toLowerCase().includes(q))).length
}

function LogStatus() {
  const logs = useAppStore((s) => s.data.logs)
  const query = useLogStore((s) => s.query)
  const level = useLogStore((s) => s.level)
  const limit = useLogStore((s) => s.limit)
  const follow = useLogStore((s) => s.follow)
  const q = query.trim().toLowerCase()
  const matches = countMatches(logs, level, q)
  const shown = Math.min(limit, matches)
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs', MUTED_TEXT)}>
      <span className="tabular">{shown === matches ? `${shown} 行` : `显示 ${shown} / ${matches} 行`}</span>
      <span role="status" className="inline-flex items-center gap-2 font-sans">
        <span aria-hidden="true" className={cn('size-1.5 rounded-full bg-current', follow ? OK_TEXT : WARN_TEXT)} />
        <span>{follow ? '自动跟随' : '已暂停'}</span>
      </span>
    </div>
  )
}

function LogOutput() {
  const logs = useAppStore((s) => s.data.logs)
  const query = useLogStore((s) => s.query)
  const level = useLogStore((s) => s.level)
  const limit = useLogStore((s) => s.limit)
  const follow = useLogStore((s) => s.follow)
  const manualPause = useLogStore((s) => s.manualPause)
  const selected = useLogStore((s) => s.selected)
  const outputRef = useRef<HTMLDivElement>(null)
  const q = query.trim().toLowerCase()

  // 跟随开启时始终吸底（原型 renderLogs / setLogFollow 的 scrollTop = scrollHeight）
  useEffect(() => {
    const el = outputRef.current
    if (follow && el) el.scrollTop = el.scrollHeight
  }, [follow, logs, q, level, limit])

  // 滚动跟随的暂停与恢复：离底超过 32px 自动暂停，回到 8px 内自动恢复；手动暂停除外
  const onScroll = () => {
    if (manualPause) return
    const el = outputRef.current
    if (!el) return
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight
    if (follow && remaining > 32) setLogFollow(false)
    else if (!follow && remaining <= 8) setLogFollow(true)
  }

  const selectRow = (index: number) => {
    if (window.getSelection()?.type === 'Range') return
    setLogUi({ selected: index })
    outputRef.current?.focus({ preventScroll: true })
  }

  // 输出区键盘：C 切换跟随，上下方向键在可见行间移动选中（原型 logOutput keydown）
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      setLogFollow(!follow, true)
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const el = outputRef.current
    const rows = el ? Array.from(el.querySelectorAll<HTMLElement>('[data-log-row]')) : []
    if (!el || !rows.length) return
    e.preventDefault()
    const current = rows.findIndex((r) => r.getAttribute('aria-current') === 'true')
    const index = e.key === 'ArrowDown' ? Math.min(rows.length - 1, current + 1) : Math.max(0, current - 1)
    const row = rows[index]
    selectRow(index)
    const bounds = el.getBoundingClientRect()
    const target = row.getBoundingClientRect()
    if (target.top < bounds.top) el.scrollTop += target.top - bounds.top
    else if (target.bottom > bounds.bottom) el.scrollTop += target.bottom - bounds.bottom
  }

  const matches = logs
    .map((line, i) => ({ line, index: i + 1 }))
    .filter(({ line }) => (level === 'all' || line.lv === level) && (!q || line.m.toLowerCase().includes(q)))
  const visible = matches.slice(-limit)

  return (
    <div
      ref={outputRef}
      role="log"
      aria-live={follow ? 'polite' : 'off'}
      aria-label="日志内容"
      tabIndex={0}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      style={{ '--log-line-gutter': `${Math.max(3, String(logs.length).length)}ch` } as CSSProperties}
      className={cn(
        'min-h-[248px] min-w-0 flex-[1_1_0] overflow-y-auto overscroll-cont rounded-md border py-2',
        'font-mono text-[13px] leading-[1.55]',
        OUTPUT_BG,
        BORDER_SOFT,
        MUTED_TEXT,
        '[scrollbar-width:thin] [scrollbar-color:oklch(0.39_0.009_260)_transparent]',
      )}
    >
      {visible.length === 0 ? (
        <div className="grid min-h-[168px] place-content-center justify-items-center gap-2 px-4 py-4 text-center font-sans">
          <Icon name="terminal" className="size-5" />
          <span>{logs.length ? '没有匹配的日志' : '暂无日志'}</span>
        </div>
      ) : (
        visible.map(({ line, index }) => (
          <LogRow key={index} line={line} index={index} current={selected === index} onSelect={selectRow} />
        ))
      )}
    </div>
  )
}

function LogRow({
  line,
  index,
  current,
  onSelect,
}: {
  line: LogEntry
  index: number
  current: boolean
  onSelect: (index: number) => void
}) {
  const lvCls = cn('font-semibold', line.lv === '警告' ? WARN_TEXT : line.lv === '错误' ? ERR_TEXT : INK_TEXT)
  const topic = logTopic(line.m)
  return (
    <div
      data-log-row
      aria-current={current || undefined}
      onClick={() => onSelect(index)}
      className={cn(
        'grid grid-cols-[var(--log-line-gutter,3ch)_minmax(0,1fr)] items-start gap-3 px-3 py-1',
        'pointer-fine:hover:bg-[oklch(0.265_0.007_260)]',
        'aria-current:bg-[oklch(0.28_0.035_242)] aria-current:[outline:1px_solid_oklch(0.39_0.009_260)] aria-current:[outline-offset:-1px]',
      )}
    >
      <span aria-hidden="true" className={cn('text-end tabular select-none', MUTED_TEXT)}>
        {index}
      </span>
      <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">
        <time dateTime={line.at} className={MUTED_TEXT}>
          {logTime(line.at)}
        </time>
        {' '}
        <span className={lvCls}>[{line.lv}]</span>
        {' '}
        {topic ? (
          <>
            <span className={OK_TEXT}>{topic[0]}</span>
            {topic[1]}
          </>
        ) : (
          line.m
        )}
      </span>
    </div>
  )
}

/* ---------------- 调试设施：模块日志级别 / 日志包预设 / 设施表达式 ---------------- */

function LogFacilities() {
  const tab = useLogStore((s) => s.tab)
  const facilityLevels = useLogStore((s) => s.facilityLevels)
  const preset = useLogStore((s) => s.preset)
  const expr = useLogStore((s) => s.expr)
  const facExtraOpen = useLogStore((s) => s.facExtraOpen)
  const levelOptions = LOG_LEVELS.map((lv) => ({ value: lv, label: lv }))

  return (
    <div
      role="tabpanel"
      id="tab-fac"
      aria-labelledby="log-fac-tab"
      hidden={tab !== 'fac'}
      className={cn('min-w-0 gap-4 p-4', tab === 'fac' ? 'grid' : 'hidden')}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg">模块日志级别</h2>
          <span className={cn('text-xs whitespace-nowrap tabular', MUTED_TEXT)}>{FACILITY_COUNT} 个模块</span>
        </div>
        <button
          type="button"
          aria-expanded={facExtraOpen}
          aria-controls="fac-extra"
          onClick={() => setLogUi({ facExtraOpen: !facExtraOpen })}
          className={cn(
            'inline-flex h-8 items-center justify-center gap-2 rounded-sm px-3 text-[13px] font-medium whitespace-nowrap transition-colors outline-none',
            FG2,
            'hover:bg-[oklch(0.265_0.007_260)] hover:text-[oklch(0.93_0.006_260)]',
            'aria-expanded:bg-[oklch(0.31_0.009_260)] aria-expanded:text-[oklch(0.93_0.006_260)]',
            FOCUS_RING,
          )}
        >
          高级选项
          <Icon name="chevDown" className={cn('size-3.5 transition-transform', facExtraOpen && 'rotate-180')} />
        </button>
      </div>

      {facExtraOpen && (
        <div
          id="fac-extra"
          className={cn(
            'grid gap-4 rounded-md border bg-[oklch(0.265_0.007_260)] p-4 @min-[42rem]/log:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]',
            BORDER_SOFT,
          )}
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <span id="fac-presets-label" className="text-[13px] font-semibold">
              日志包
            </span>
            {/* 日志包分段（原型 .seg）：文字按钮，选中用 brand 底色 */}
            <div
              role="group"
              aria-labelledby="fac-presets-label"
              className="inline-flex max-w-full flex-wrap self-start overflow-hidden rounded-sm border"
            >
              {FAC_PRESETS.map((p, i) => (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={preset === p.value}
                  onClick={() => setLogUi({ preset: p.value })}
                  className={cn(
                    'inline-flex h-8 items-center justify-center px-3 text-[13px] transition-colors outline-none',
                    'bg-[oklch(0.235_0.006_260)] hover:text-[oklch(0.93_0.006_260)]',
                    FG2,
                    'aria-pressed:bg-[oklch(0.28_0.035_242)] aria-pressed:font-semibold aria-pressed:text-[oklch(0.79_0.12_230)]',
                    'focus-visible:z-10',
                    FOCUS_RING,
                    i > 0 && cn(BORDER, 'border-l'),
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="fac-expr" className="text-[13px] font-semibold">
              设施表达式
            </label>
            <input
              id="fac-expr"
              value={expr}
              onChange={(e) => setLogUi({ expr: e.target.value })}
              aria-describedby="fac-expr-help"
              className={cn(
                'h-9 w-full min-w-0 rounded-md border bg-[oklch(0.235_0.006_260)] px-3 font-mono text-[13px]',
                'outline-none transition-[border-color,box-shadow] [color-scheme:dark]',
                FG,
                BORDER,
                FOCUS_RING,
              )}
            />
            <span id="fac-expr-help" className={cn('text-xs leading-normal', MUTED_TEXT)}>
              例如 <code>connections/*</code> 或 <code>model debug</code>。
            </span>
          </div>
        </div>
      )}

      <div className="grid min-w-0 gap-3">
        {FACILITY_GROUPS.map((group) => (
          <section
            key={group.id}
            aria-labelledby={`fac-group-${group.id}`}
            className="min-w-0 rounded-md border border-[oklch(0.32_0.008_260)]"
          >
            <h3
              className={cn(
                'rounded-t-md border-b bg-[oklch(0.265_0.007_260)] px-4 py-2 text-[13px]',
                BORDER_SOFT,
                FG2,
                '@max-[32rem]/log:px-3',
              )}
            >
              {group.title}
            </h3>
            <ul role="list" className="m-0 list-none p-0">
              {group.modules.map(([name, desc], i) => (
                <li
                  key={name}
                  className={cn(
                    'grid min-h-14 grid-cols-[minmax(0,1fr)_8rem] items-center gap-4 px-4 py-2',
                    '@max-[32rem]/log:grid-cols-[minmax(0,1fr)_6rem] @max-[32rem]/log:gap-2 @max-[32rem]/log:px-3',
                    i > 0 && 'border-t',
                    i > 0 && BORDER_SOFT,
                  )}
                >
                  <div className="grid min-w-0 gap-1 wrap-anywhere">
                    <span className={cn('font-mono text-sm leading-[1.4] font-semibold', FG)}>{name}</span>
                    <span className={cn('text-[13px] leading-normal [text-wrap:pretty]', MUTED_TEXT)}>{desc}</span>
                  </div>
                  <div className="block min-w-0">
                    <SimpleSelect
                      value={facilityLevels[name] ?? '信息'}
                      onValueChange={(lv) => {
                        if (lv === (facilityLevels[name] ?? '信息')) return
                        setFacilityLevel(name, lv)
                        addLog('信息', `调试设施 ${name} 级别已设为 ${lv}`)
                      }}
                      options={levelOptions}
                      label={`${name} 日志级别`}
                      align="end"
                      triggerClassName={cn(DARK_TRIGGER, 'w-full')}
                      className={DARK_SELECT_CONTENT}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
