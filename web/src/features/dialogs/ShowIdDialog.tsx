/* 显示设备 ID：二维码 + 完整 ID + 复制 / 分享 */
import { useRef } from 'react'
import { deviceName, useSystem } from '@/store/app'
import { pushDialog } from '@/store/ui'
import { copyText } from '@/lib/clipboard'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { DeviceIdQr } from '@/components/shared/Identicon'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'

export function ShowIdDialog({ target, onClose }: { target?: string; onClose: () => void }) {
  const s = useSystem()
  const id = target || s.id
  const copyRef = useRef<HTMLButtonElement>(null)
  return (
    <AppDialog
      title="设备 ID"
      subtitle={target ? `${deviceName(target)} 的设备 ID。` : '对方用此 ID 添加你。'}
      size="sm"
      className="sm:max-w-[480px]"
      onClose={onClose}
      initialFocusRef={copyRef}
    >
      <DialogBody>
        <div className="flex min-w-0 flex-col items-center gap-6 py-2">
          <div className="w-[200px] max-w-full flex-none rounded-md border border-border bg-white p-3">
            <DeviceIdQr id={id} className="block aspect-square h-auto w-full" />
          </div>
          <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border bg-surface-2 p-3 max-sm:grid-cols-1">
            <div className="block min-w-0 text-left font-mono text-[13px] leading-[1.6] wrap-anywhere select-all">
              {id}
            </div>
            <Button ref={copyRef} onClick={() => copyText(id, '已复制设备 ID')}>
              {/* 原型 #dlg-id 里按钮图标固定 16px（.id-value / .id-share-actions .od-icon） */}
              <Icon name="copy" className="size-4" />
              复制 ID
            </Button>
          </div>
        </div>
      </DialogBody>
      <DialogFooter>
        <div role="group" aria-label="分享设备 ID" className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => pushDialog({ kind: 'share', channel: 'mail', target })}
          >
            <Icon name="mail" className="size-4" />
            邮件分享
          </Button>
          <Button
            variant="secondary"
            onClick={() => pushDialog({ kind: 'share', channel: 'sms', target })}
          >
            <Icon name="sms" className="size-4" />
            短信分享
          </Button>
        </div>
        <Button variant="ghost" onClick={onClose}>
          关闭
        </Button>
      </DialogFooter>
    </AppDialog>
  )
}
