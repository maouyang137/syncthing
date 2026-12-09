/* 分享设备 ID：预览将要复制 / 发出的文字 */
import { useRef } from 'react'
import { copyText } from '@/lib/clipboard'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { Notice } from '@/components/shared/primitives'
import { Field } from '@/components/shared/layout'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { shareText } from './shareText'

const PRE =
  'm-0 rounded-md border border-border bg-surface-2 px-4 py-3 font-sans text-[13px] leading-[1.6] whitespace-pre-wrap wrap-anywhere'

export function ShareDialog({
  channel,
  target,
  onClose,
}: {
  channel: 'mail' | 'sms'
  target?: string
  onClose: () => void
}) {
  const t = shareText(channel, target)
  const full = t.subject ? `${t.subject}\n\n${t.body}` : t.body
  const copyRef = useRef<HTMLButtonElement>(null)
  return (
    <AppDialog
      title={channel === 'sms' ? '短信分享设备 ID' : '邮件分享设备 ID'}
      subtitle="复制后发给对方。"
      size="sm"
      onClose={onClose}
      initialFocusRef={copyRef}
    >
      <DialogBody className="gap-3">
        {t.subject && (
          <Field label="主题">
            <pre className={PRE}>{t.subject}</pre>
          </Field>
        )}
        <Field label="正文">
          <pre className={PRE}>{t.body}</pre>
        </Field>
        <Notice>
          <Icon name="info" />
          <span>复制后，粘贴到邮件或短信应用发送；这里不会自动发出。</span>
        </Notice>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          关闭
        </Button>
        <Button ref={copyRef} onClick={() => copyText(full)}>
          复制
        </Button>
      </DialogFooter>
    </AppDialog>
  )
}
