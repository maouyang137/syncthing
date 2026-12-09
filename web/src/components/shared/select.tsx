/* 下拉选择的两种常用形态：普通选择器、纯图标选择器（列表工具条的筛选 / 排序） */
import { useState } from 'react'
import { Select as SelectPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Icon, type IconName } from './icons'

export interface SelectOption<V extends string = string> {
  value: V
  label: string
}

/** 单位选择器的触发器：原型里是输入框右侧不带箭头的浅灰小块（.ctl-group .unit）。
 *  字号不写死：表单项是 13px（.ctl-group .unit），设置页用的是普通 select（14px） */
export const UNIT_TRIGGER =
  'w-auto flex-none rounded-sm border-border bg-surface-2 py-0 pr-3 pl-3 leading-[1.5] text-muted-foreground shadow-none dark:bg-[color-mix(in_oklab,var(--border)_30%,transparent)] [&_svg]:hidden'

/** 带文字的选择器：触发器显示当前项（size="sm" 为 32px 高） */
export function SimpleSelect<V extends string>({
  value,
  onValueChange,
  options,
  label,
  align = 'start',
  side = 'bottom',
  size = 'default',
  className,
  triggerClassName,
  disabled,
}: {
  value: V
  onValueChange: (value: V) => void
  options: SelectOption<V>[]
  label: string
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom'
  size?: 'sm' | 'default'
  className?: string
  triggerClassName?: string
  disabled?: boolean
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} size={size} className={cn('w-full', triggerClassName)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align={align} side={side} className={className}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** 纯图标选择器：36px 方形触发器，悬停提示「标签：当前项」 */
export function IconSelect<V extends string>({
  value,
  onValueChange,
  options,
  icon,
  label,
  side = 'bottom',
  align = 'end',
  labelOnly,
  className,
}: {
  value: V
  onValueChange: (value: V) => void
  options: SelectOption<V>[]
  icon: IconName
  label: string
  side?: 'top' | 'bottom'
  align?: 'start' | 'center' | 'end'
  /** 列表顶部的说明行（如「筛选」） */
  labelOnly?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  const tip = `${label}：${current?.label ?? ''}`
  return (
    <Select value={value} onValueChange={onValueChange} open={open} onOpenChange={setOpen}>
      <Tooltip open={open ? false : undefined} delayDuration={300}>
        <TooltipTrigger asChild>
          <SelectPrimitive.Trigger
            aria-label={tip}
            className={cn(
              'inline-flex size-9 items-center justify-center rounded-md border border-input bg-surface shadow-xs transition-[color,box-shadow] outline-none',
              'hover:bg-surface-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
              'data-[state=open]:border-ring data-[state=open]:shadow-[0_0_0_3px_oklch(0.737_0.021_106.9/0.5)]',
              className,
            )}
          >
            <Icon name={icon} className="size-[17px] text-foreground-2" />
          </SelectPrimitive.Trigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="[&>svg]:hidden">
          {tip}
        </TooltipContent>
      </Tooltip>
      <SelectContent position="popper" align={align} side={side} className="min-w-36">
        {labelOnly && <div className="px-2 pt-2 pb-1 text-xs text-muted-foreground">{labelOnly}</div>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
