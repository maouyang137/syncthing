/* ---------------------------------------------------------------------------
 * 明细表对话框：未同步 / 失败的项目 / 本地更改 / 对方需要的项目 / 最近更改。
 * 对应原型的 openTableDialog 系列（dlg-generic，lg 宽，底部「关闭」+ 动作按钮）。
 * -------------------------------------------------------------------------- */
import { useState, type ReactNode } from 'react'
import { useFolder, useSystem, mutate } from '@/store/app'
import { toast } from '@/store/ui'
import { ago, fmtBytes, fmtTime, relTime } from '@/lib/format'
import { ACTION_LABEL, TYPE_LABEL } from '@/lib/labels'
import type { Device, Folder, NeededItem } from '@/lib/types'
import { confirmRevert, rescanFolder } from '@/features/folders/actions'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { EmptyState, Pager, Table, Td, Th } from '@/components/shared/layout'
import { Notice } from '@/components/shared/primitives'
import { StatusTag } from '@/components/shared/Status'
import { SimpleSelect } from '@/components/shared/select'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** 表对话框骨架：lg 宽、底部「关闭」+ 额外按钮（对应原型 #dlg-generic） */
function TableDialogFrame({
  title,
  onClose,
  extraFooter,
  children,
}: {
  title: string
  onClose: () => void
  extraFooter?: ReactNode
  children: ReactNode
}) {
  return (
    <AppDialog title={title} size="lg" onClose={onClose}>
      <DialogBody className="gap-4">{children}</DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          关闭
        </Button>
        {extraFooter}
      </DialogFooter>
    </AppDialog>
  )
}

/** 未同步的项目：分页表 + 排队项可置顶（原型 openNeeded） */
export function NeededDialog({ folderId, onClose }: { folderId: string; onClose: () => void }) {
  const f = useFolder(folderId)
  const sys = useSystem()
  const [page, setPage] = useState(1)
  const [per, setPer] = useState(10)

  const all = f?.needed ?? []
  const total = all.length
  const maxPage = Math.max(1, Math.ceil(total / per))
  const cur = Math.min(page, maxPage)
  const peerOff = !!f && f.devices.some((id) => sys.devices.find((d) => d.id === id)?.state === 'disconnected')

  const pinTop = (n: NeededItem) => {
    mutate((st) => {
      const fo = st.data.folders.find((x) => x.id === folderId)
      if (fo) fo.needed = [n, ...fo.needed.filter((x) => x !== n)]
    })
    toast('已置顶 ' + n.name)
  }

  return (
    <TableDialogFrame
      title={f ? `未同步的项目 · ${f.label || f.id}` : '未同步的项目'}
      onClose={onClose}
      extraFooter={
        <Button
          variant="secondary"
          onClick={() => {
            onClose()
            rescanFolder(folderId)
          }}
        >
          重新扫描
        </Button>
      }
    >
      {!f || !total ? (
        <EmptyState icon="check" title="没有未同步的项目" />
      ) : (
        <>
          <Notice>
            <Icon name="info" />
            <span>
              {total} 项 · 剩余 <b>{fmtBytes(f.need.bytes)}</b>
              {peerOff && ' · 对方已断开，连接后继续'}
            </span>
          </Notice>
          <div className="card overflow-hidden">
            <Table aria-label="未同步的项目">
              <thead>
                <tr>
                  <Th>动作</Th>
                  <Th>文件名</Th>
                  <Th>大小 / 进度</Th>
                  <Th aria-label="操作" />
                </tr>
              </thead>
              <tbody>
                {all.slice((cur - 1) * per, cur * per).map((n) => (
                  <tr key={n.name}>
                    <Td>
                      <StatusTag tone="outline">{ACTION_LABEL[n.action] ?? n.action}</StatusTag>
                    </Td>
                    <Td mono>{n.name}</Td>
                    <Td>
                      <div className="text-xs">
                        <b>{fmtBytes(n.size)}</b>
                        {n.status && <span className="text-muted-foreground"> · {n.status}</span>}
                      </div>
                      {!!n.progress && (
                        <>
                          <div className="progress mt-1 max-w-[160px]">
                            <i style={{ width: `${n.progress}%` }} />
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            已下载 {fmtBytes((n.size * n.progress) / 100)} · 已复用 12% · 从原文件复制 8% · 从别处复制 20% ·
                            下载中 {n.progress}%
                          </div>
                        </>
                      )}
                    </Td>
                    <Td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {n.queued ? (
                          <Button variant="secondary" size="sm" onClick={() => pinTop(n)}>
                            <Icon name="arrowUp" />
                            置顶
                          </Button>
                        ) : n.status === '下载中' ? (
                          <span className="text-xs text-muted-foreground">下载中</span>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pager>
              <span>
                第 {cur} / {maxPage} 页 · 共 {total} 项
              </span>
              <span className="flex-1" />
              <span className="text-xs text-muted-foreground">每页</span>
              <SimpleSelect
                value={String(per)}
                onValueChange={(v) => {
                  setPer(Number(v))
                  setPage(1)
                }}
                options={[10, 25, 50].map((n) => ({ value: String(n), label: `${n} 条` }))}
                label="每页条数"
                triggerClassName="w-auto"
              />
              <Button variant="secondary" size="sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>
                上一页
              </Button>
              <Button variant="secondary" size="sm" disabled={cur >= maxPage} onClick={() => setPage(cur + 1)}>
                下一页
              </Button>
            </Pager>
          </div>
        </>
      )}
    </TableDialogFrame>
  )
}

/** 失败的项目：路径 + 错误原因（原型 openFailed） */
export function FailedDialog({ folderId, onClose }: { folderId: string; onClose: () => void }) {
  const f = useFolder(folderId)
  const items = f?.failedItems ?? []
  return (
    <TableDialogFrame
      title={f ? `失败的项目 · ${f.label || f.id}` : '失败的项目'}
      onClose={onClose}
      extraFooter={
        <Button
          variant="secondary"
          onClick={() => {
            onClose()
            rescanFolder(folderId)
          }}
        >
          重新扫描
        </Button>
      }
    >
      <Notice tone="warn">
        <Icon name="info" />
        <span>下次同步时自动重试。</span>
      </Notice>
      {items.length ? (
        <Table aria-label="失败的项目">
          <thead>
            <tr>
              <Th>路径</Th>
              <Th>错误原因</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.path}>
                <Td mono>{x.path}</Td>
                <Td>
                  <span className="text-destructive">{x.error}</span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="check" title="没有失败的项目" />
      )}
    </TableDialogFrame>
  )
}

/** 本地更改的项目：仅接收文件夹的本机改动（原型 openLocalChanges） */
export function LocalChangesDialog({ folderId, onClose }: { folderId: string; onClose: () => void }) {
  const f = useFolder(folderId)
  const items = f?.localAdditions ?? []
  return (
    <TableDialogFrame
      title={f ? `本地更改的项目 · ${f.label || f.id}` : '本地更改的项目'}
      onClose={onClose}
      extraFooter={
        <Button
          variant="danger-outline"
          disabled={!f || !f.localChanged.items}
          onClick={() => {
            onClose()
            confirmRevert(folderId)
          }}
        >
          还原本地更改
        </Button>
      }
    >
      <Notice>
        <Icon name="info" />
        <span>仅接收文件夹的本机改动，不会同步出去。</span>
      </Notice>
      {items.length ? (
        <Table>
          <thead>
            <tr>
              <Th>路径</Th>
              <Th className="text-right">大小</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.path}>
                <Td mono>{x.path}</Td>
                <Td right>{fmtBytes(x.size)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="check" title="没有本地更改的项目" />
      )}
    </TableDialogFrame>
  )
}

/** 对方需要的项目：各设备请求中、尚未传输的项目（原型 openNeededBy） */
export function NeededByDialog({ onClose }: { onClose: () => void }) {
  const s = useSystem()
  const rows: { dev: Device; folder: Folder; path: string; size: number; at: string; by: string }[] = []
  for (const d of s.devices) {
    if (!d.needsItems) continue
    for (const id of d.folders) {
      const f = s.folders.find((x) => x.id === id)
      if (!f) continue
      for (let i = 0; i < Math.min(2, d.needsItems); i++) {
        rows.push({
          dev: d,
          folder: f,
          path: f.id === 'photos' ? `2026/12/IMG_42${71 + i}.jpg` : `工作/草稿-${i + 1}.md`,
          size: (3 + i) * 1024 ** 2,
          at: ago(0.2 + i),
          by: s.name,
        })
      }
    }
  }
  return (
    <TableDialogFrame title="对方需要的项目" onClose={onClose}>
      <Notice>
        <Icon name="info" />
        <span>对方请求中、尚未传输的项目。</span>
      </Notice>
      {rows.length ? (
        <Table>
          <thead>
            <tr>
              <Th>设备</Th>
              <Th>所属文件夹</Th>
              <Th>路径</Th>
              <Th className="text-right">大小</Th>
              <Th>修改时间</Th>
              <Th>修改者</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.dev.id}|${r.folder.id}|${r.path}`}>
                <Td>{r.dev.name}</Td>
                <Td>{r.folder.label || r.folder.id}</Td>
                <Td mono>{r.path}</Td>
                <Td right>{fmtBytes(r.size)}</Td>
                <Td className="text-xs">{fmtTime(r.at)}</Td>
                <Td>{r.by}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="check" title="没有对方需要的项目" />
      )}
    </TableDialogFrame>
  )
}

/** 最近更改：按路径、设备或文件夹过滤（原型 openRecentChanges） */
export function RecentChangesDialog({ onClose }: { onClose: () => void }) {
  const s = useSystem()
  const [q, setQ] = useState('')
  const rows = s.recentChanges ?? []
  const key = q.trim().toLowerCase()
  const list = rows.filter((r) => !key || (r.path + r.device + r.folder).toLowerCase().includes(key))
  return (
    <TableDialogFrame title="最近更改" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="按路径、设备或文件夹过滤"
          aria-label="过滤"
          className="w-auto min-w-[160px] max-w-[320px] flex-1"
        />
      </div>
      {list.length ? (
        <Table>
          <thead>
            <tr>
              <Th>设备</Th>
              <Th>动作</Th>
              <Th>类型</Th>
              <Th>所属文件夹</Th>
              <Th>路径</Th>
              <Th>时间</Th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              return (
                <tr key={`${r.device}|${r.folder}|${r.path}|${r.at}`}>
                  <Td>{r.device}</Td>
                  <Td>
                    <StatusTag tone={r.action === 'delete' ? 'danger' : 'outline'}>{ACTION_LABEL[r.action]}</StatusTag>
                  </Td>
                  <Td>{TYPE_LABEL[r.type]}</Td>
                  <Td>{r.folder}</Td>
                  <Td mono>{r.path}</Td>
                  <Td className="text-xs tabular">{relTime(r.at)}</Td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      ) : (
        <EmptyState icon="history" title={rows.length ? '没有匹配的更改' : '还没有更改记录'} className="py-6" />
      )}
    </TableDialogFrame>
  )
}
