import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { TagTone } from '@/lib/labels'

/** 状态圆点：默认 6px，标签里与文字同色 */
export function Dot({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full bg-current', className)} />
}

const TAG_TONE = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-destructive-soft text-destructive',
  info: 'bg-accent text-accent-foreground',
  paused: 'bg-paused-soft text-paused',
  neutral: 'bg-surface-3 text-foreground-2',
  outline: 'border border-border bg-transparent text-foreground-2',
} as const

export type StatusTagTone = TagTone | 'outline'

/** 状态标签：高 20 的胶囊 */
export function StatusTag({
  tone = 'neutral',
  dot = false,
  className,
  children,
}: {
  tone?: StatusTagTone
  dot?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 w-fit shrink-0 items-center gap-1 rounded-4xl px-2 text-2xs leading-5 font-medium whitespace-nowrap',
        TAG_TONE[tone],
        className,
      )}
    >
      {dot && <Dot />}
      {children}
    </span>
  )
}

/** 彩色状态点 + 文字：列表里的「状态」列 */
export function StatusWord({
  tone,
  className,
  children,
}: {
  tone: TagTone
  className?: string
  children: ReactNode
}) {
  const color = {
    ok: 'text-ok',
    info: 'text-primary',
    warn: 'text-warn',
    danger: 'text-destructive',
    paused: 'text-muted-foreground',
    neutral: 'text-muted-foreground',
  }[tone]
  return (
    <span className={cn('inline-flex items-center gap-1.5', color, className)}>
      <Dot />
      {children}
    </span>
  )
}

/** 不带点的彩色文字 */
export function ToneText({ tone, className, children }: { tone: TagTone; className?: string; children: ReactNode }) {
  const color = {
    ok: 'text-ok',
    info: 'text-primary',
    warn: 'text-warn',
    danger: 'text-destructive',
    paused: 'text-muted-foreground',
    neutral: 'text-muted-foreground',
  }[tone]
  return <span className={cn(color, className)}>{children}</span>
}
