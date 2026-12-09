/* 文件夹的动作：重新扫描、暂停 / 恢复、全部重新扫描、危险操作。演示数据下用定时器模拟状态变化 */
import { addLog, currentFolder, getScenarioRevision, getData, isLive, mutate, useAppStore } from '@/store/app'
import { scanFolders, setAllFoldersPaused, setFolderPaused, unavailable } from '@/services/runtime'
import { confirm, toast } from '@/store/ui'
import type { Folder, FolderState } from '@/lib/types'

/** 场景没变才继续执行（切换场景后旧的定时器全部作废） */
function whileSame(scenario: number, fn: () => void) {
  return () => {
    if (getScenarioRevision() === scenario) fn()
  }
}

function update(id: string, fn: (f: Folder) => void) {
  mutate((st) => {
    const f = st.data.folders.find((x) => x.id === id)
    if (f) fn(f)
  })
}

/** 重新扫描：扫描约 1.6 秒后回到扫描前该有的状态 */
export function rescanFolder(id: string) {
  if (isLive()) { void scanFolders(id); return }
  const f = currentFolder(id)
  if (!f) return
  if (f.paused) {
    toast('文件夹已暂停，先恢复才能重新扫描')
    return
  }
  const prev: FolderState = f.state
  update(id, (x) => {
    x.state = 'scanning'
    x.progress = 0
    x.scanRemaining = '约 30 秒'
  })
  setTimeout(
    whileSame(getScenarioRevision(), () => {
      const folder = currentFolder(id)
      if (!folder || folder.paused || folder.state !== 'scanning') return
      update(id, (x) => {
        x.state = x.error
          ? prev
          : x.failed
            ? 'faileditems'
            : x.need.items
              ? 'outofsync'
              : prev === 'localadditions' || x.localChanged.items
                ? 'localadditions'
                : x.unexpected.items
                  ? 'unexpecteditems'
                  : 'synced'
        x.progress = 100
        x.scanRemaining = ''
        x.lastScan = new Date().toISOString()
      })
      const cur = currentFolder(id)
      if (cur?.error) toast('重新扫描完成，但问题仍在：' + cur.error.slice(0, 40) + '…')
    }),
    1600,
  )
}

export function pauseFolder(id: string, pause: boolean) {
  if (isLive()) { void setFolderPaused(id, pause); return }
  update(id, (x) => {
    x.paused = pause
    x.state = pause ? 'paused' : x.need.items ? 'outofsync' : x.failed ? 'faileditems' : 'synced'
  })
}

export function pauseAllFolders() {
  if (isLive()) { void setAllFoldersPaused(true); return }
  mutate((st) => {
    for (const f of st.data.folders) {
      f.paused = true
      f.state = 'paused'
    }
  })
  toast('已暂停全部文件夹')
}

export function resumeAllFolders() {
  if (isLive()) { void setAllFoldersPaused(false); return }
  mutate((st) => {
    for (const f of st.data.folders) {
      f.paused = false
      if (f.state === 'paused') f.state = f.need.items ? 'outofsync' : 'synced'
    }
  })
  toast('已恢复全部文件夹')
}

/** 全部重新扫描：未暂停的先排队，随后逐个进入扫描 */
export function rescanAllFolders() {
  if (isLive()) { void scanFolders(); return }
  mutate((st) => {
    for (const f of st.data.folders) {
      if (!f.paused && f.state === 'synced') f.state = 'scanqueued'
    }
  })
  const ids = getData()
    .folders.filter((x) => !x.paused)
    .map((x) => x.id)
  setTimeout(
    whileSame(getScenarioRevision(), () => {
      for (const id of ids) rescanFolder(id)
    }),
    600,
  )
  toast('正在重新扫描全部文件夹')
}

/* ---------------- 危险操作 ---------------- */

export function confirmOverride(id: string) {
  if (isLive()) { unavailable('覆盖更改'); return }
  const f = currentFolder(id)
  if (!f) return
  confirm({
    title: '覆盖更改',
    danger: true,
    body: <p>将把「{f.label || f.id}」推送到所有共享设备。</p>,
    list: ['其它设备将被改成与本机完全一致', '本机没有的文件会在对方设备上被删除', '此操作不可撤销'],
    term: '确定要覆盖其它设备的更改吗？',
    okText: '覆盖更改',
    onOk: () => {
      update(id, (x) => {
        x.state = 'synced'
        x.progress = 100
        x.need = { items: 0, bytes: 0 }
      })
      toast('已覆盖更改，正在推送到其它设备')
    },
  })
}

export function confirmRevert(id: string) {
  if (isLive()) { unavailable('还原本地更改'); return }
  const f = currentFolder(id)
  if (!f) return
  confirm({
    title: '还原本地更改',
    danger: true,
    body: <p>放弃「{f.label || f.id}」的本地更改。</p>,
    list: [`${f.localChanged.items} 个改动被对方版本覆盖`, '新增文件被删除', '不可撤销'],
    term: '确定要还原本地更改吗？',
    okText: '还原本地更改',
    onOk: () => {
      update(id, (x) => {
        x.state = 'synced'
        x.localChanged = { items: 0, bytes: 0 }
        x.localAdditions = []
      })
      toast('已还原本地更改')
    },
  })
}

export function confirmDeleteUnexpected(id: string) {
  if (isLive()) { unavailable('删除意外项目'); return }
  const f = currentFolder(id)
  if (!f) return
  confirm({
    title: '删除意外项目',
    danger: true,
    body: (
      <p>
        将删除「{f.label || f.id}」里的 {f.unexpected.items} 个意外项目。
      </p>
    ),
    list: f.unexpectedItems.map((u) => (
      <span key={u.path} className="font-mono">
        {u.path}
      </span>
    )),
    term: '这些文件会被永久删除，确定吗？',
    okText: '删除',
    onOk: () => {
      update(id, (x) => {
        x.unexpected = { items: 0, bytes: 0 }
        x.unexpectedItems = []
        x.state = 'synced'
      })
      toast('已删除意外项目')
    },
  })
}

/* ---------------- 新建文件夹后的首次同步 ---------------- */

const firstSyncRuns = new Map<string, () => void>()

/** 新文件夹：启动中 → 同步中（进度递增）→ 已同步。每个文件夹至多一个任务。 */
export function simulateFirstSync(id: string) {
  if (isLive()) return
  firstSyncRuns.get(id)?.()
  const folder = currentFolder(id)
  if (!folder || folder.paused || (folder.state !== 'starting' && folder.state !== 'syncing')) return
  const scenario = getScenarioRevision()
  let startupTimer: number | undefined
  let tick: number | undefined
  let unsubscribe: (() => void) | undefined
  const cancel = () => {
    window.clearTimeout(startupTimer)
    window.clearInterval(tick)
    unsubscribe?.()
    if (firstSyncRuns.get(id) === cancel) firstSyncRuns.delete(id)
  }
  firstSyncRuns.set(id, cancel)
  // 删除、暂停、切换场景时立即取消，避免同 ID 重建后沿用旧任务。
  unsubscribe = useAppStore.subscribe(() => {
    const f = currentFolder(id)
    if (getScenarioRevision() !== scenario || !f || f.paused || (f.state !== 'starting' && f.state !== 'syncing')) cancel()
  })
  const begin = () => {
    if (firstSyncRuns.get(id) !== cancel) return
    if (currentFolder(id)?.state === 'starting') update(id, (x) => void (x.state = 'syncing'))
    if (firstSyncRuns.get(id) !== cancel) return
    tick = window.setInterval(() => {
      let completed = false
      update(id, (x) => {
        x.progress = Math.min(100, x.progress + 12.5)
        completed = x.progress >= 100
        if (completed) {
          x.state = 'synced'
          x.lastScan = new Date().toISOString()
        }
      })
      if (completed && getScenarioRevision() === scenario && currentFolder(id)?.state === 'synced') {
        cancel()
        addLog('信息', `文件夹「${currentFolder(id)?.label ?? id}」完成首次同步`)
      }
    }, 500)
  }
  if (folder.state === 'syncing') begin()
  else startupTimer = window.setTimeout(begin, 1800)
}
