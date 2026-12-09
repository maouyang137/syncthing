/* ---------------------------------------------------------------------------
 * 文件夹详情抽屉：从右侧滑出的详情面板（原型 .drawer / .scrim），含骨架屏、
 * 快捷入口、状态提示、各分组、危险操作与底栏操作。挂在应用根上，由 ui store
 * 的 drawer 状态（{ type: 'folder', id } | null）驱动。
 * -------------------------------------------------------------------------- */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
// sheet.tsx 未导出 SheetPortal / SheetOverlay，这里用同一个 radix-ui Dialog 原语自行组装
import { Dialog as SheetPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'
import { fmtBytes, fmtCount, fmtTime, relTime } from '@/lib/format'
import { FOLDER_TYPES, PULL_ORDERS } from '@/lib/labels'
import { folderStatusMeta } from '@/lib/status'
import type { Folder } from '@/lib/types'
import { folderShares, isLive, useFolder } from '@/store/app'
import { closeDrawer, pushDialog, useUiStore, type DrawerState } from '@/store/ui'
import { FolderTypeIcon, Icon, type IconName } from '@/components/shared/icons'
import { StatusTag } from '@/components/shared/Status'
import { Dl, IconButton, Notice } from '@/components/shared/primitives'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetTitle } from '@/components/ui/sheet'
import {
  confirmDeleteUnexpected,
  confirmOverride,
  confirmRevert,
  pauseFolder,
  rescanFolder,
} from '@/features/folders/actions'

type Pair = [ReactNode, ReactNode]

/** 面板样式：对应原型 .drawer（520px、右侧、三行栅格、slideIn/Out） */
const PANEL_CLS = cn(
  'fixed inset-y-0 right-0 z-[41] grid w-[520px] max-w-[100vw] max-md:w-screen grid-rows-[auto_minmax(0,1fr)_auto]',
  'bg-surface text-foreground shadow-overlay outline-1 -outline-offset-1 outline-foreground/10',
  'duration-300 ease-out-quart data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-right-10',
  'data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-right-10 data-closed:duration-[210ms] data-closed:ease-in-quart',
)

/** 原型窄屏（≤768px）的 .dl 两列收窄到 104px；!important 压过 Dl 的内联样式 */
const DL_NARROW = 'max-md:[grid-template-columns:104px_minmax(0,1fr)]!'

/** 抽屉打开时先显示 220ms 骨架屏，再渲染内容 */
const SKELETON_DELAY = 220

export function FolderDrawer() {
  const drawer = useUiStore((s) => s.drawer)
  const open = drawer !== null
  // 退场动画期间 drawer 已是 null，state 里的 shown 保住最近一次打开的内容
  const [shown, setShown] = useState<DrawerState | null>(null)
  if (drawer && drawer !== shown) {
    // 官方推荐的「props 变化时在渲染期调整 state」写法：立即以新打开的抽屉重渲染
    setShown(drawer)
  }
  // 记录「哪一次打开已就绪」：每次 openFolderDrawer 都是新对象，重开同一文件夹也会重新走骨架
  const [loadedFor, setLoadedFor] = useState<DrawerState | null>(null)

  // 打开时先骨架屏 220ms；期间被关闭则由清理函数取消定时器
  useEffect(() => {
    if (!drawer) return
    const t = setTimeout(() => setLoadedFor(drawer), SKELETON_DELAY)
    return () => clearTimeout(t)
  }, [drawer])

  const ready = loadedFor !== null && loadedFor === shown
  const folder = useFolder(shown?.id)
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const prevFocusRef = useRef<HTMLElement | null>(null)

  // 文件夹被移除时自动收起抽屉
  useEffect(() => {
    if (drawer && ready && !folder) closeDrawer()
  }, [drawer, ready, folder])

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer()
      }}
    >
      <SheetPrimitive.Portal>
        {/* 遮罩：sheet.tsx 的 SheetOverlay 默认样式 + 原型 .scrim 的时长与暗色底 */}
        <SheetPrimitive.Overlay
          className="fixed inset-0 z-40 bg-black/10 duration-200 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 dark:bg-black/50"
        />
        <SheetPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            prevFocusRef.current = document.activeElement as HTMLElement | null
            event.preventDefault()
            closeRef.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const prev = prevFocusRef.current
            if (prev && document.contains(prev)) {
              prev.focus()
              return
            }
            const main = document.querySelector<HTMLElement>('main')
            if (main) {
              if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
              main.focus()
            }
          }}
          className={PANEL_CLS}
        >
          <div className="flex items-start gap-3 border-b border-border px-6 pt-6 pb-5">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <SheetTitle id="drawer-title" className="flex flex-wrap items-center gap-2 font-semibold">
                {ready && folder ? (
                  <>
                    <FolderTypeIcon type={folder.type} />
                    <span>{folder.label || folder.id}</span>
                    <StatusTag tone={folderStatusMeta(folder).tone} className="ml-1">
                      {folderStatusMeta(folder).text}
                    </StatusTag>
                  </>
                ) : (
                  '文件夹'
                )}
              </SheetTitle>
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                {ready && folder && (
                  <>
                    <span className="mono">{folder.id}</span>
                    <span>·</span>
                    <span>{FOLDER_TYPES[folder.type]}</span>
                    {folder.group && (
                      <>
                        <span>·</span>
                        <span>{folder.group}</span>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
            <SheetClose asChild ref={closeRef}>
              <IconButton label="关闭">
                <Icon name="x" strokeWidth={2} />
              </IconButton>
            </SheetClose>
          </div>
          <div className="flex min-h-0 flex-col gap-6 overflow-y-auto px-6 py-5">
            {!ready ? <DrawerSkeleton /> : folder ? <DrawerBody f={folder} /> : null}
          </div>
          {ready && folder && <DrawerFooter f={folder} />}
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </Sheet>
  )
}

/** 加载骨架屏：对应原型 openDrawer 里的 .loading > .skel */
function DrawerSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-8">
      <div className="skel">
        <div className="k w-2/5" />
        <div className="k w-4/5" />
        <div className="k w-3/5" />
      </div>
    </div>
  )
}

/** 分组标题 + 内容：对应原型 .dgroup */
function Group({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="flex items-center gap-2 text-xs tracking-[0.04em] uppercase text-foreground-2">
        <Icon name={icon} className="size-3.5 text-muted-foreground" />
        {title}
      </h4>
      {children}
    </section>
  )
}

/** 正文：快捷入口、状态提示与各分组，逐项对应原型 renderFolderDrawer */
function DrawerBody({ f }: { f: Folder }) {
  const meta = folderStatusMeta(f)
  // 一切正常时没有可提示的内容：不显示空的提示条（原型会留一个只有图标的空条）
  const hint = f.error || meta.why || (f.paused ? '不会扫描也不会同步。' : '')
  return (
    <>
      <QuickLinks f={f} />
      {hint && (
        <Notice tone={meta.tone === 'danger' ? 'danger' : meta.tone === 'warn' ? 'warn' : 'neutral'}>
          <Icon name="info" />
          <span>{hint}</span>
        </Notice>
      )}
      <Group icon="folder" title="位置">
        <Dl
          className={DL_NARROW}
          items={[
            ['文件夹 ID', <span key="id" className="mono">{f.id}</span>],
            ['文件夹路径', <span key="path" className="mono">{f.path}</span>],
            ['文件夹组', f.group || '未分组'],
          ]}
        />
      </Group>
      <Group icon="database" title="状态">
        <Dl className={DL_NARROW} items={statusPairs(f)} />
      </Group>
      <Group icon="settings" title="重新扫描与同步">
        <Dl className={DL_NARROW} items={rescanPairs(f)} />
      </Group>
      <Group icon="history" title="文件版本控制">
        <Dl className={DL_NARROW} items={[['版本控制摘要', versioningText(f)]]} />
      </Group>
      <SharesGroup f={f} />
      {f.ignoreLines && (
        <Group icon="filter" title="忽略模式">
          <pre className="m-0 whitespace-pre-wrap rounded-sm border border-border bg-surface-2 p-3 font-mono text-xs">
            {f.ignoreLines}
          </pre>
        </Group>
      )}
      <DangerZone f={f} />
    </>
  )
}

/** 快捷入口四宫格：未同步 / 失败 / 本地更改 / 历史版本（对应 .quick-links） */
function QuickLinks({ f }: { f: Folder }) {
  const openList = (kind: 'needed' | 'failed' | 'local-changes' | 'history') => {
    closeDrawer()
    pushDialog({ kind, folderId: f.id })
  }
  const links = [
    {
      kind: 'needed' as const,
      icon: 'download' as IconName,
      label: '未同步的项目',
      count: f.state === 'outofsync' ? f.need.items : 0,
      issue: f.state === 'outofsync',
    },
    { kind: 'failed' as const, icon: 'alert' as IconName, label: '失败的项目', count: f.failed || 0, issue: f.failed > 0 },
    {
      kind: 'local-changes' as const,
      icon: 'edit' as IconName,
      label: '本地更改的项目',
      count: f.state === 'localadditions' ? f.localChanged.items : 0,
      issue: f.state === 'localadditions',
    },
    {
      kind: 'history' as const,
      icon: 'history' as IconName,
      label: '历史版本',
      count: f.history.reduce((a, h) => a + h.versions.length, 0),
      issue: false,
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-2 max-md:grid-cols-1">
      {links.map((l) => (
        <button
          key={l.kind}
          type="button"
          onClick={() => openList(l.kind)}
          className={cn(
            'flex h-11 items-center gap-2 rounded-sm border border-border bg-surface px-3 text-left text-foreground transition-colors outline-none hover:bg-surface-3',
            l.issue && 'border-destructive',
          )}
        >
          <Icon name={l.icon} className="size-4 text-muted-foreground" />
          <span>{l.label}</span>
          <span className={cn('ml-auto text-xs text-muted-foreground', l.issue && 'font-semibold text-destructive')}>
            {l.count}
          </span>
        </button>
      ))}
    </div>
  )
}

/** 「状态」分组的键值对 */
function statusPairs(f: Folder): Pair[] {
  const meta = folderStatusMeta(f)
  const pairs: (Pair | null)[] = [
    // Dl 内部按下标加 key 渲染，这里的 key 仅为静态检查
    ['状态', <StatusTag key="state" tone={meta.tone}>{meta.text}</StatusTag>],
    f.error ? ['错误信息', <span key="error" className="text-destructive">{f.error}</span>] : null,
    ['全局状态', `${fmtCount(f.global.files)} 个文件 · ${fmtCount(f.global.dirs)} 个目录 · ${fmtBytes(f.global.bytes)}`],
    [
      '本地状态',
      <Fragment key="local">
        {fmtCount(f.local.files)} 个文件 · {fmtCount(f.local.dirs)} 个目录 · {fmtBytes(f.local.bytes)}
        {f.ignoreLines && <div className="text-xs text-muted-foreground">已按忽略模式缩减</div>}
        {f.ignoreDelete && <div className="text-xs text-muted-foreground">已启用「忽略删除」</div>}
      </Fragment>,
    ],
    ['未同步的项目', f.need.items ? `${f.need.items} 个 · 剩余 ${fmtBytes(f.need.bytes)}` : '0 个'],
    f.scanRemaining ? ['扫描剩余', f.scanRemaining] : null,
    ['失败的项目', f.failed ? <span key="failed" className="text-destructive">{f.failed} 个</span> : '0 个'],
    f.state === 'localadditions' || f.localChanged.items
      ? ['本地更改的项目', `${f.localChanged.items} 个 · ${fmtBytes(f.localChanged.bytes)}`]
      : null,
    f.state === 'unexpecteditems' || f.unexpected.items
      ? ['意外项目', `${f.unexpected.items} 个 · ${fmtBytes(f.unexpected.bytes)}`]
      : null,
    ['块索引', isLive() ? '尚未读取' : f.blockIndex ? '已建立' : '未建立'],
    ['最后扫描', fmtTime(f.lastScan)],
    [
      '最近一次更改',
      f.lastChange ? (
        <Fragment key="change">
          {f.lastChange.action === 'delete' ? '删除了' : '更新了'} <span className="mono">{f.lastChange.name}</span> ·{' '}
          {relTime(f.lastChange.at)}
        </Fragment>
      ) : (
        isLive() ? '请在原生界面查看' : '没有记录'
      ),
    ],
  ]
  return pairs.filter((p): p is Pair => p !== null)
}

/** 「重新扫描与同步」分组的键值对 */
function rescanPairs(f: Folder): Pair[] {
  const watchTxt = f.watch === true ? '已启用' : f.watch === 'retry' ? '设置失败，重试中' : '已禁用'
  return [
    [
      '重新扫描设置',
      <Fragment key="rescan">
        周期扫描：每 {f.rescanInterval} 秒
        <br />
        监视更改：{watchTxt}
      </Fragment>,
    ],
    ['文件拉取顺序', f.type === 'sendonly' ? '不适用（仅发送）' : PULL_ORDERS[f.order]],
    ['文件夹类型', FOLDER_TYPES[f.type]],
    ['忽略权限', f.ignorePerms ? '是' : '否'],
    ['最小磁盘空间', `${f.minDiskFree.value} ${f.minDiskFree.unit}`],
  ]
}

/** 版本控制摘要字符串：拼法照原型 */
function versioningText(f: Folder): string {
  const v = f.versioning || { type: 'none' as const }
  if (v.type === 'none') return '无'
  if (v.type === 'external') return `外部 · 命令 ${v.cmd || '内置'}`
  const names = { trashcan: '回收站', simple: '简单', staggered: '阶段' } as const
  const parts = [
    names[v.type],
    v.type === 'staggered' ? `最长保留 ${v.maxAge || '30d'}` : `清除天数 ${v.cleanoutDays ?? 0}`,
    v.type === 'simple' ? `保留 ${v.keep || 5} 个版本` : null,
    v.maxSize ? `最大总大小 ${v.maxSize} ${v.maxSizeUnit || 'GB'}` : null,
    `清理间隔 ${v.interval ?? 3600} 秒`,
    v.path ? `版本路径 ${v.path}` : null,
  ].filter((s) => s !== null)
  return parts.join(' · ')
}

/** 上标角标：对应原型 .sup（1 = 未接受，2 = 已暂停） */
const SUP_CLS = 'ml-px align-super text-[10px] leading-[0] font-semibold text-warn'

/** 共享给的设备：芯片列表 + 角标图例（对应 deviceSharesHtml） */
function SharesGroup({ f }: { f: Folder }) {
  const shares = folderShares(f)
  return (
    <Group icon="devices" title="共享给的设备">
      {shares.length ? (
        <div className="flex flex-wrap gap-1.5">
          {shares.map((x) => (
            <StatusTag key={x.id} tone={x.paused ? 'paused' : x.pending ? 'warn' : 'outline'}>
              {x.enc && <Icon name="lock" className="size-3" />}
              {x.name}
              {x.pending && <sup className={SUP_CLS}>1</sup>}
              {x.paused && <sup className={SUP_CLS}>2</sup>}
            </StatusTag>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">非共享。</p>
      )}
      <p className="text-xs text-muted-foreground">
        <sup className={SUP_CLS}>1</sup> 未接受{'\u00A0'} <sup className={SUP_CLS}>2</sup> 已暂停{'\u00A0'} 锁 = 加密
      </p>
    </Group>
  )
}

/** 危险操作折叠区：三项各带可用条件，不可用时整项置灰且无按钮（对应 .danger-zone） */
function DangerZone({ f }: { f: Folder }) {
  const items = [
    {
      title: '覆盖更改',
      desc: '其它设备改成与本机一致，对方多出的文件被删除。',
      btn: '覆盖更改',
      ok: () => confirmOverride(f.id),
      disabled: !(f.type === 'sendonly' && (f.state === 'outofsync' || f.need.items > 0)),
    },
    {
      title: '还原本地更改',
      desc: '本机改动被对方版本覆盖，新增文件被删除。',
      btn: '还原本地更改',
      ok: () => confirmRevert(f.id),
      disabled: !(f.type === 'receiveonly' && f.localChanged.items > 0),
    },
    {
      title: '删除意外项目',
      desc: '删除本机多出的文件，不同步到任何地方。',
      btn: '删除意外项目',
      ok: () => confirmDeleteUnexpected(f.id),
      disabled: !(f.type === 'receiveencrypted' && f.unexpected.items > 0),
    },
  ]
  return (
    // 用 clip 而不是 hidden：<details> 作为 flex 子项且是滚动容器时，Chromium 会把高度算成 0
    <details className="group overflow-clip rounded-md border border-destructive">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3 pr-4 pl-4 font-semibold text-destructive [&::-webkit-details-marker]:hidden">
        <Icon name="chev" className="size-4 transition-transform group-open:rotate-90" />
        危险操作
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4">
        {items.map((it) => (
          <div
            key={it.title}
            className={cn('flex items-start gap-3 rounded-sm bg-destructive-soft p-3', it.disabled && 'bg-surface-2 opacity-55')}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className={cn(it.disabled ? 'text-muted-foreground' : 'text-destructive')}>{it.title}</b>
              <span className="text-[13px] text-foreground-2">{it.desc}</span>
            </div>
            {!it.disabled && (
              <Button variant="danger-outline" size="sm" onClick={it.ok}>
                {it.btn}
              </Button>
            )}
          </div>
        ))}
      </div>
    </details>
  )
}

/** 底栏：重新扫描 + 暂停 / 恢复 + 编辑（对应 .drawer-foot） */
function DrawerFooter({ f }: { f: Folder }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border px-6 py-3">
      <Button variant="secondary" onClick={() => rescanFolder(f.id)}>
        <Icon name="refresh" />
        重新扫描
      </Button>
      <span className="flex-1" />
      {f.paused ? (
        <Button variant="secondary" onClick={() => pauseFolder(f.id, false)}>
          <Icon name="play" />
          恢复
        </Button>
      ) : (
        <Button variant="secondary" onClick={() => pauseFolder(f.id, true)}>
          <Icon name="pause" />
          暂停
        </Button>
      )}
      <Button
        onClick={() => {
          closeDrawer()
          pushDialog({ kind: 'folder-form', folderId: f.id, options: {} })
        }}
      >
        <Icon name="edit" />
        编辑
      </Button>
    </div>
  )
}
