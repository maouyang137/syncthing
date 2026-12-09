/* ---------------------------------------------------------------------------
 * 恢复历史版本：按目录的文件树 + 每个文件选要恢复的时间点，多选后批量恢复。
 * 对应原型的 openHistory（xl 宽；打开时先出 500ms 骨架屏）。
 * -------------------------------------------------------------------------- */
import { useEffect, useState } from 'react'
import { useFolder } from '@/store/app'
import { confirm, toast } from '@/store/ui'
import { fmtBytes, relTime } from '@/lib/format'
import type { HistoryEntry } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { EmptyState } from '@/components/shared/layout'
import { SimpleSelect } from '@/components/shared/select'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Radix Select 不允许空字符串值，「不恢复」用哨兵值表示 */
const NONE = 'none'

/** 树的叶子：文件名 + 选中版本的大小 + 时间点选择（原型 .tree .leaf） */
function HistoryLeaf({
  file,
  selected,
  onSelect,
}: {
  file: HistoryEntry
  selected: number | undefined
  onSelect: (v: number | undefined) => void
}) {
  const picked = selected != null ? file.versions[selected] : undefined
  return (
    <div
      role="treeitem"
      aria-selected={picked != null}
      className="grid min-h-[44px] grid-cols-[minmax(0,1fr)_120px_minmax(0,200px)] items-center gap-3 rounded-sm px-2 py-1 hover:bg-surface-2 max-md:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Icon name="file" className={cn('size-4 shrink-0', picked == null && 'text-muted-foreground')} />
        <span
          title={file.name}
          className={cn('min-w-0 truncate font-mono text-[13px]', picked == null && 'text-muted-foreground')}
        >
          {file.name.split('/').pop()}
        </span>
      </div>
      <span className="text-right text-xs whitespace-nowrap text-muted-foreground tabular max-md:hidden">
        {picked ? fmtBytes(picked.size) : ''}
      </span>
      <SimpleSelect
        value={picked != null && selected != null ? String(selected) : NONE}
        onValueChange={(next) => onSelect(next === NONE ? undefined : Number(next))}
        options={[
          { value: NONE, label: '不恢复' },
          ...file.versions.map((v, i) => ({ value: String(i), label: `${relTime(v.at)} · ${fmtBytes(v.size)} · ${v.author}` })),
        ]}
        label={`选择 ${file.name} 要恢复的时间点`}
        triggerClassName="h-8 text-xs"
      />
    </div>
  )
}

export function HistoryDialog({ folderId, onClose }: { folderId: string; onClose: () => void }) {
  const f = useFolder(folderId)
  const [loading, setLoading] = useState(true)
  const [selection, setSelection] = useState<Record<string, number>>({})
  const [nameQ, setNameQ] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  /** 演示：文档文件夹批量恢复时的部分失败结果框 */
  const [fail, setFail] = useState<{ files: string[]; restored: number } | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 500)
    return () => clearTimeout(t)
  }, [])

  const files = f?.history ?? []
  const q = nameQ.trim().toLowerCase()
  const shown = files
    .map((file) => ({
      ...file,
      versions: file.versions.filter(
        (v) => (!from || new Date(v.at) >= new Date(from)) && (!to || new Date(v.at) <= new Date(to + 'T23:59:59')),
      ),
    }))
    .filter((file) => !q || file.name.toLowerCase().includes(q))

  const count = Object.keys(selection).length

  const select = (name: string, v: number | undefined) =>
    setSelection((prev) => {
      const next = { ...prev }
      if (v == null) delete next[name]
      else next[name] = v
      return next
    })

  /** 选最新 / 选最旧：只改当前筛出的文件，其它选择保留（与原型一致） */
  const pickEach = (pick: (file: HistoryEntry) => number | null) =>
    setSelection((prev) => {
      const next = { ...prev }
      for (const file of shown) {
        const idx = pick(file)
        if (idx != null) next[file.name] = idx
      }
      return next
    })

  const restore = () => {
    const n = count
    if (!n) return
    confirm({
      title: '恢复历史版本',
      body: <p>恢复 {n} 个文件。当前版本保留为历史版本。</p>,
      list: Object.keys(selection)
        .slice(0, 5)
        .map((k) => (
          <span key={k} className="font-mono">
            {k}
          </span>
        )),
      term: `恢复 ${n} 个文件？`,
      okText: '恢复',
      onOk: () => {
        const failFiles = n > 1 && f?.id === 'docs' ? ['家庭/保险单.pdf'] : []
        if (failFiles.length) {
          setTimeout(() => setFail({ files: failFiles, restored: n - failFiles.length }), 200)
        } else {
          onClose()
          toast(`已恢复 ${n} 个文件`)
        }
      },
    })
  }

  const byDir = new Map<string, HistoryEntry[]>()
  for (const file of shown) {
    const dir = file.name.includes('/') ? file.name.split('/').slice(0, -1).join('/') : ''
    const list = byDir.get(dir)
    if (list) list.push(file)
    else byDir.set(dir, [file])
  }

  return (
    <AppDialog title={f ? `恢复历史版本 · ${f.label || f.id}` : '恢复历史版本'} size="xl" onClose={onClose}>
      <DialogBody className="gap-4">
        {loading ? (
          <div className="skel">
            {['30%', '70%', '55%', '62%'].map((w) => (
              <div key={w} className="k" style={{ width: w }} />
            ))}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Input
                value={nameQ}
                onChange={(e) => setNameQ(e.target.value)}
                placeholder="按名称过滤"
                aria-label="按名称过滤"
                className="w-auto min-w-[160px]"
              />
              <span aria-hidden="true" className="h-6 w-px bg-border" />
              <label className="text-xs text-muted-foreground">从</label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="开始日期" className="w-auto min-w-[160px]" />
              <label className="text-xs text-muted-foreground">到</label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="结束日期" className="w-auto min-w-[160px]" />
              <span className="flex-1" />
              <Button variant="secondary" size="sm" onClick={() => setSelection({})}>
                全部不恢复
              </Button>
              <Button variant="secondary" size="sm" onClick={() => pickEach((file) => (file.versions[0] ? 0 : null))}>
                选最新
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => pickEach((file) => (file.versions.length ? file.versions.length - 1 : null))}
              >
                选最旧
              </Button>
            </div>
            {!files.length ? (
              <EmptyState icon="history" title="没有历史版本">
                {f && (!f.versioning || f.versioning.type === 'none') ? '未启用文件版本控制。' : '还没有文件被覆盖。'}
              </EmptyState>
            ) : !shown.length ? (
              <EmptyState title="没有匹配的文件" className="py-6" />
            ) : (
              <div className="card px-3 py-2">
                <div role="tree" className="flex flex-col">
                  {[...byDir.entries()].map(([dir, group]) =>
                    dir ? (
                      <details key={dir} open role="treeitem" className="group">
                        <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-sm px-2 outline-none hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                          <Icon name="folderOpen" className="size-4 shrink-0 text-accent-foreground" />
                          <Icon
                            name="chev"
                            className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90"
                          />
                          <span className="min-w-0 truncate">{dir}</span>
                          <span className="text-xs text-muted-foreground">{group.length}</span>
                        </summary>
                        <div role="group" className="ml-5 flex flex-col border-l border-border-soft pl-2">
                          {group.map((file) => (
                            <HistoryLeaf
                              key={file.name}
                              file={file}
                              selected={selection[file.name]}
                              onSelect={(v) => select(file.name, v)}
                            />
                          ))}
                        </div>
                      </details>
                    ) : (
                      group.map((file) => (
                        <HistoryLeaf key={file.name} file={file} selected={selection[file.name]} onSelect={(v) => select(file.name, v)} />
                      ))
                    ),
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          关闭
        </Button>
        <Button disabled={!count} onClick={restore}>
          {count ? `恢复 ${count} 个文件` : '恢复'}
        </Button>
      </DialogFooter>
      {fail && (
        <AppDialog title="部分文件恢复失败" size="sm" onClose={onClose}>
          <DialogBody className="gap-4">
            <div className="flex flex-col gap-1">
              {fail.files.map((x) => (
                <div key={x} className="flex items-center gap-2 rounded-sm bg-destructive-soft px-3 py-2 text-[13px]">
                  <Icon name="alert" className="size-4 shrink-0 text-destructive" />
                  <span className="min-w-0 flex-1 font-mono text-xs wrap-anywhere">{x}</span>
                  <span>权限被拒绝</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">其余 {fail.restored} 个已恢复。</p>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={onClose}>
              关闭
            </Button>
          </DialogFooter>
        </AppDialog>
      )}
    </AppDialog>
  )
}
