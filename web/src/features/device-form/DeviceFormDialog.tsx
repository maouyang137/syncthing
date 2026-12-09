/* ---------------------------------------------------------------------------
 * 添加 / 编辑远程设备向导：基本 → 共享两步（ID 无效时不能进入共享步骤）。
 * defaults 模式编辑「设备默认值」：隐藏 ID / 名称 / 组 / 共享步骤。
 * 首次同步引导（firstSync）在没有文件夹时跳过共享步骤。
 * 结构与文案逐项取自原型 #dlg-device（L1741–1805）与 openDeviceForm 一族。
 * -------------------------------------------------------------------------- */
import { useRef, useState, type KeyboardEvent } from 'react'
import { currentDevice, getScenario, isLive, mutate, useIsLive, useSystem } from '@/store/app'
import { closeAllDialogs, closeDrawer, confirm, pushDialog, toast, type DeviceFormOptions } from '@/store/ui'
import { IDS, deviceBase } from '@/data/demo'
import { shortId } from '@/lib/format'
import { removeEntity, saveDevice } from '@/services/runtime'
import { isValidDeviceId, normalizeDeviceId } from '@/lib/hash'
import { copyText } from '@/lib/clipboard'
import { COMPRESSION } from '@/lib/labels'
import type { Compression, Device, FolderType, SystemInfo } from '@/lib/types'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { EmptyState, Field, Fold } from '@/components/shared/layout'
import { IconButton, TextButton } from '@/components/shared/primitives'
import { FolderTypeIcon, Icon } from '@/components/shared/icons'
import { SimpleSelect } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Step = 'basic' | 'share'

interface Fields {
  id: string
  name: string
  group: string
  addr: string
  compress: Compression
  conn: string
  rx: string
  tx: string
  untrusted: boolean
  introducer: boolean
  autoAccept: boolean
}

interface ShareRow {
  on: boolean
  pw: string
  show: boolean
}

const STEP_LABEL: Record<Step, string> = { basic: '基本', share: '共享' }
const STEP_NUM: Record<Step, number> = { basic: 1, share: 2 }
const FORM = 'flex flex-col gap-4'
const DGRID = 'grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,144px),1fr))]'

function initFields(d: Device | null, defaults?: Partial<Device>): Fields {
  const source = d ?? defaults
  return {
    id: d?.id ?? '',
    name: d?.name ?? '',
    group: d?.group ?? '',
    addr: source?.addresses?.join(', ') ?? 'dynamic',
    compress: source?.compression ?? 'metadata',
    conn: String(source?.configuredConnections ?? source?.connections ?? 0),
    rx: String(source?.limitDown ?? 0),
    tx: String(source?.limitUp ?? 0),
    untrusted: source?.untrusted ?? false,
    introducer: source?.introducer ?? false,
    autoAccept: source?.autoAccept ?? false,
  }
}

function initShares(d: Device | null, folders: SystemInfo['folders']): Record<string, ShareRow> {
  const rows: Record<string, ShareRow> = {}
  for (const f of folders) {
    rows[f.id] = { on: !!d?.folders.includes(f.id), pw: isLive() && d ? f.encryptionPasswords?.[d.id] || '' : '', show: false }
  }
  return rows
}

/** 场景没变才执行（切换场景后旧定时器作废） */
function whileSame(scenario: string, fn: () => void) {
  return () => {
    if (getScenario() === scenario) fn()
  }
}

function StepsBar({ step, onPick, single }: { step: Step; onPick: (s: Step) => void; single: boolean }) {
  return (
    <div role="tablist" aria-label="向导步骤" className="flex items-center gap-2 border-b border-border px-6">
      {(['basic', 'share'] as Step[])
        .filter((s) => !(single && s === 'share'))
        .map((s) => {
          const selected = s === step
          const done = !selected && s === 'basic'
          return (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onPick(s)}
              className={cn(
                '-mb-px flex h-11 items-center gap-2 border-b-2 px-2 text-sm font-medium whitespace-nowrap outline-none',
                selected ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'inline-flex size-5 items-center justify-center rounded-full text-2xs',
                  selected ? 'bg-primary text-primary-foreground' : done ? 'bg-ok-soft text-ok' : 'bg-surface-3 text-foreground-2',
                )}
              >
                {STEP_NUM[s]}
              </span>
              {STEP_LABEL[s]}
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

/* 设备 ID 右侧的 36px 方形动作按钮（复制 / 邮件 / 短信 / 二维码） */
function IdAction({ label, title, icon, onClick }: { label: string; title: string; icon: 'copy' | 'mail' | 'sms' | 'qrId'; onClick: () => void }) {
  return (
    <IconButton
      label={label}
      title={title}
      onClick={onClick}
      className="size-9 rounded-sm border border-border bg-transparent"
    >
      <Icon name={icon} />
    </IconButton>
  )
}

export function DeviceFormDialog({
  deviceId,
  options,
  onClose,
}: {
  deviceId: string | null
  options: DeviceFormOptions
  onClose: () => void
}) {
  const data = useSystem()
  const live = useIsLive()
  const d = deviceId ? data.devices.find((x) => x.id === deviceId) : undefined
  const editing = !!d
  const defaults = !deviceId && !!options.defaults
  const firstSync = !defaults && !editing && !!options.firstSync && !!data.firstSync
  const skipShare = firstSync && data.folders.length === 0
  const single = defaults || skipShare
  const [v, setV] = useState<Fields>(() => initFields(d ?? null, data.deviceDefaults))
  const [shares, setShares] = useState<Record<string, ShareRow>>(() => initShares(d ?? null, data.folders))
  const [initShared] = useState<string[]>(() => (d ? [...d.folders] : []))
  const [step, setStep] = useState<Step>('basic')
  const idRef = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  if (deviceId && !d) return null

  const set = (patch: Partial<Fields>) => setV((s) => ({ ...s, ...patch }))
  const setShare = (id: string, patch: Partial<ShareRow>) =>
    setShares((s) => ({ ...s, [id]: { ...s[id], ...patch } }))
  const setAllShares = (on: boolean) =>
    setShares((s) => Object.fromEntries(Object.entries(s).map(([k, r]) => [k, { ...r, on }])))

  /* ---------------- 校验（照原型 validateDevice） ---------------- */
  const problems: { id: string; msg: string }[] = []
  let idErr = ''
  let idOk = true
  if (!defaults) {
    const id = v.id.trim()
    const dup = data.devices.some((x) => x.id === id && x.id !== deviceId)
    if (!id) {
      idErr = '设备 ID 不能为空'
      idOk = false
    } else if (!isValidDeviceId(id)) {
      idErr = '设备 ID 格式不正确：应为 52 或 56 位大写字母数字（不含 0、1、O、L）'
      idOk = false
    } else if (dup) {
      idErr = '这台设备已经添加过了'
      idOk = false
    } else if (id.replace(/-/g, '') === data.id.replace(/-/g, '')) {
      idErr = '这是本机自己的设备 ID'
      idOk = false
    }
    if (idErr) problems.push({ id: 'd-id', msg: idErr })
  }
  const checkedShares = Object.entries(shares).filter(([, r]) => r.on)
  const pwOk =
    defaults ||
    !v.untrusted ||
    checkedShares.every(([id]) => !!shares[id].pw)
  const valid = problems.length === 0 && pwOk && idOk
  const canSaveHere = single || step === 'share'

  const gotoProblem = (id: string) => {
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }

  const pickStep = (s: Step) => {
    // 照原型：ID 无效时不允许进入共享步骤，只显示校验错误（校验在这里是实时派生的）
    if (s === 'share' && !defaults && !skipShare && !(v.id.trim() && isValidDeviceId(v.id.trim()))) return
    setStep(s)
  }

  /* ID 为空时的动作提示（照原型 handleAct 的 dev-copy / dev-share-* / dev-qr） */
  function withId(fn: (id: string) => void) {
    const raw = v.id.trim()
    if (!raw) {
      toast('先输入设备 ID')
      return
    }
    fn(raw)
  }

  /* ---------------- 保存 / 移除（照原型 saveDevice / removeDevice） ---------------- */
  function save() {
    if (saving) return
    const flds = checkedShares.map(([id]) => id)
    const enc = checkedShares.filter(([, r]) => r.pw).map(([id]) => id)
    const common = {
      compression: v.compress,
      connections: Number(v.conn) || 0,
      limitDown: Number(v.rx) || 0,
      limitUp: Number(v.tx) || 0,
      untrusted: v.untrusted,
      introducer: v.introducer,
      autoAccept: v.autoAccept,
    }
    const addresses = v.addr.split(',').map((x) => x.trim()).filter(Boolean)
    if (!addresses.length) addresses.push('dynamic')
    if (live) {
      setSaving(true)
      setSaveError('')
      void saveDevice({ id: normalizeDeviceId(v.id.trim()), name: v.name.trim(), group: v.group.trim(), addresses, ...common },
        flds, Object.fromEntries(checkedShares.map(([id, r]) => [id, r.pw])), editing, defaults)
        .then((ok) => { if (ok) onClose(); else setSaveError('未能完成保存，请检查连接状态或服务错误后重试') })
        .finally(() => setSaving(false))
      return
    }
    if (defaults) {
      mutate((st) => {
        st.data.deviceDefaults = { ...common, addresses }
      })
      onClose()
      toast('已保存设备默认值')
      return
    }
    const id = normalizeDeviceId(v.id.trim())
    const name = v.name.trim()
    if (editing) {
      const d0 = d!
      mutate((st) => {
        const cur = st.data.devices.find((x) => x.id === d0.id)
        if (!cur) return
        Object.assign(cur, { id, name, group: v.group.trim(), addresses, folders: flds, ...common })
        st.data.folders.forEach((f) => {
          if (flds.includes(f.id) && !f.devices.includes(cur.id)) f.devices.push(cur.id)
          if (!flds.includes(f.id)) f.devices = f.devices.filter((x) => x !== cur.id)
          if (enc.includes(f.id) && !f.encryptedFor.includes(cur.id)) f.encryptedFor.push(cur.id)
        })
      })
      onClose()
      toast(`已保存「${name || shortId(id)}」`)
      return
    }
    mutate((st) => {
      const nd = deviceBase({ id, name, group: v.group.trim(), addresses, folders: flds, state: 'disconnected', seen: '1970-01-01T00:00:00Z', ...common })
      st.data.devices.push(nd)
      for (const fid of flds) {
        const f = st.data.folders.find((x) => x.id === fid)
        if (f && !f.devices.includes(nd.id)) f.devices.push(nd.id)
      }
    })
    onClose()
    toast(`已添加「${name || shortId(id)}」，等待对方也添加你`, {
      label: '撤销',
      run: () => {
        mutate((st) => {
          st.data.devices = st.data.devices.filter((x) => x.id !== id)
          st.data.folders.forEach((f) => {
            f.devices = f.devices.filter((x) => x !== id)
          })
        })
      },
    })
    const scenario = getScenario()
    setTimeout(
      whileSame(scenario, () => {
        const cur = currentDevice(id)
        if (cur && cur.state === 'disconnected' && !cur.dialError) {
          mutate((st) => {
            const x = st.data.devices.find((dv) => dv.id === id)
            if (!x) return
            x.state = 'connectedSynced'
            x.connType = 'tcp-lan'
            x.address = '192.168.1.61:22000'
            x.seen = new Date().toISOString()
          })
        }
      }),
      3500,
    )
    if (options.thenFolder) {
      setTimeout(
        whileSame(scenario, () => {
          pushDialog({ kind: 'folder-form', folderId: null, options: { firstSync: true } })
        }),
        400,
      )
    }
  }

  function remove() {
    const d0 = d!
    confirm({
      title: '移除设备',
      danger: true,
      body: <p>从 Syncthing 中移除「{d0.name || shortId(d0.id)}」。</p>,
      list: ['不再连接，不再收到它的共享', '不删除任何文件', '若由中介介绍，可能被重新引入'],
      okText: '移除',
      onOk: () => {
        if (live) {
          void removeEntity('devices', d0.id).then((ok) => { if (ok) { closeAllDialogs(); closeDrawer() } })
          return
        }
        mutate((st) => {
          st.data.devices = st.data.devices.filter((x) => x.id !== d0.id)
          st.data.folders.forEach((f) => {
            f.devices = f.devices.filter((x) => x !== d0.id)
          })
        })
        closeAllDialogs()
        closeDrawer()
        toast('已移除设备')
      },
    })
  }

  /* 输入框按 Enter = 下一步 / 保存（照原型表单级 keydown） */
  const onFormKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    const t = e.target
    if (!(t instanceof HTMLInputElement) || t.type === 'checkbox' || t.type === 'radio') return
    e.preventDefault()
    if (canSaveHere) {
      if (valid) save()
    } else if (valid) {
      setStep('share')
    }
  }

  const sharedFolders = data.folders.filter((f) => initShared.includes(f.id))
  const unsharedFolders = data.folders.filter((f) => !initShared.includes(f.id))
  const groups = [...new Set(data.devices.map((x) => x.group).filter(Boolean))]
  const nearby = (live ? [] : [
    { id: IDS.tablet, name: '平板' },
    { id: IDS.nas, name: 'NAS' },
  ]).filter(
    (x) =>
      !data.devices.some((dd) => dd.id === x.id) &&
      !(d && d.id === x.id) &&
      (!firstSync || (isValidDeviceId(x.id) && normalizeDeviceId(x.id) !== normalizeDeviceId(data.id))),
  )
  const pwPlaceholder = v.untrusted ? '加密密码（必填）' : '加密密码'

  const shareRow = (f: SystemInfo['folders'][number]) => {
    const row = shares[f.id]
    return (
      <div
        key={f.id}
        className={cn(
          'grid min-h-12 items-center gap-3 border-t border-border-soft px-3 py-2',
          '[grid-template-columns:auto_auto_minmax(0,1fr)_minmax(0,220px)] max-md:[grid-template-columns:auto_auto_minmax(0,1fr)]',
          !row.on && 'text-muted-foreground',
        )}
      >
        <Checkbox
          checked={row.on}
          onCheckedChange={(x) => setShare(f.id, { on: x === true })}
          aria-label={`共享 ${f.label || f.id}`}
          className="ml-1"
        />
        <FolderTypeIcon type={f.type as FolderType} className="size-3.5 text-foreground-2" />
        <span className="flex min-w-0 flex-col gap-px">
          <b className="truncate font-medium">{f.label || f.id}</b>
          <span className="font-mono text-xs wrap-anywhere text-muted-foreground">{f.id}</span>
        </span>
        <span className={cn('flex', 'max-md:col-span-full max-md:pl-14')}>
          <Input
            type={row.show ? 'text' : 'password'}
            className="h-8 rounded-r-none text-[13px]"
            placeholder={pwPlaceholder}
            aria-label="加密密码"
            disabled={!row.on}
            value={row.pw}
            onChange={(e) => setShare(f.id, { pw: e.target.value })}
          />
          <IconButton
            label="显示密码"
            className="h-8 w-8 rounded-l-none border border-l-0 border-border bg-surface"
            onClick={() => setShare(f.id, { show: !row.show })}
          >
            <Icon name={row.show ? 'eyeOff' : 'eye'} />
          </IconButton>
        </span>
      </div>
    )
  }

  return (
    <AppDialog
      title={defaults ? '编辑设备默认值' : editing ? '编辑远程设备' : '添加远程设备'}
      subtitle={defaults ? '新建远程设备时的预填值。' : '对方也需添加你，才会连接。'}
      size="lg"
      onClose={onClose}
      initialFocusRef={!defaults ? idRef : undefined}
      afterHeader={<StepsBar step={step} onPick={pickStep} single={single} />}
    >
      <DialogBody>
        {/* display:contents 的包裹层只承载表单级 Enter 键行为（DialogBody 不透传事件） */}
        <div className="contents" onKeyDown={onFormKeyDown}>
        {problems.length > 0 && !defaults && (
          <div role="alert" className="rounded-sm bg-destructive-soft px-4 py-3 text-[13px] text-destructive">
            请修正以下问题：
            {problems.map((p) => (
              <button key={p.id} type="button" onClick={() => gotoProblem(p.id)} className="mr-2 text-inherit underline outline-none">
                {p.msg}
              </button>
            ))}
          </div>
        )}

        {step === 'basic' && (
          <div className={FORM}>
            <Field label="设备 ID" htmlFor="d-id" required readOnly={editing} error={idErr || undefined} help="也接受 52 位无短横线格式。" hidden={defaults}>
              <div className="flex min-w-0 flex-wrap items-stretch gap-2">
                <Input
                  ref={idRef}
                  id="d-id"
                  className="min-w-48 [flex:1_1_min(100%,12rem)] font-mono text-[13px]"
                  placeholder="P56IOI7-MZJNU2Y-..."
                  autoComplete="off"
                  spellCheck={false}
                  readOnly={editing}
                  aria-invalid={idErr ? true : undefined}
                  value={v.id}
                  onChange={(e) => set({ id: e.target.value })}
                  onBlur={() => {
                    const raw = v.id.trim()
                    if (raw && isValidDeviceId(raw)) set({ id: normalizeDeviceId(raw) })
                  }}
                />
                <div className="flex flex-none flex-wrap items-stretch gap-0.5">
                  <IdAction label="复制设备 ID" title="复制" icon="copy" onClick={() => withId((id) => void copyText(id))} />
                  <IdAction
                    label="邮件分享设备 ID"
                    title="邮件分享"
                    icon="mail"
                    onClick={() => withId((id) => pushDialog({ kind: 'share', channel: 'mail', target: normalizeDeviceId(id) }))}
                  />
                  <IdAction
                    label="短信分享设备 ID"
                    title="短信分享"
                    icon="sms"
                    onClick={() => withId((id) => pushDialog({ kind: 'share', channel: 'sms', target: normalizeDeviceId(id) }))}
                  />
                  <IdAction
                    label="显示设备 ID 二维码"
                    title="二维码"
                    icon="qrId"
                    onClick={() => withId((id) => pushDialog({ kind: 'show-id', target: normalizeDeviceId(id) }))}
                  />
                </div>
              </div>
            </Field>

            {!defaults && !editing && nearby.length > 0 && (
              <Field label="附近发现的设备">
                <span className="text-xs text-muted-foreground">点击填入。</span>
                <div className="flex flex-col overflow-hidden rounded-md border border-border bg-surface">
                  {nearby.map((x) => (
                    <div key={x.id} className="grid items-center gap-3 border-t border-border-soft px-3 py-2 first:border-t-0 [grid-template-columns:auto_minmax(0,1fr)]">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          const patch: Partial<Fields> = { id: x.id }
                          if (!v.name) patch.name = x.name
                          set(patch)
                        }}
                      >
                        选择
                      </Button>
                      <span className="flex min-w-0 flex-col gap-px">
                        <b className="truncate font-medium">{x.name}</b>
                        <span className="font-mono text-xs wrap-anywhere text-muted-foreground">{x.id}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </Field>
            )}

            <div className={DGRID}>
              <Field label="设备名" htmlFor="d-name" hidden={defaults}>
                <Input id="d-name" placeholder="例如：家里的台式机" value={v.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field label="设备组" htmlFor="d-group" help="可选。" hidden={defaults}>
                <Input id="d-group" list="dgroup-list" placeholder="可选" value={v.group} onChange={(e) => set({ group: e.target.value })} />
                <datalist id="dgroup-list">
                  {groups.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </Field>
            </div>

            <Fold title="高级" hint="地址、压缩、连接数、速率限制、不受信任">
              <div className={DGRID}>
                <Field label="地址" htmlFor="d-addr" help="dynamic 为自动发现；多个用逗号分隔。">
                  <Input id="d-addr" className="font-mono text-[13px]" value={v.addr} onChange={(e) => set({ addr: e.target.value })} />
                </Field>
                <Field label="压缩" help="元数据总会压缩。">
                  <SimpleSelect
                    value={v.compress}
                    onValueChange={(c) => set({ compress: c as Compression })}
                    options={Object.entries(COMPRESSION).map(([value, label]) => ({ value: value as Compression, label }))}
                    label="压缩"
                  />
                </Field>
                <Field label="连接数" htmlFor="d-conn" help="0 为默认。">
                  <Input id="d-conn" type="number" min={0} value={v.conn} onChange={(e) => set({ conn: e.target.value })} />
                </Field>
              </div>
              <fieldset className="flex min-w-0 flex-col gap-1.5">
                {/* legend 不参与 flex 布局，间距要自己给 */}
                <legend className="mb-1.5 text-[13px] leading-[1.5] font-semibold">设备速率限制</legend>
                <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,208px),1fr))]">
                  <div className="flex items-stretch gap-2">
                    <Input id="d-rx" type="number" min={0} className="min-w-0 flex-1" aria-describedby="device-rate-hint" value={v.rx} onChange={(e) => set({ rx: e.target.value })} />
                    <label htmlFor="d-rx" className="inline-flex flex-none items-center whitespace-nowrap rounded-sm border border-border bg-surface-2 px-3 text-[13px] text-muted-foreground">
                      接收 KiB/s
                    </label>
                  </div>
                  <div className="flex items-stretch gap-2">
                    <Input id="d-tx" type="number" min={0} className="min-w-0 flex-1" aria-describedby="device-rate-hint" value={v.tx} onChange={(e) => set({ tx: e.target.value })} />
                    <label htmlFor="d-tx" className="inline-flex flex-none items-center whitespace-nowrap rounded-sm border border-border bg-surface-2 px-3 text-[13px] text-muted-foreground">
                      发送 KiB/s
                    </label>
                  </div>
                </div>
                <span id="device-rate-hint" className="text-xs text-muted-foreground">
                  0 为不限。
                </span>
              </fieldset>
              <CheckRow
                checked={v.untrusted}
                onChange={(next) => set({ untrusted: next })}
                title="不受信任"
                desc="共享给它的文件夹必须填加密密码。"
                danger
              />
            </Fold>
          </div>
        )}

        {step === 'share' && (
          <div className={FORM}>
            <Field label="共享选项">
              <CheckRow inField checked={v.introducer} onChange={(next) => set({ introducer: next })} title="作为中介" desc="它介绍的设备自动添加。" />
              <CheckRow inField checked={v.autoAccept} onChange={(next) => set({ autoAccept: next })} title="自动接受" desc="它发来的文件夹自动共享。" />
            </Field>
            <Field label="与本机共享的文件夹">
              <span className="text-xs text-muted-foreground">勾选即共享。</span>
            </Field>
            {data.folders.length === 0 ? (
              <EmptyState
                icon="folder"
                title="还没有文件夹"
                className="py-6"
                actions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onClose()
                      pushDialog({ kind: 'folder-form', folderId: null, options: {} })
                    }}
                  >
                    添加文件夹
                  </Button>
                }
              >
                先添加文件夹。
              </EmptyState>
            ) : (
              <div className="flex flex-col overflow-hidden rounded-md border border-border bg-surface">
                <ChkHead title="已共享的文件夹" tip="取消勾选即停止共享" onAll={() => setAllShares(true)} onNone={() => setAllShares(false)} />
                {sharedFolders.map(shareRow)}
                {unsharedFolders.length > 0 && (
                  <>
                    <ChkHead top title="未共享的文件夹" tip="勾选即共享" onAll={() => setAllShares(true)} />
                    {unsharedFolders.map(shareRow)}
                  </>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </DialogBody>
      <DialogFooter>
        {editing && (
          <Button variant="danger-outline" className="mr-auto" onClick={remove}>
            移除
          </Button>
        )}
        <Button variant="ghost" onClick={onClose}>
          关闭
        </Button>
        {!skipShare && (
          <Button variant="secondary" disabled={step === 'basic'} onClick={() => setStep('basic')}>
            上一步
          </Button>
        )}
        {!single && step !== 'share' && (
          <Button variant="secondary" disabled={!valid} onClick={() => setStep('share')}>
            下一步
          </Button>
        )}
        {saveError && <p role="alert" className="mr-auto text-xs text-destructive">{saveError}</p>}
        {canSaveHere && <>
          <Button loading={saving} disabled={!valid} onClick={save}>
            保存
          </Button>
        </>}
      </DialogFooter>
    </AppDialog>
  )
}
