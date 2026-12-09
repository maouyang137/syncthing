/* 对话框宿主：按栈渲染所有打开的对话框（后打开的叠在上面），每类对话框对应一个组件 */
import { useCallback } from 'react'
import { closeDialog, useDialogs, type DialogEntry } from '@/store/ui'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import { Button } from '@/components/ui/button'
import { AboutDialog } from '@/features/dialogs/AboutDialog'
import { AcceptDeviceDialog, AcceptFolderDialog } from '@/features/dialogs/AcceptRequestDialogs'
import { FileDetailDialog } from '@/features/dialogs/FileDetailDialog'
import { HistoryDialog } from '@/features/dialogs/HistoryDialog'
import { ReportPreviewDialog } from '@/features/dialogs/ReportPreviewDialog'
import { ShareDialog } from '@/features/dialogs/ShareDialog'
import { ShowIdDialog } from '@/features/dialogs/ShowIdDialog'
import { SupportBundleDialog } from '@/features/dialogs/SupportBundleDialog'
import { FailedDialog, LocalChangesDialog, NeededByDialog, NeededDialog, RecentChangesDialog } from '@/features/dialogs/TableDialogs'
import { FolderFormDialog } from '@/features/folder-form/FolderFormDialog'
import { DeviceFormDialog } from '@/features/device-form/DeviceFormDialog'
import { isLive } from '@/store/app'
import { NativeFeature } from '@/features/connection/NativeFeature'

function DialogEntryView({ entry }: { entry: DialogEntry }) {
  const onClose = useCallback(() => closeDialog(entry.id), [entry.id])

  return (
    <ErrorBoundary
      fallback={(retry, error) => (
        <AppDialog title="这个对话框没能显示" size="sm" onClose={onClose}>
          <DialogBody className="gap-3">
            <p>可以重试，或关闭它继续使用其它功能。其余界面不受影响。</p>
            <pre className="m-0 max-h-40 overflow-auto rounded-md border border-border bg-surface-2 p-3 font-mono text-xs whitespace-pre-wrap wrap-anywhere text-muted-foreground">
              {error.message}
            </pre>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={onClose}>
              关闭
            </Button>
            <Button onClick={retry}>重试</Button>
          </DialogFooter>
        </AppDialog>
      )}
    >
      {dialogContent(entry, onClose)}
    </ErrorBoundary>
  )
}

function dialogContent(entry: DialogEntry, onClose: () => void) {
  if (isLive() && ['report', 'history', 'file-detail', 'needed', 'failed', 'local-changes', 'needed-by', 'recent-changes', 'accept-device', 'accept-folder'].includes(entry.kind)) {
    return <AppDialog title="详细数据与操作" onClose={onClose} size="sm">
      <DialogBody><NativeFeature title="项目明细与版本恢复" /></DialogBody>
      <DialogFooter><Button variant="secondary" onClick={onClose}>关闭</Button></DialogFooter>
    </AppDialog>
  }
  switch (entry.kind) {
    case 'confirm': {
      // 先关确认框再执行动作（动作里可能再打开别的对话框）
      const { onOk, ...opts } = entry.opts
      return (
        <ConfirmDialog
          opts={{
            ...opts,
            onOk: () => {
              onClose()
              onOk?.()
            },
          }}
          onClose={onClose}
        />
      )
    }
    case 'show-id':
      return <ShowIdDialog target={entry.target} onClose={onClose} />
    case 'share':
      return <ShareDialog channel={entry.channel} target={entry.target} onClose={onClose} />
    case 'about':
      return <AboutDialog onClose={onClose} />
    case 'report':
      return <ReportPreviewDialog onClose={onClose} />
    case 'support-bundle':
      return <SupportBundleDialog onClose={onClose} />
    case 'accept-device':
      return <AcceptDeviceDialog requestId={entry.requestId} onClose={onClose} />
    case 'accept-folder':
      return <AcceptFolderDialog requestId={entry.requestId} onClose={onClose} />
    case 'folder-form':
      return <FolderFormDialog folderId={entry.folderId} options={entry.options} onClose={onClose} />
    case 'device-form':
      return <DeviceFormDialog deviceId={entry.deviceId} options={entry.options} onClose={onClose} />
    case 'file-detail':
      return <FileDetailDialog folderId={entry.folderId} path={entry.path} onClose={onClose} />
    case 'needed':
      return <NeededDialog folderId={entry.folderId} onClose={onClose} />
    case 'failed':
      return <FailedDialog folderId={entry.folderId} onClose={onClose} />
    case 'local-changes':
      return <LocalChangesDialog folderId={entry.folderId} onClose={onClose} />
    case 'needed-by':
      return <NeededByDialog onClose={onClose} />
    case 'recent-changes':
      return <RecentChangesDialog onClose={onClose} />
    case 'history':
      return <HistoryDialog folderId={entry.folderId} onClose={onClose} />
  }
}

export function DialogHost() {
  const dialogs = useDialogs()
  return (
    <>
      {dialogs.map((entry) => (
        <DialogEntryView key={entry.id} entry={entry} />
      ))}
    </>
  )
}
