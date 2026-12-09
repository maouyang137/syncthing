/* ---------------------------------------------------------------------------
 * 添加 / 编辑文件夹向导：基本 → 共享 → 文件版本控制三步（步骤条可点回已完成的步骤）。
 * defaults 模式编辑「文件夹默认值」：隐藏 ID / 路径 / 共享步骤。
 * 结构与文案逐项取自原型 #dlg-folder（L1649–1739）与 openFolderForm 一族。
 * -------------------------------------------------------------------------- */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { currentFolder, getData, getScenario, isLive, mutate, selfId, useIsLive, useSystem } from '@/store/app'
import { closeAllDialogs, closeDrawer, confirm, pushDialog, toast, type FolderFormOptions } from '@/store/ui'
import { HOMEPATHS, folderBase } from '@/data/demo'
import { shortId } from '@/lib/format'
import { loadFolderIgnores, removeEntity, saveFolder, serviceUrl } from '@/services/runtime'
import { isTauri, pickDirectory } from '@/lib/env'
import { FOLDER_TYPES, PULL_ORDERS } from '@/lib/labels'
import type {
  DiskUnit,
  Folder,
  FolderType,
  Ownership,
  PullOrder,
  SizeUnit,
  SystemInfo,
  Versioning,
  XattrFilter,
} from '@/lib/types'
import { AppDialog, DialogBody, DialogFooter, type AppDialogProps } from '@/components/shared/AppDialog'
import { useNavigate } from 'react-router-dom'
import { FolderIllustration } from '@/components/shared/Illustrations'
import { PageHeader } from '@/components/shared/PageHeader'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { EmptyState, Field, Fold, Table, Td, Th } from '@/components/shared/layout'
import { IconButton, Notice, TextButton } from '@/components/shared/primitives'
import { DeviceIcon } from '@/components/shared/Identicon'
import { Icon } from '@/components/shared/icons'
import { SimpleSelect, UNIT_TRIGGER } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { simulateFirstSync } from '@/features/folders/actions'
import { revealFolderInList } from '@/features/folders/sort'

type Step = 'basic' | 'share' | 'version'

interface Fields {
  label: string
  group: string
  id: string
  path: string
  type: FolderType
  order: PullOrder
  watch: boolean
  rescan: string
  disk: string
  diskUnit: DiskUnit
  ignorePerms: boolean
  owner: Ownership
  xattr: Ownership
  xMaxSingle: string
  xMaxTotal: string
  blockPull: string
  vtype: Versioning['type']
  vClean: string
  vSize: string
  vSizeUnit: SizeUnit
  vKeep: string
  vStag: string
  vPath: string
  vInterval: string
  vCmd: string
  ignoreLines: string
  ignoreAfter: boolean
}

interface ShareRow {
  on: boolean
  pw: string
  show: boolean
}

const EMPTY_SHARE: ShareRow = { on: false, pw: '', show: false }

const STEP_ORDER: Step[] = ['basic', 'share', 'version']
const STEP_LABEL: Record<Step, string> = { basic: '基本', share: '共享', version: '文件版本控制' }
const STEP_NUM: Record<Step, number> = { basic: 1, share: 2, version: 3 }
/* 与原型 .form / .fgrid 对应 */
const FORM = 'flex flex-col gap-4'
const FGRID = 'grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(136px,1fr))] max-md:[grid-template-columns:repeat(auto-fill,minmax(110px,1fr))]'

/** 「保存后添加忽略模式」：保存后重开对话框时直接落在版本控制步骤 */
let reopenVersionId: string | null = null

function initFields(f: Folder | null, firstSync: boolean, defaults?: Partial<Folder>): Fields {
  const source = f ?? defaults
  const ver: Versioning = source?.versioning ?? { type: 'none' }
  let id = f?.id ?? ''
  if (!f && firstSync) {
    let i = 1
    while (getData().folders.some((x) => x.id === `sync-${i}`)) i++
    id = `sync-${i}`
  }
  return {
    label: f?.label ?? '',
    group: source?.group ?? '',
    id,
    path: f?.path ?? '',
    type: source?.type ?? 'sendreceive',
    order: source?.order ?? 'random',
    watch: (source?.watch ?? true) === true,
    rescan: String(source?.rescanInterval ?? 3600),
    disk: String(source?.minDiskFree?.value ?? 1),
    diskUnit: source?.minDiskFree?.unit ?? 'GB',
    ignorePerms: source?.ignorePerms ?? false,
    owner: source?.owner ?? 'none',
    xattr: source?.xattr ?? 'none',
    xMaxSingle: String(source?.xattrMaxSingle ?? 1024),
    xMaxTotal: String(source?.xattrMaxTotal ?? 4096),
    blockPull: String(source?.blockPull ?? 0),
    vtype: ver.type ?? 'none',
    vClean: String(ver.cleanoutDays ?? 0),
    vSize: String(ver.maxSize ?? 0),
    vSizeUnit: ver.maxSizeUnit ?? 'GB',
    vKeep: String(ver.keep ?? 5),
    vStag: ver.maxAge || '30d',
    vPath: ver.path ?? '',
    vInterval: String(ver.interval ?? 3600),
    vCmd: ver.cmd ?? '',
    ignoreLines: source?.ignoreLines ?? '',
    ignoreAfter: false,
  }
}

function initShares(f: Folder | null, devices: SystemInfo['devices']): Record<string, ShareRow> {
  const rows: Record<string, ShareRow> = {}
  for (const d of devices) {
    rows[d.id] = {
      on: !!f?.devices.includes(d.id),
      pw: isLive() ? f?.encryptionPasswords?.[d.id] || '' : f?.encryptedFor.includes(d.id) ? '••••••' : '',
      show: false,
    }
  }
  return rows
}

/** 首次同步引导下的共享关系联动：共享的文件夹写进设备的 folders */
function syncFirstSyncMembership(data: SystemInfo, folder: Folder) {
  if (!data.firstSync) return
  const active = data.folders.includes(folder)
  for (const device of data.devices) {
    const shares = active && folder.devices.includes(device.id)
    if (shares && !device.folders.includes(folder.id)) device.folders.push(folder.id)
    if (!shares) device.folders = device.folders.filter((fid) => fid !== folder.id)
  }
}

/* 场景没变才执行（切换场景后旧定时器作废） */
function whileSame(scenario: string, fn: () => void) {
  return () => {
    if (getScenario() === scenario) fn()
  }
}

function StepsBar({ step, onPick, hidden, embedded }: { step: Step; onPick: (s: Step) => void; hidden: Step[]; embedded: boolean }) {
  return (
    <div role="tablist" aria-label="向导步骤" className="flex items-center gap-2 border-b border-border px-6">
      {STEP_ORDER.filter((s) => !hidden.includes(s)).map((s) => {
        const selected = s === step
        const done = !selected && STEP_ORDER.indexOf(s) < STEP_ORDER.indexOf(step)
        return (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={embedded && !selected && !done}
            onClick={() => onPick(s)}
            className={cn(
              '-mb-px flex h-11 items-center gap-2 border-b-2 px-2 text-sm font-medium whitespace-nowrap outline-none',
              selected ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground',
            )}
          >
            <span className="form-step-label inline-flex items-center gap-2">
              <span
                className={cn(
                  'form-step-number inline-flex size-5 items-center justify-center rounded-full text-2xs',
                  selected ? 'bg-primary text-primary-foreground' : done ? 'bg-ok-soft text-ok' : 'bg-surface-3 text-foreground-2',
                )}
              >
                {STEP_NUM[s]}
              </span>
              {STEP_LABEL[s]}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* 复选行。inField：作为 Field 直接子元素时的样子（原型里 .field > label 会盖掉 .check 的对齐和字号） */
function CheckRow({
  checked,
  onChange,
  title,
  desc,
  danger,
  inField,
  className,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  title: string
  desc?: string
  danger?: boolean
  inField?: boolean
  className?: string
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 py-2 leading-[1.5]',
        inField && 'items-center gap-1.5 text-[13px]',
        className,
      )}
    >
      <Checkbox checked={checked} onCheckedChange={(x) => onChange(x === true)} className="mt-[3px]" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className={cn('font-medium', danger && 'text-destructive')}>{title}</b>
        {desc && <span className="text-xs text-muted-foreground">{desc}</span>}
      </span>
    </label>
  )
}

function RadioRow({ value, title, desc }: { value: Ownership; title: string; desc?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-sm px-3 py-2 hover:bg-surface-2 has-[[data-state=checked]]:bg-accent">
      <RadioGroupItem value={value} className="mt-[3px]" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="font-medium">{title}</b>
        {desc && <span className="text-xs text-muted-foreground">{desc}</span>}
      </span>
    </label>
  )
}


/* 共享列表的行头（已共享 / 未共享两组共用） */
function ChkHead({
  title,
  tip,
  onAll,
  onNone,
  top,
}: {
  title: string
  tip: string
  onAll: () => void
  onNone?: () => void
  /** 第二组的行头上面还有一条分隔线 */
  top?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-3 py-2 text-[13px]',
        top && 'border-t',
      )}
    >
      <span className="font-semibold">{title}</span>
      <span className="text-xs text-muted-foreground">{tip}</span>
      <span className="ml-auto flex gap-2">
        <TextButton onClick={onAll}>全选</TextButton>
        {onNone && <TextButton onClick={onNone}>取消全选</TextButton>}
      </span>
    </div>
  )
}

const UNIT_OPTIONS = ['%', 'kB', 'MB', 'GB', 'TB'].map((u) => ({ value: u, label: u }))
const SIZE_OPTIONS = ['kB', 'MB', 'GB', 'TB'].map((u) => ({ value: u, label: u }))

export function FolderFormDialog({
  folderId,
  options,
  onClose,
  embedded = false,
}: {
  folderId: string | null
  options: FolderFormOptions
  onClose: () => void
  embedded?: boolean
}) {
  const data = useSystem()
  const live = useIsLive()
  const { canWrite } = useServiceAccess()
  const canPickDirectory = isTauri && (!live || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(serviceUrl() || 'http://localhost').hostname))
  const f = folderId ? data.folders.find((x) => x.id === folderId) : undefined
  const editing = !!f
  const defaults = !folderId && !!options.defaults
  const firstSync = !defaults && !!options.firstSync && !!data.firstSync
  const [v, setV] = useState<Fields>(() => initFields(f ?? null, firstSync, data.folderDefaults))
  const [xattrs, setXattrs] = useState<XattrFilter[]>(() =>
    structuredClone((f ?? data.folderDefaults)?.xattrFilters ?? [{ allow: true, expr: 'user.*' }]),
  )
  const [shares, setShares] = useState<Record<string, ShareRow>>(() => initShares(f ?? null, data.devices))
  const [initShared] = useState<string[]>(() => (f ? f.devices.filter((id) => id !== data.id) : []))
  const [step, setStep] = useState<Step>(() =>
    f && firstSync ? 'share' : folderId && reopenVersionId === folderId ? 'version' : 'basic',
  )
  const [touched, setTouched] = useState({ id: false, path: false })
  const [advOpen, setAdvOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [ignoresReady, setIgnoresReady] = useState(!live || !folderId)
  const labelRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!live || !folderId) return
    let active = true
    void loadFolderIgnores(folderId).then((ignoreLines) => {
      if (!active) return
      setV((old) => ({ ...old, ignoreLines }))
      setIgnoresReady(true)
    }).catch((error) => { if (active) setSaveError(error instanceof Error ? error.message : '无法读取忽略模式') })
    return () => { active = false }
  }, [live, folderId])
  useEffect(() => {
    if (folderId && reopenVersionId === folderId) reopenVersionId = null
  }, [folderId])
  if (folderId && !f) return null

  const set = (patch: Partial<Fields>) => setV((s) => ({ ...s, ...patch }))
  const setShare = (id: string, patch: Partial<ShareRow>) =>
    setShares((s) => ({ ...s, [id]: { ...(s[id] ?? EMPTY_SHARE), ...patch } }))
  const setAllShares = (on: boolean) =>
    setShares((s) => Object.fromEntries(data.devices.map(({ id }) => [id, { ...(s[id] ?? EMPTY_SHARE), on }])))

  /* ---------------- 校验（照原型 validateFolder） ---------------- */
  const problems: { id: string; msg: string }[] = []
  let idErr = ''
  let pathWarn = ''
  let idOk = true
  if (!defaults) {
    const id = v.id.trim()
    const dup = data.folders.some((x) => x.id === id && x.id !== folderId)
    if (!id) {
      idErr = '文件夹 ID 不能为空'
      idOk = false
    } else if (dup) {
      idErr = '已有同名文件夹 ID，必须唯一'
      idOk = false
    }
    if (idErr) problems.push({ id: 'f-id', msg: idErr })
    const p = v.path.trim()
    if (!p) {
      problems.push({ id: 'f-path', msg: '文件夹路径不能为空' })
      idOk = false
    } else {
      const norm = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
      const pp = norm(p)
      const rel = data.folders
        .filter((x) => x.id !== folderId)
        .map((x) => ({ f: x, n: norm(x.path) }))
      const hit = rel.find(({ n }) => pp === n)
      const sub = rel.find(({ n }) => pp.startsWith(n + '/'))
      const par = rel.find(({ n }) => n.startsWith(pp + '/'))
      if (hit) pathWarn = `这个路径已经被文件夹「${hit.f.label || hit.f.id}」使用。`
      else if (sub) pathWarn = `这个路径位于文件夹「${sub.f.label || sub.f.id}」的子目录内，两个文件夹会互相重叠。`
      else if (par) pathWarn = `这个路径是文件夹「${par.f.label || par.f.id}」的父目录，两个文件夹会互相重叠。`
    }
  }
  const numErr = (id: string, raw: string, min: number, label: string, visible: boolean) => {
    if (!visible || raw === '') return
    const n = Number(raw)
    if (Number.isNaN(n) || n < min) problems.push({ id, msg: `${label}不能小于 ${min}` })
  }
  numErr('f-rescan', v.rescan, 0, '完整重新扫描间隔', true)
  numErr('f-disk', v.disk, 0, '最小磁盘空间', true)
  numErr('f-blockpull', v.blockPull, 0, '块索引', true)
  const onVersion = step === 'version'
  const trashOrSimple = v.vtype === 'trashcan' || v.vtype === 'simple'
  numErr('f-v-clean', v.vClean, 0, '清除天数', onVersion && trashOrSimple)
  numErr('f-v-size', v.vSize, 0, '最大总大小', onVersion && trashOrSimple)
  numErr('f-v-keep', v.vKeep, 1, '保留版本数', onVersion && v.vtype === 'simple')
  numErr(
    'f-v-interval',
    v.vInterval,
    0,
    '清理间隔',
    onVersion && (trashOrSimple || v.vtype === 'staggered'),
  )
  numErr('f-xattr-max-single', v.xMaxSingle, 0, '单条上限', true)
  numErr('f-xattr-max-total', v.xMaxTotal, 0, '总大小上限', true)
  const visibleProblems = embedded
    ? problems.filter(({ id }) => id === 'f-id' ? touched.id : id === 'f-path' ? touched.path : true)
    : problems
  const invalid = (id: string) => visibleProblems.some((p) => p.id === id) || undefined
  const checkedShares = Object.entries(shares).filter(([id, r]) => r.on && data.devices.some((d) => d.id === id))
  const pwOk =
    defaults ||
    checkedShares.every(([id]) => {
      const d = data.devices.find((x) => x.id === id)
      return !d?.untrusted || !!shares[id].pw
    })
  const sharedSelected = checkedShares.length > 0
  const valid = problems.length === 0 && pwOk && idOk
  const canSaveHere = step === 'version' || (firstSync && step === 'share')

  const gotoProblem = (id: string) => {
    if (['f-rescan', 'f-disk', 'f-blockpull', 'f-xattr-max-single', 'f-xattr-max-total'].includes(id)) setAdvOpen(true)
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }

  /* ---------------- 保存 / 移除（照原型 saveFolder / removeFolder） ---------------- */
  function collectVersioning(): Versioning {
    const t = v.vtype
    const out: Versioning = { type: t }
    if (trashOrSimple) {
      out.cleanoutDays = Number(v.vClean) || 0
      out.maxSize = Number(v.vSize) || 0
      out.maxSizeUnit = v.vSizeUnit
    }
    if (t === 'simple') out.keep = Number(v.vKeep) || 5
    if (t === 'staggered') out.maxAge = v.vStag || '30d'
    if (t !== 'none' && t !== 'external') {
      out.path = v.vPath.trim()
      out.interval = Number(v.vInterval) || 0
    }
    if (t === 'external') out.cmd = v.vCmd.trim()
    return out
  }

  function collect(): Partial<Folder> {
    const shared: string[] = []
    const enc: string[] = []
    for (const [id, r] of checkedShares) {
      shared.push(id)
      if (r.pw) enc.push(id)
    }
    return {
      label: v.label.trim(),
      group: v.group.trim(),
      id: v.id.trim(),
      path: v.path.trim(),
      type: v.type,
      order: v.order,
      watch: v.watch,
      rescanInterval: Number(v.rescan) || 0,
      minDiskFree: { value: Number(v.disk) || 0, unit: v.diskUnit },
      ignorePerms: v.ignorePerms,
      owner: v.owner,
      xattr: v.xattr,
      xattrFilters: structuredClone(xattrs),
      xattrMaxSingle: Number(v.xMaxSingle) || 0,
      xattrMaxTotal: Number(v.xMaxTotal) || 0,
      blockPull: Number(v.blockPull) || 0,
      versioning: collectVersioning(),
      devices: [selfId(), ...shared],
      encryptedFor: enc,
    }
  }

  function save() {
    if (saving || !canWrite || !valid || !ignoresReady) return
    const c = collect()
    const after = v.ignoreAfter && !editing
    const ignore = v.ignoreLines
    if (live) {
      setSaving(true)
      setSaveError('')
      void saveFolder(c, Object.fromEntries(checkedShares.map(([id, r]) => [id, r.pw])), ignore, editing, defaults)
        .then((ok) => { if (ok) onClose(); else setSaveError('未能完成保存，请检查连接状态或服务错误后重试') })
        .finally(() => setSaving(false))
      return
    }
    if (defaults) {
      mutate((st) => {
        st.data.folderDefaults = { ...c, ignoreLines: ignore }
      })
      onClose()
      toast('已保存文件夹默认值')
      return
    }
    if (editing) {
      const f0 = f!
      mutate((st) => {
        const cur = st.data.folders.find((x) => x.id === f0.id)
        if (!cur) return
        Object.assign(cur, c)
        cur.ignoreLines = ignore
        if (cur.type !== 'receiveonly' && cur.state === 'localadditions') cur.state = 'synced'
        if (!cur.paused && cur.state === 'unshared' && c.devices!.length > 1) cur.state = 'preparing'
        syncFirstSyncMembership(st.data, cur)
      })
      onClose()
      toast(`已保存「${c.label || c.id}」`)
      return
    }
    const id = c.id!
    mutate((st) => {
      const nf = folderBase({ ...c, state: 'starting', progress: 0, lastScan: new Date().toISOString(), ignoreLines: after ? '' : ignore })
      st.data.folders.push(nf)
      syncFirstSyncMembership(st.data, nf)
    })
    revealFolderInList(id)
    simulateFirstSync(id)
    onClose()
    toast(`已添加「${c.label || c.id}」`, {
      label: '撤销',
      run: () => {
        mutate((st) => {
          st.data.folders = st.data.folders.filter((x) => x.id !== id)
          for (const d of st.data.devices) d.folders = d.folders.filter((fid) => fid !== id)
        })
      },
    })
    if (after) {
      const scenario = getScenario()
      setTimeout(
        whileSame(scenario, () => {
          if (!currentFolder(id)) return
          reopenVersionId = id
          pushDialog({ kind: 'folder-form', folderId: id, options: {} })
          toast('现在可以添加忽略模式了')
        }),
        2600,
      )
    }
  }

  function remove() {
    const f0 = f!
    confirm({
      title: '移除文件夹',
      danger: true,
      body: <p>从 Syncthing 中移除「{f0.label || f0.id}」。</p>,
      list: ['不删除任何文件', '停止与所有设备同步', '可用同一 ID 重新添加'],
      okText: '移除',
      onOk: () => {
        if (live) {
          void removeEntity('folders', f0.id).then((ok) => { if (ok) { closeAllDialogs(); closeDrawer() } })
          return
        }
        mutate((st) => {
          st.data.folders = st.data.folders.filter((x) => x.id !== f0.id)
          syncFirstSyncMembership(st.data, f0)
        })
        closeAllDialogs()
        closeDrawer()
        toast('已移除文件夹，文件未受影响')
      },
    })
  }

  /* 输入框按 Enter = 下一步 / 保存（照原型表单级 keydown） */
  const onFormKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    const t = e.target
    if (!(t instanceof HTMLInputElement) || t.type === 'checkbox' || t.type === 'radio') return
    e.preventDefault()
    if (!canWrite || saving) return
    if (embedded && step === 'basic' && !valid) setTouched({ id: true, path: true })
    if (canSaveHere) {
      if (valid && !(firstSync && !sharedSelected)) save()
    } else if (valid) {
      setStep(step === 'basic' ? (defaults ? 'version' : 'share') : 'version')
    }
  }

  const sharedDevices = data.devices.filter((d) => initShared.includes(d.id))
  const unsharedDevices = data.devices.filter((d) => !initShared.includes(d.id))
  const groups = [...new Set(data.folders.map((x) => x.group).filter(Boolean))]

  const shareRow = (d: SystemInfo['devices'][number]) => {
    const row = shares[d.id] ?? EMPTY_SHARE
    const stateText = d.paused ? '已暂停' : d.pending ? '未接受' : d.state.startsWith('connected') ? '已连接' : '已断开连接'
    return (
      <div
        key={d.id}
        className={cn(
          'grid min-h-12 items-center gap-3 border-t border-border-soft px-3 py-2',
          '[grid-template-columns:auto_auto_minmax(0,1fr)_minmax(0,220px)] max-md:[grid-template-columns:auto_auto_minmax(0,1fr)]',
          !row.on && 'text-muted-foreground',
        )}
      >
        <Checkbox
          checked={row.on}
          onCheckedChange={(x) => {
            setShare(d.id, { on: x === true })
          }}
          aria-label={`共享给 ${d.name || shortId(d.id)}`}
          className="ml-1"
        />
        <DeviceIcon id={d.id} kind={d.kind} size={20} />
        <span className="flex min-w-0 flex-col gap-px">
          <b className="truncate font-medium">
            {d.name || shortId(d.id)}
            {d.untrusted && (
              <span className="ml-1.5 rounded-full bg-warn-soft px-1.5 text-2xs font-medium text-warn">不受信任</span>
            )}
          </b>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {stateText}
            {d.untrusted ? ' · 不受信任' : ''}
          </span>
        </span>
        <span className={cn('flex', 'max-md:col-span-full max-md:pl-14')}>
          <Input
            type={row.show ? 'text' : 'password'}
            className="h-8 rounded-r-none text-[13px]"
            placeholder="加密密码"
            aria-label="加密密码"
            disabled={!row.on}
            value={row.pw}
            onChange={(e) => setShare(d.id, { pw: e.target.value })}
          />
          <IconButton
            label="显示密码"
            className="h-8 w-8 rounded-l-none border border-l-0 border-border bg-surface"
            onClick={() => setShare(d.id, { show: !row.show })}
          >
            <Icon name={row.show ? 'eyeOff' : 'eye'} />
          </IconButton>
        </span>
      </div>
    )
  }

  return (
    <FolderFormFrame
      embedded={embedded}
      step={step}
      disabled={!canWrite || saving}
      title={defaults ? '编辑文件夹默认值' : editing && firstSync ? '共享文件夹' : editing ? '编辑文件夹' : '添加文件夹'}
      subtitle={defaults ? '新建文件夹时的预填值。' : '各设备 ID 须完全一致，区分大小写。'}
      size="xl"
      onClose={onClose}
      initialFocusRef={!defaults && step === 'basic' ? labelRef : undefined}
      afterHeader={<StepsBar step={step} onPick={setStep} hidden={defaults ? ['share'] : []} embedded={embedded} />}
      footer={(
        <DialogFooter className={embedded ? 'folder-form-footer' : undefined}>
          {editing && (
            <Button variant="danger-outline" className="mr-auto" disabled={!canWrite || saving} onClick={remove}>
              移除
            </Button>
          )}
          <Button variant={embedded ? 'secondary' : 'ghost'} className={embedded ? 'form-cancel' : undefined} onClick={onClose}>
            {embedded ? '取消' : '关闭'}
          </Button>
          {embedded && <span className="form-step-count">第 {STEP_NUM[step]} 步，共 3 步</span>}
          {(!embedded || step !== 'basic') && (
            <Button variant="secondary" disabled={step === 'basic'} onClick={() => setStep(step === 'version' ? (defaults ? 'basic' : 'share') : 'basic')}>
              上一步
            </Button>
          )}
          {!canSaveHere && (
            <Button
              variant={embedded ? 'default' : 'secondary'}
              disabled={!valid || !canWrite || saving}
              onClick={() => setStep(step === 'basic' ? (defaults ? 'version' : 'share') : 'version')}
            >
              {embedded ? step === 'basic' ? '下一步：选择共享设备 →' : '下一步：文件版本控制 →' : '下一步'}
            </Button>
          )}
          {saveError && <p role="alert" className="mr-auto text-xs text-destructive">{saveError}</p>}
          {canSaveHere && (
            <Button loading={saving} disabled={!valid || !canWrite || saving || !ignoresReady || (firstSync && !sharedSelected)} onClick={save}>
              保存
            </Button>
          )}
        </DialogFooter>
      )}
    >
      <DialogBody className={embedded ? 'folder-form-fields' : undefined}>
        {/* display:contents 的包裹层只承载表单级 Enter 键行为（DialogBody 不透传事件） */}
        <div className="contents" onKeyDown={onFormKeyDown}>
        {visibleProblems.length > 0 && !defaults && (
          <div role="alert" className="rounded-sm bg-destructive-soft px-4 py-3 text-[13px] text-destructive">
            请修正以下问题：
            {visibleProblems.map((p) => (
              <button key={p.id} type="button" onClick={() => gotoProblem(p.id)} className="mr-2 text-inherit underline outline-none">
                {p.msg}
              </button>
            ))}
          </div>
        )}

        {step === 'basic' && (
          <div className={cn(FORM, embedded && 'folder-basic')}>
            {embedded && <h2>基本信息</h2>}
            <div className={cn(FGRID, embedded && 'folder-basic-fields')}>
              <Field label={embedded ? '文件夹名称' : '文件夹标签'} htmlFor="f-label" hidden={defaults} help={embedded ? undefined : '留空显示文件夹 ID。'}>
                <Input
                  ref={labelRef}
                  id="f-label"
                  placeholder="例如：照片"
                  value={v.label}
                  onChange={(e) => set({ label: e.target.value })}
                />
              </Field>
              <Field label="文件夹组" htmlFor="f-group" help="可选。" hidden={embedded}>
                <Input id="f-group" list="group-list" placeholder="可选" value={v.group} onChange={(e) => set({ group: e.target.value })} />
                <datalist id="group-list">
                  {groups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </Field>
              <Field label="文件夹 ID" htmlFor="f-id" required hidden={defaults} error={invalid('f-id') ? idErr : undefined} help={embedded ? '共享设备使用相同的 ID' : '各设备须一致，保存后不可改。'}>
                <Input
                  id="f-id"
                  className="font-mono text-[13px]"
                  placeholder="例如：photos-2026"
                  readOnly={editing}
                  required={!defaults}
                  aria-invalid={invalid('f-id')}
                  value={v.id}
                  onBlur={() => { if (embedded) setTouched((old) => ({ ...old, id: true })) }}
                  onChange={(e) => set({ id: e.target.value })}
                />
              </Field>
              <Field
                className={embedded ? 'folder-path-field' : undefined}
                label={embedded && canPickDirectory ? '本地路径' : '文件夹路径'}
                htmlFor="f-path"
                required
                hidden={defaults}
                error={visibleProblems.find((p) => p.id === 'f-path')?.msg}
                warning={pathWarn || undefined}
                help={embedded ? (live && !canPickDirectory ? '填写 Syncthing 服务所在机器的路径。' : undefined) : live ? '填写服务所在机器的路径，保存后不可改。远端连接请手动填写。' : '保存后不可改。'}
              >
                <div className={cn('flex gap-2', embedded && 'folder-path-row')}>
                  <Input
                    id="f-path"
                    list="path-list"
                    className={cn('font-mono text-[13px]', pathWarn && 'border-warn')}
                    placeholder="例如：~/Pictures/Syncthing/照片"
                    autoComplete="off"
                    readOnly={editing}
                    required={!defaults}
                    aria-invalid={invalid('f-path')}
                    value={v.path}
                    onBlur={() => { if (embedded) setTouched((old) => ({ ...old, path: true })) }}
                    onChange={(e) => set({ path: e.target.value })}
                  />
                  {canPickDirectory && !editing && (
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        const picked = await pickDirectory('选择文件夹路径')
                        if (picked) set({ path: picked })
                      }}
                    >
                      <Icon name="folder" />选择文件夹
                    </Button>
                  )}
                </div>
                <datalist id="path-list">
                  {(live ? data.folders.map((folder) => folder.path) : HOMEPATHS).map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </Field>
            </div>

            {embedded && (
              <div className="folder-basic-sync">
                <Field label="同步方式" help="同步本机与共享设备上的更改">
                  <SimpleSelect
                    value={v.type}
                    onValueChange={(type) => set({ type })}
                    label="同步方式"
                    options={Object.entries(FOLDER_TYPES).map(([value, label]) => ({ value: value as FolderType, label }))}
                  />
                </Field>
                <CheckRow checked={v.watch} onChange={(watch) => set({ watch })} title="监视文件更改" />
              </div>
            )}
            <Fold className={embedded ? 'folder-scan-fold' : undefined} title={embedded ? '高级扫描设置' : '高级'} hint={embedded ? undefined : '监视更改、文件夹类型、拉取顺序、磁盘空间、权限等'} open={advOpen} onOpenChange={setAdvOpen}>
              <div className={FGRID}>
                {embedded && <Field label="文件夹组" htmlFor="f-group-advanced" help="可选。"><Input id="f-group-advanced" value={v.group} onChange={(event) => set({ group: event.target.value })} /></Field>}
                <Field
                  label="文件夹类型"
                  hidden={embedded}
                  help={editing && f!.type === 'receiveencrypted' ? '新建后不可改。' : undefined}
                >
                  <SimpleSelect
                    value={v.type}
                    onValueChange={(t) => set({ type: t })}
                    options={Object.entries(FOLDER_TYPES).map(([value, label]) => ({ value: value as FolderType, label }))}
                    label="文件夹类型"
                    disabled={editing && f!.type === 'receiveencrypted'}
                  />
                </Field>
                <Field label="文件拉取顺序" help="仅发送时不可用。">
                  <SimpleSelect
                    value={v.order}
                    onValueChange={(o) => set({ order: o })}
                    options={Object.entries(PULL_ORDERS).map(([value, label]) => ({ value: value as PullOrder, label }))}
                    label="文件拉取顺序"
                    disabled={v.type === 'sendonly'}
                  />
                </Field>
                <Field label="监视更改" hidden={embedded}>
                  <CheckRow
                    checked={v.watch}
                    onChange={(next) => set({ watch: next })}
                    title="启用"
                    desc="实时发现改动；不可用时回退到周期扫描。"
                    inField
                    className="py-0"
                  />
                </Field>
                <Field label="完整重新扫描间隔（秒）" htmlFor="f-rescan" help="0 表示从不。">
                  <Input id="f-rescan" aria-invalid={invalid('f-rescan')} type="number" min={0} step={1} value={v.rescan} onChange={(e) => set({ rescan: e.target.value })} />
                </Field>
                <Field label="最小磁盘空间" help="低于此值停止拉取。">
                  <div className="flex items-stretch gap-2">
                    <Input id="f-disk" aria-invalid={invalid('f-disk')} type="number" min={0} step={1} className="min-w-0 flex-1" value={v.disk} onChange={(e) => set({ disk: e.target.value })} />
                    <SimpleSelect
                      value={v.diskUnit}
                      onValueChange={(u) => set({ diskUnit: u as DiskUnit })}
                      options={UNIT_OPTIONS}
                      label="单位"
                      side="top"
                      triggerClassName={cn(UNIT_TRIGGER, 'text-[13px]')}
                    />
                  </div>
                </Field>
                <Field label="忽略权限">
                  <CheckRow inField checked={v.ignorePerms} onChange={(next) => set({ ignorePerms: next })} title="忽略权限" desc="不同步权限位。" className="py-0" />
                </Field>
                <Field label="所有权">
                  <RadioGroup value={v.owner} onValueChange={(o) => set({ owner: o as Ownership })} className="gap-0.5">
                    <RadioRow value="none" title="不同步所有权" />
                    <RadioRow value="sync" title="同步所有权" />
                    <RadioRow value="send" title="发送所有权" desc="与「同步所有权」互斥。" />
                  </RadioGroup>
                </Field>
                <Field label="扩展属性">
                  <RadioGroup value={v.xattr} onValueChange={(o) => set({ xattr: o as Ownership })} className="gap-0.5">
                    <RadioRow value="none" title="不同步扩展属性" />
                    <RadioRow value="sync" title="同步扩展属性" />
                    <RadioRow value="send" title="发送扩展属性" />
                  </RadioGroup>
                </Field>
              </div>

              <Field label="扩展属性过滤规则">
                <span className="text-xs text-muted-foreground">勾选「允许」为放行，否则为排除。</span>
                <Table aria-label="扩展属性过滤规则" className="text-[13px]">
                  <thead>
                    <tr>
                      <Th className="w-12 p-2">允许</Th>
                      <Th className="p-2">匹配表达式</Th>
                      <Th className="w-14 p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {xattrs.map((x, i) => (
                      <tr key={i}>
                        <Td className="px-2 py-1">
                          {/* 原型的原生复选框按基线对齐，比行中线略高一点 */}
                          <div className="flex h-8 items-center pl-1">
                            <Checkbox
                              checked={x.allow}
                              onCheckedChange={(next) =>
                                setXattrs((list) => list.map((item, j) => (j === i ? { ...item, allow: next === true } : item)))
                              }
                              aria-label="允许"
                              className="-mt-1"
                            />
                          </div>
                        </Td>
                        <Td className="px-2 py-1">
                          <Input
                            className="h-8 font-mono text-[13px]"
                            value={x.expr}
                            aria-label="匹配表达式"
                            onChange={(e) =>
                              setXattrs((list) => list.map((item, j) => (j === i ? { ...item, expr: e.target.value } : item)))
                            }
                          />
                        </Td>
                        <Td className="px-2 py-1">
                          <IconButton
                            label="删除规则"
                            onClick={() => setXattrs((list) => list.filter((_, j) => j !== i))}
                          >
                            <Icon name="trash" />
                          </IconButton>
                        </Td>
                      </tr>
                    ))}
                    {xattrs.length === 0 && (
                      <tr>
                        <td colSpan={3} className="border-b border-border-soft p-2 text-xs text-muted-foreground">
                          没有规则：不同步任何扩展属性。
                        </td>
                      </tr>
                    )}
                  </tbody>
                </Table>
                <div className={cn(FGRID, 'mt-2')}>
                  <Field label="单条上限" htmlFor="f-xattr-max-single" help="超过则忽略。">
                    <Input id="f-xattr-max-single" aria-invalid={invalid('f-xattr-max-single')} type="number" min={0} value={v.xMaxSingle} onChange={(e) => set({ xMaxSingle: e.target.value })} />
                  </Field>
                  <Field label="总大小上限" htmlFor="f-xattr-max-total">
                    <Input id="f-xattr-max-total" aria-invalid={invalid('f-xattr-max-total')} type="number" min={0} value={v.xMaxTotal} onChange={(e) => set({ xMaxTotal: e.target.value })} />
                  </Field>
                </div>
                <div>
                  <Button variant="secondary" size="sm" onClick={() => setXattrs((list) => [...list, { allow: true, expr: '' }])}>
                    <Icon name="plus" />
                    添加规则
                  </Button>
                </div>
              </Field>

              <Field label="块索引" htmlFor="f-blockpull" help={live ? '此选项尚未接入，保留服务已有值。' : '0 为默认。'}>
                <Input id="f-blockpull" disabled={live} aria-invalid={invalid('f-blockpull')} type="number" min={0} step={1} value={v.blockPull} onChange={(e) => set({ blockPull: e.target.value })} />
              </Field>
            </Fold>
          </div>
        )}

        {step === 'share' && (
          <div className={FORM}>
            <Field label="共享给这些设备">
              <span className="text-xs text-muted-foreground">
                {firstSync ? '至少选择一台设备。不受信任的设备必须填加密密码。' : '不受信任的设备必须填加密密码。'}
              </span>
            </Field>
            {data.devices.length === 0 ? (
              <EmptyState
                icon="devices"
                title="还没有其它设备"
                className="py-6"
                actions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onClose()
                      pushDialog({ kind: 'device-form', deviceId: null, options: { thenFolder: true } })
                    }}
                  >
                    添加远程设备
                  </Button>
                }
              >
                先添加远程设备。
              </EmptyState>
            ) : (
              <div className="flex flex-col overflow-hidden rounded-md border border-border bg-surface">
                <ChkHead title="已共享的设备" tip="取消勾选即停止共享" onAll={() => setAllShares(true)} onNone={() => setAllShares(false)} />
                {sharedDevices.map(shareRow)}
                {unsharedDevices.length > 0 && (
                  <>
                    <ChkHead top title="未共享的设备" tip="勾选即共享" onAll={() => setAllShares(true)} />
                    {unsharedDevices.map(shareRow)}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {step === 'version' && (
          <div className={FORM}>
            <Field label="文件版本控制" help="旧版本保留一段时间，可从「历史版本」恢复。">
              <SimpleSelect
                value={v.vtype}
                onValueChange={(t) => set({ vtype: t as Versioning['type'] })}
                options={[
                  { value: 'none', label: '无' },
                  { value: 'trashcan', label: '回收站' },
                  { value: 'simple', label: '简单' },
                  { value: 'staggered', label: '阶段' },
                  { value: 'external', label: '外部' },
                ]}
                label="文件版本控制"
              />
            </Field>
            {trashOrSimple && (
              <div className={FGRID}>
                <Field label="清除天数" htmlFor="f-v-clean" help="0 为永不清除。">
                  <Input id="f-v-clean" aria-invalid={invalid('f-v-clean')} type="number" min={0} value={v.vClean} onChange={(e) => set({ vClean: e.target.value })} />
                </Field>
                <Field label="最大总大小" help="0 为不限制。">
                  <div className="flex items-stretch gap-2">
                    <Input id="f-v-size" aria-invalid={invalid('f-v-size')} type="number" min={0} className="min-w-0 flex-1" value={v.vSize} onChange={(e) => set({ vSize: e.target.value })} />
                    <SimpleSelect
                      value={v.vSizeUnit}
                      onValueChange={(u) => set({ vSizeUnit: u as SizeUnit })}
                      options={SIZE_OPTIONS}
                      label="单位"
                      side="top"
                      triggerClassName={cn(UNIT_TRIGGER, 'text-[13px]')}
                    />
                  </div>
                </Field>
              </div>
            )}
            {v.vtype === 'simple' && (
              <Field label="保留版本数" htmlFor="f-v-keep" help="至少为 1。">
                <Input id="f-v-keep" aria-invalid={invalid('f-v-keep')} type="number" min={1} value={v.vKeep} onChange={(e) => set({ vKeep: e.target.value })} />
              </Field>
            )}
            {v.vtype === 'staggered' && (
              <Field label="最长保留时间" htmlFor="f-v-stag" help="最近 1 小时每 30 秒一个，当天每小时一个，本周每天一个，本月每周一个。">
                <Input id="f-v-stag" value={v.vStag} onChange={(e) => set({ vStag: e.target.value })} />
              </Field>
            )}
            {(trashOrSimple || v.vtype === 'staggered') && (
              <div className={FGRID}>
                <Field label="历史版本路径" htmlFor="f-v-path" help="留空为 .stversions。">
                  <Input
                    id="f-v-path"
                    className="font-mono text-[13px]"
                    placeholder="留空使用默认 .stversions"
                    value={v.vPath}
                    onChange={(e) => set({ vPath: e.target.value })}
                  />
                </Field>
                <Field label="清理间隔（秒）" htmlFor="f-v-interval" help="0 为不自动清理。">
                  <Input id="f-v-interval" aria-invalid={invalid('f-v-interval')} type="number" min={0} value={v.vInterval} onChange={(e) => set({ vInterval: e.target.value })} />
                </Field>
              </div>
            )}
            {v.vtype === 'external' && (
              <Field label="命令" htmlFor="f-v-cmd" help="留空为内置命令。">
                <Input
                  id="f-v-cmd"
                  className="font-mono text-[13px]"
                  placeholder="留空使用内置命令"
                  value={v.vCmd}
                  onChange={(e) => set({ vCmd: e.target.value })}
                />
              </Field>
            )}

            <Fold title="忽略模式" hint=".stignore，每行一条">
              {!live && !editing && !defaults && (
                <Notice>
                  <Icon name="info" />
                  <span>
                    需先保存文件夹。
                    <label className="ml-1.5 inline-flex cursor-pointer items-start gap-3 py-0">
                      <Checkbox
                        checked={v.ignoreAfter}
                        onCheckedChange={(x) => set({ ignoreAfter: x === true })}
                        aria-label="保存后添加忽略模式"
                        className="mt-[3px]"
                      />
                      保存后添加忽略模式
                    </label>
                  </span>
                </Notice>
              )}
              <Field label=".stignore" htmlFor="f-ignore" help="被忽略的文件不同步。(?d) 允许对方删除时本地也删。">
                <Textarea
                  id="f-ignore"
                  className="field-sizing-fixed min-h-16 leading-[1.6] font-mono text-[13px]"
                  spellCheck={false}
                  placeholder={'// 每行一条规则\n(?d).DS_Store\n*.tmp\n!keep.tmp\nnode_modules/**'}
                  value={v.ignoreLines}
                  onChange={(e) => set({ ignoreLines: e.target.value })}
                />
              </Field>
              <div className="card px-4 py-3">
                <div className="mb-2 text-xs font-semibold text-muted-foreground">语法速查</div>
                <dl className="m-0 grid grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-3 text-xs">
                  <dt className="text-muted-foreground">
                    <code>(?d)</code>
                  </dt>
                  <dd className="m-0">对方删除时本地也删</dd>
                  <dt className="text-muted-foreground">
                    <code>(?i)</code>
                  </dt>
                  <dd className="m-0">不区分大小写</dd>
                  <dt className="text-muted-foreground">
                    <code>!</code>
                  </dt>
                  <dd className="m-0">取反：不忽略匹配的文件</dd>
                  <dt className="text-muted-foreground">
                    <code>*</code>
                  </dt>
                  <dd className="m-0">匹配单层路径中的任意字符</dd>
                  <dt className="text-muted-foreground">
                    <code>**</code>
                  </dt>
                  <dd className="m-0">跨多层目录匹配</dd>
                  <dt className="text-muted-foreground">
                    <code>//</code>
                  </dt>
                  <dd className="m-0">注释，直到行尾</dd>
                </dl>
              </div>
            </Fold>
          </div>
        )}
        </div>
      </DialogBody>
    </FolderFormFrame>
  )
}

function FolderFormFrame({ embedded, step, disabled, children, ...props }: AppDialogProps & { embedded: boolean; step: Step; disabled: boolean }) {
  const fields = <fieldset className="contents" disabled={disabled}>{children}</fieldset>
  if (!embedded) return <AppDialog {...props}>{fields}</AppDialog>
  return (
    <section className="folder-form-page">
      <button type="button" className="text-link form-back" onClick={props.onClose}>
        <Icon name="chev" className="rotate-180" />返回同步概览
      </button>
      <PageHeader title="添加文件夹" description="选择要同步的文件夹" actions={<Button variant="ghost" onClick={props.onClose}>取消</Button>} />
      <div className="form-steps">{props.afterHeader}</div>
      <div className="folder-form-layout">
        {fields}
        <aside className="form-next">
          <h2>{step === 'basic' ? '接下来' : step === 'share' ? '共享给你的设备' : '保护历史版本'}</h2>
          <p><span>1</span>选择共享设备</p>
          <p><span>2</span>设置文件版本控制</p>
          <FolderIllustration />
          <p className="form-next-note">文件保留在你选择的设备上</p>
        </aside>
        {props.footer}
      </div>
    </section>
  )
}

export function FolderFormPage() {
  const navigate = useNavigate()
  return <FolderFormDialog folderId={null} options={{}} embedded onClose={() => navigate('/')} />
}
