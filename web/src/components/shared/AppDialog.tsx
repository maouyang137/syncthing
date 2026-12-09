/* 对话框框架：按原型的 .dlg 尺寸与栅格（头 / 可滚动主体 / 底栏），多个对话框可叠加 */
import type { ReactNode, RefObject } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Icon } from './icons'
import { IconButton } from './primitives'

const SIZE = {
  sm: 'sm:max-w-[440px]',
  md: 'sm:max-w-[560px]',
  lg: 'sm:max-w-[760px]',
  xl: 'sm:max-w-[900px]',
} as const

export interface AppDialogProps {
  open?: boolean
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  size?: keyof typeof SIZE
  children?: ReactNode
  footer?: ReactNode
  /** 放在标题和主体之间的附加行（向导的步骤条） */
  afterHeader?: ReactNode
  /** 打开后把焦点放到指定元素；不传则落到第一个可聚焦控件 */
  initialFocusRef?: RefObject<HTMLElement | null>
  className?: string
}

export function AppDialog({
  open = true,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
  afterHeader,
  initialFocusRef,
  className,
}: AppDialogProps) {
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 isolate z-50 bg-black/10 duration-200 supports-backdrop-filter:backdrop-blur-xs data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 dark:bg-black/50" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={
            initialFocusRef
              ? (event) => {
                  event.preventDefault()
                  initialFocusRef.current?.focus()
                }
              : undefined
          }
          className={cn(
            'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100vh-48px)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-0 overflow-hidden rounded-xl bg-popover p-0 text-sm text-popover-foreground ring-1 ring-foreground/10 outline-none',
            'grid-rows-[auto_minmax(0,1fr)_auto] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-200',
            SIZE[size],
            afterHeader && 'grid-rows-[auto_auto_minmax(0,1fr)_auto]',
            className,
          )}
        >
          <div className="flex items-start gap-3 px-6 pt-5 pb-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <DialogPrimitive.Title className="text-xl leading-[1.3] font-semibold">{title}</DialogPrimitive.Title>
              {subtitle != null && subtitle !== '' && (
                <div className="text-[13px] text-muted-foreground">{subtitle}</div>
              )}
            </div>
            <IconButton label="关闭" onClick={onClose}>
              <Icon name="x" strokeWidth={2} />
            </IconButton>
          </div>
          {afterHeader}
          {children}
          {footer}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function DialogBody({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex min-h-0 flex-col gap-5 overflow-y-auto px-6 pt-4 pb-5', className)}>{children}</div>
  )
}

export function DialogFooter({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-border px-6 pt-4 pb-6', className)}>
      {children}
    </div>
  )
}

/** 取消 + 确认 */
export function ConfirmButtons({
  onCancel,
  onOk,
  cancelText = '取消',
  okText = '确定',
  danger = false,
  okDisabled = false,
  cancelRef,
}: {
  onCancel: () => void
  onOk: () => void
  cancelText?: string
  okText?: string
  danger?: boolean
  okDisabled?: boolean
  cancelRef?: RefObject<HTMLButtonElement | null>
}) {
  return (
    <>
      <Button variant="secondary" ref={cancelRef} onClick={onCancel}>
        {cancelText}
      </Button>
      <Button
        variant={danger ? 'danger' : 'default'}
        disabled={okDisabled}
        onClick={() => {
          onOk()
        }}
      >
        {okText}
      </Button>
    </>
  )
}
