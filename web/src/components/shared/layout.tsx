/* 表单与展示用的小构件：字段、折叠区、表格、分页、空状态 */
import type { ReactNode } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { Icon, type IconName } from './icons'

/** 字段：标签 + 控件 + 约束 / 错误 / 警告。帮助文案只写约束，不解释原理 */
export function Field({
  label,
  htmlFor,
  required,
  readOnly,
  help,
  error,
  warning,
  hidden,
  className,
  children,
}: {
  label?: ReactNode
  htmlFor?: string
  required?: boolean
  /** 在标签后加「只读」小标 */
  readOnly?: boolean
  help?: ReactNode
  error?: ReactNode
  warning?: ReactNode
  hidden?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', hidden && 'hidden', className)}>
      {label != null && label !== '' && (
        <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-[13px] font-semibold">
          {label}
          {required && <span className="text-destructive">*</span>}
          {readOnly && (
            <span className="rounded-sm bg-surface-3 px-1.5 py-px text-2xs leading-4 font-medium text-muted-foreground">只读</span>
          )}
        </label>
      )}
      {children}
      {error != null && error !== '' && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      {warning != null && warning !== '' && <span className="text-xs text-warn">{warning}</span>}
      {help != null && help !== '' && (
        <span className="text-xs leading-normal text-muted-foreground">{help}</span>
      )}
    </div>
  )
}

/** 折叠区（原型的 details.fold）：浅灰底、左侧旋转箭头、右侧提示 */
export function Fold({
  title,
  hint,
  defaultOpen,
  open,
  onOpenChange,
  className,
  bodyClassName,
  children,
}: {
  title: ReactNode
  hint?: ReactNode
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  return (
    <Collapsible
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      className={cn('rounded-md border border-border bg-surface-2', className)}
    >
      <CollapsibleTrigger className="group flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold outline-none">
        <Icon
          name="chev"
          strokeWidth={2}
          className="size-4 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90"
        />
        {title}
        {hint != null && hint !== '' && (
          <span className="ml-auto min-w-0 text-right text-xs font-normal wrap-anywhere text-muted-foreground">{hint}</span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className={cn('flex flex-col gap-4 px-4 pt-2 pb-4', bodyClassName)}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

/* ---------------- 表格 ---------------- */

export function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return <table className={cn('w-full border-collapse text-[13px]', className)} {...props} />
}

export function Th({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      className={cn('border-b border-border px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-muted-foreground', className)}
      {...props}
    />
  )
}

export function Td({
  right,
  mono,
  className,
  ...props
}: React.ComponentProps<'td'> & { right?: boolean; mono?: boolean }) {
  return (
    <td
      className={cn(
        'border-b border-border-soft px-3 py-3 align-middle',
        right && 'text-right tabular',
        mono && 'font-mono text-xs wrap-anywhere',
        className,
      )}
      {...props}
    />
  )
}

export function Pager({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center gap-3 border-t border-border px-4 py-3 text-[13px] text-muted-foreground', className)}
      {...props}
    />
  )
}

/* ---------------- 空状态 ---------------- */

/** 空状态：图标 + 一句下一步 + 可选操作。sm 用于面板与弹层里的紧凑版 */
export function EmptyState({
  icon,
  title,
  children,
  actions,
  size = 'default',
  className,
}: {
  icon?: IconName
  title?: ReactNode
  children?: ReactNode
  actions?: ReactNode
  size?: 'default' | 'sm'
  className?: string
}) {
  const compact = size === 'sm'
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center gap-3 text-center text-muted-foreground',
        compact ? 'px-6 py-10' : 'px-6 py-8',
        className,
      )}
    >
      {icon && (
        <span
          className={cn(
            'flex items-center justify-center bg-surface-3 text-foreground-2',
            compact ? 'size-10 rounded-md' : 'size-12 rounded-lg',
          )}
        >
          <Icon name={icon} className={compact ? 'size-5' : 'size-6'} />
        </span>
      )}
      {title && <h3>{title}</h3>}
      {children && <p className="max-w-[48ch]">{children}</p>}
      {actions && <div className="mt-2 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}
