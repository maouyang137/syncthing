import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Icon, type IconName } from './icons'

/** 32px 的纯图标按钮：默认次级文字色，悬停浅底 */
export function IconButton({
  label,
  className,
  children,
  ...rest
}: Omit<React.ComponentProps<'button'>, 'children'> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-sm border border-transparent bg-transparent p-0 text-foreground-2 transition-colors outline-none',
        'hover:bg-surface-3 hover:text-foreground aria-expanded:bg-surface-3 aria-expanded:text-foreground',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** 分段图标切换（列表 / 网格、排序方向） */
export interface SegOption<T extends string> {
  value: T
  label: string
  icon: IconName
}

export function Seg<T extends string>({
  value,
  onChange,
  options,
  label,
  compact = false,
  className,
  buttonClassName,
}: {
  value: T
  onChange: (value: T) => void
  options: SegOption<T>[]
  label: string
  /** 列表工具条里的 32px 紧凑形态 */
  compact?: boolean
  className?: string
  /** 覆盖每个按钮的尺寸（文件夹内文件工具条是 36×34） */
  buttonClassName?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex overflow-hidden rounded-sm border border-border', className)}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex items-center justify-center border-0 bg-surface text-foreground-2 transition-colors outline-none',
            compact ? 'h-8 w-8' : 'h-8 px-3',
            buttonClassName,
            i > 0 && 'border-l border-border',
            'aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-accent-foreground',
          )}
        >
          <Icon name={o.icon} className="size-4" />
        </button>
      ))}
    </div>
  )
}

/** 文字链接样式的按钮 */
export function TextButton({ className, ...rest }: React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'h-auto border-0 bg-none p-0 text-accent-foreground outline-none hover:underline',
        className,
      )}
      {...rest}
    />
  )
}

/** 浅灰底的提示条 */
export function Notice({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: 'neutral' | 'warn' | 'danger' | 'ok'
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-sm px-3 py-2 text-[13px] text-foreground-2 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground',
        tone === 'warn' && 'bg-warn-soft text-warn [&>svg]:text-warn',
        tone === 'danger' && 'bg-destructive-soft text-destructive [&>svg]:text-destructive',
        tone === 'ok' && 'bg-ok-soft text-ok [&>svg]:text-ok',
        tone === 'neutral' && 'bg-surface-2',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** 键值列表：左侧标签、右侧内容 */
export function Dl({
  items,
  labelWidth = 120,
  className,
}: {
  items: [ReactNode, ReactNode][]
  labelWidth?: number
  className?: string
}) {
  return (
    <dl
      className={cn('m-0 grid gap-x-4 gap-y-3 text-[13px]', className)}
      style={{ gridTemplateColumns: `${labelWidth}px minmax(0, 1fr)` }}
    >
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="min-w-0 text-muted-foreground">{k}</dt>
          <dd className="m-0 min-w-0 wrap-anywhere text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
