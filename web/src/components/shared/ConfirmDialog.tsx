import { useRef } from 'react'
import type { ConfirmOpts } from '@/store/ui'
import { cn } from '@/lib/utils'
import { AppDialog, ConfirmButtons, DialogBody, DialogFooter } from './AppDialog'
import { Icon } from './icons'

/** 确认框：图标 + 说明 + 要点列表 + 一句后果；危险操作用红色实心按钮 */
export function ConfirmDialog({ opts, onClose }: { opts: ConfirmOpts; onClose: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <AppDialog title={opts.title ?? '确认'} size="sm" onClose={onClose} initialFocusRef={cancelRef}>
      <DialogBody className="gap-0">
        <div className="flex gap-3">
          <Icon
            name={opts.danger ? 'alert' : 'info'}
            className={cn('mt-0.5 size-[22px]', opts.danger ? 'text-destructive' : 'text-warn')}
          />
          <div className="flex flex-col gap-2">
            {opts.body && <div className="text-foreground-2">{opts.body}</div>}
            {opts.list && opts.list.length > 0 && (
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-[1.2em] text-foreground-2">
                {opts.list.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            )}
            {opts.term && <p className="font-semibold text-destructive">{opts.term}</p>}
          </div>
        </div>
      </DialogBody>
      <DialogFooter className={opts.hideFooterBorder ? 'border-t-0' : undefined}>
        {opts.extra && <div className="mr-auto flex items-center">{opts.extra}</div>}
        <ConfirmButtons
          cancelRef={cancelRef}
          danger={opts.danger}
          cancelText={opts.cancelText}
          okText={opts.okText}
          onCancel={onClose}
          onOk={() => opts.onOk?.()}
        />
      </DialogFooter>
    </AppDialog>
  )
}
