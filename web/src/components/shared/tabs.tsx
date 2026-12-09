/* 标签页的两种形态：胶囊分段（日志标签、文件状态筛选）与下划线（二级视图、向导步骤之外） */
import { Tabs as TabsPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'
import { Icon, type IconName } from './icons'

export interface PillTab<T extends string> {
  value: T
  label: string
  icon?: IconName
  count?: number
}

/** 胶囊分段：浅灰底 + 白色选中块 */
export function PillTabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  tabs: PillTab<T>[]
  label: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex w-fit items-center justify-center rounded-lg bg-surface-3 p-[3px] text-muted-foreground',
        className,
      )}
    >
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          aria-pressed={t.value === value}
          onClick={() => onChange(t.value)}
          className={cn(
            'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-transparent bg-transparent px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground',
            'aria-pressed:bg-surface aria-pressed:text-foreground aria-pressed:shadow-xs',
          )}
        >
          {t.icon && <Icon name={t.icon} className="size-4" />}
          {t.label}
          {t.count != null && <span className="tabular text-xs text-muted-foreground">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export interface UnderlineTab<T extends string> {
  value: T
  label: string
  count?: number
  /** 计数需要醒目时（有待处理项）用警告色 */
  alert?: boolean
}

/** 下划线标签：底部 2px 主色指示条，方向键 / Home / End 可切换 */
export function UnderlineTabs<T extends string>({
  value,
  onValueChange,
  tabs,
  label,
  wrap = false,
  className,
}: {
  value: T
  onValueChange: (value: T) => void
  tabs: UnderlineTab<T>[]
  label: string
  wrap?: boolean
  className?: string
}) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as T)}>
      <TabsPrimitive.List
        aria-label={label}
        className={cn(
          '-mt-2 flex items-center gap-1 border-b border-border',
          wrap && 'flex-wrap overflow-visible',
          className,
        )}
      >
        {tabs.map((t) => (
          <TabsPrimitive.Trigger
            key={t.value}
            value={t.value}
            className={cn(
              'relative inline-flex h-9 items-center gap-1.5 rounded-sm border-0 bg-transparent px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors hover:text-foreground',
              'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
              'data-[state=active]:text-foreground data-[state=active]:after:absolute data-[state=active]:after:inset-x-3 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-[1px] data-[state=active]:after:bg-primary',
              wrap && 'shrink-0',
            )}
          >
            <span>{t.label}</span>
            {t.count != null && (
              <span
                className={cn(
                  'rounded-[10px] bg-surface-3 px-1.5 text-2xs leading-[18px] text-muted-foreground tabular',
                  t.alert && 'bg-warn-soft text-warn',
                )}
              >
                {t.count}
              </span>
            )}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  )
}
