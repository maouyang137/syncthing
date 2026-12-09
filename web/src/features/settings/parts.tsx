/* 设置页的行构件：分组卡片、左右两栏的设置行、胶囊单选组（对应原型 .set-card / .set-row / .segpills） */
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { Settings } from '@/lib/types'

/** 各分类面板共用的入参：草稿 + 修改，页面负责显式保存。 */
export interface PaneProps {
  draft: Settings
  patch: (fn: (d: Settings) => void) => void
}

/** 带标题的分组卡片（原型 .set-card / .sc-head） */
export function SetCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="set-card flex flex-col rounded-lg border border-border bg-surface">
      <div className="px-5 pt-3 pb-2">
        {/* 行高 1.4：原型的 h3 行高不随 14px 字号改变（用 text-sm 会带回 1.5） */}
        <h3 className="text-sm leading-[1.4] font-semibold">{title}</h3>
      </div>
      {children}
    </div>
  )
}

/** 设置行：左侧标题 + 说明（含错误 / 警告），右侧控件（原型 .set-row） */
export function SetRow({
  label,
  htmlFor,
  help,
  error,
  warning,
  rightClassName,
  className,
  children,
}: {
  label: ReactNode
  htmlFor?: string
  help?: ReactNode
  error?: ReactNode
  warning?: ReactNode
  className?: string
  rightClassName?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'set-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 border-t border-border-soft px-5 py-3 min-h-[52px]',
        'max-lg:grid-cols-1 max-lg:gap-3 max-lg:p-4',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {help && <p className="text-xs leading-normal text-muted-foreground">{help}</p>}
        {error != null && error !== '' && (
          <span role="alert" className="mt-0.5 text-xs text-destructive">
            {error}
          </span>
        )}
        {warning != null && warning !== '' && <span className="mt-0.5 text-xs text-warn">{warning}</span>}
      </div>
      <div className={cn('flex w-[400px] max-w-full min-w-0 flex-none items-center justify-end gap-3 max-lg:w-full max-lg:justify-start', rightClassName)}>
        {children}
      </div>
    </div>
  )
}

/** 速率 / 单位的说明标签（原型 .ctl-group .unit） */
export function UnitTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-sm border border-border bg-surface-2 px-3 text-[13px] whitespace-nowrap text-muted-foreground">
      {children}
    </span>
  )
}

/** 胶囊单选组（原型 seg() 生成的 .segpills，role=radiogroup） */
export function SegPills({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: string; label: string; title?: string }[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex gap-0.5 rounded-md bg-surface-3 p-[3px] max-lg:flex-wrap">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title || ''}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 rounded-sm border-0 bg-transparent px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none',
            'hover:text-foreground aria-checked:bg-surface aria-checked:text-foreground aria-checked:shadow-xs',
          )}
        >
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  )
}
