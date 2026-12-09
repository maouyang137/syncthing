/* 二级视图的明细标签面板：未同步 / 失败的项目 / 本地更改 / 历史版本（照原型 openNeeded / openFailed / openLocalChanges / openHistory 的面板形态） */
import { useState } from 'react'
import { mutate, useDevices } from '@/store/app'
import { pushDialog, toast } from '@/store/ui'
import { fmtBytes } from '@/lib/format'
import { ACTION_LABEL } from '@/lib/labels'
import { Icon } from '@/components/shared/icons'
import { StatusTag } from '@/components/shared/Status'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/shared/primitives'
import { EmptyState, Pager, Table, Td, Th } from '@/components/shared/layout'
import { SimpleSelect } from '@/components/shared/select'
import { confirmRevert, rescanFolder } from '@/features/folders/actions'
import type { Folder, NeededItem } from '@/lib/types'

/* 面板底部的动作行（照原型 .fi-pane-foot） */
function PaneFoot({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>
}

/* ---------------- 未同步的项目 ---------------- */

export function NeededPane({ folder }: { folder: Folder }) {
  const devices = useDevices()
  const [pinned, setPinned] = useState<NeededItem[]>([])
  const [per, setPer] = useState(10)
  const [page, setPage] = useState(1)

  const all = [...pinned, ...(folder.needed ?? [])]
  const total = all.length
  if (!total) {
    return (
      <EmptyState size="sm" icon="download" title="没有未同步的项目">
        这个文件夹已经与所有设备一致。
      </EmptyState>
    )
  }

  const maxPage = Math.max(1, Math.ceil(total / per))
  const safePage = Math.min(page, maxPage)
  const rows = all.slice((safePage - 1) * per, safePage * per)
  const peerOff = folder.devices.some((id) => devices.find((d) => d.id === id)?.state === 'disconnected')

  const pin = (n: NeededItem) => {
    setPinned((p) => [n, ...p.filter((x) => x !== n)])
    mutate((st) => {
      const f = st.data.folders.find((x) => x.id === folder.id)
      if (f) f.needed = f.needed.filter((x) => x !== n)
    })
    toast('已置顶 ' + n.name)
  }

  return (
    <>
      <Notice>
        <Icon name="info" />
        <span>
          {total} 项 · 剩余 <b>{fmtBytes(folder.need.bytes)}</b>
          {peerOff ? ' · 对方已断开，连接后继续' : ''}
        </span>
      </Notice>
      <div className="card overflow-hidden">
        <Table aria-label="未同步的项目">
          <thead>
            <tr>
              <Th>动作</Th>
              <Th>文件名</Th>
              <Th>大小 / 进度</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((n, i) => (
              <tr key={`${n.name}-${i}`}>
                <Td>
                  <StatusTag tone="outline">{ACTION_LABEL[n.action] || n.action}</StatusTag>
                </Td>
                <Td mono>{n.name}</Td>
                <Td>
                  <div className="text-xs">
                    <b>{fmtBytes(n.size)}</b>
                    {n.status ? <span className="text-muted-foreground"> · {n.status}</span> : null}
                  </div>
                  {n.progress ? (
                    <>
                      <div className="progress mt-1 max-w-[160px]">
                        <i style={{ width: `${n.progress}%` }} />
                      </div>
                      <div className="text-xs text-muted-foreground">
                        已下载 {fmtBytes((n.size * n.progress) / 100)} · 已复用 12% · 从原文件复制 8% · 从别处复制 20% · 下载中 {n.progress}%
                      </div>
                    </>
                  ) : null}
                </Td>
                <Td className="text-right">
                  {n.queued ? (
                    <Button variant="secondary" size="sm" onClick={() => pin(n)}>
                      <Icon name="arrowUp" />
                      置顶
                    </Button>
                  ) : n.status === '下载中' ? (
                    <span className="text-xs text-muted-foreground">下载中</span>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pager>
          <span className="tabular">
            第 {safePage} / {maxPage} 页 · 共 {total} 项
          </span>
          <span className="flex-1" />
          <span className="text-xs text-muted-foreground">每页</span>
          <SimpleSelect
            value={String(per)}
            onValueChange={(v) => {
              setPer(Number(v))
              setPage(1)
            }}
            options={[
              { value: '10', label: '10 条' },
              { value: '25', label: '25 条' },
              { value: '50', label: '50 条' },
            ]}
            label="每页条数"
            align="end"
            triggerClassName="w-[92px]"
          />
          <Button variant="secondary" size="sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
            上一页
          </Button>
          <Button variant="secondary" size="sm" disabled={safePage >= maxPage} onClick={() => setPage(safePage + 1)}>
            下一页
          </Button>
        </Pager>
      </div>
      <PaneFoot>
        <Button variant="secondary" onClick={() => rescanFolder(folder.id)}>
          重新扫描
        </Button>
      </PaneFoot>
    </>
  )
}

/* ---------------- 失败的项目 ---------------- */

export function FailedPane({ folder }: { folder: Folder }) {
  const items = folder.failedItems ?? []
  return (
    <>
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
      <PaneFoot>
        <Button variant="secondary" onClick={() => rescanFolder(folder.id)}>
          重新扫描
        </Button>
      </PaneFoot>
    </>
  )
}

/* ---------------- 本地更改 ---------------- */

export function LocalChangesPane({ folder }: { folder: Folder }) {
  const items = folder.localAdditions ?? []
  return (
    <>
      <Notice>
        <Icon name="info" />
        <span>仅接收文件夹的本机改动，不会同步出去。</span>
      </Notice>
      {items.length ? (
        <Table aria-label="本地更改的项目">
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
      <PaneFoot>
        <Button variant="danger-outline" disabled={!folder.localChanged.items} onClick={() => confirmRevert(folder.id)}>
          还原本地更改
        </Button>
      </PaneFoot>
    </>
  )
}

/* ---------------- 历史版本（汇总 + 打开恢复对话框） ---------------- */

export function HistoryPane({ folder }: { folder: Folder }) {
  const history = folder.history ?? []
  if (!history.length) {
    return (
      <EmptyState icon="history" title="没有历史版本">
        {!folder.versioning || folder.versioning.type === 'none' ? '未启用文件版本控制。' : '还没有文件被覆盖。'}
      </EmptyState>
    )
  }
  const totalVersions = history.reduce((a, h) => a + h.versions.length, 0)
  const preview = history.slice(0, 6)
  return (
    <>
      <div className="card px-4 py-3">
        <p className="text-[13px] text-foreground-2">
          共 {history.length} 个文件、{totalVersions} 个历史版本。
        </p>
        <ul className="mt-2 flex flex-col gap-1.5">
          {preview.map((h) => (
            <li key={h.name} className="flex items-center gap-2 text-[13px]">
              <Icon name="file" className="size-4 shrink-0 text-muted-foreground" />
              <span className="mono min-w-0 flex-1 truncate" title={h.name}>
                {h.name.split('/').pop()}
              </span>
              <span className="text-xs whitespace-nowrap text-muted-foreground tabular">{h.versions.length} 个版本</span>
            </li>
          ))}
        </ul>
        {history.length > preview.length && (
          <p className="mt-2 text-xs text-muted-foreground">还有 {history.length - preview.length} 个文件</p>
        )}
      </div>
      <PaneFoot>
        <Button onClick={() => pushDialog({ kind: 'history', folderId: folder.id })}>恢复历史版本</Button>
      </PaneFoot>
    </>
  )
}
