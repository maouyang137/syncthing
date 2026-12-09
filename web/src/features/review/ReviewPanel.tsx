/* 评审面板：切换 S0–S9 预设场景与状态演示。只在演示数据模式下使用 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useScenario } from '@/store/app'
import { getUi, setUi, useUiStore } from '@/store/ui'
import { cn } from '@/lib/utils'
import type { ScenarioKey } from '@/data/demo'
import { Icon } from '@/components/shared/icons'
import { IconButton } from '@/components/shared/primitives'
import { useDismissable } from '@/hooks/useDismissable'
import { pickScenario, reviewTrigger, runDemo, setReviewOpen } from './reviewState'

const SCENARIOS: [ScenarioKey, string][] = [
  ['S0', '首次使用'],
  ['S1', '日常'],
  ['S2', '同步中'],
  ['S3', '待处理'],
  ['S4', '异常'],
  ['S5', '系统提醒'],
  ['S6', '登录页'],
  ['S7', '已停止'],
  ['S8', '未知'],
  ['S9', '错误'],
]

const DEMOS: [Parameters<typeof runDemo>[0], string][] = [
  ['loading', '列表加载'],
  ['drawer-loading', '详情加载'],
  ['conn-error', '连接错误'],
]

/** 入口按钮：侧边栏底部（默认）或登录页左下角（login） */
export function ReviewEntry({ login = false }: { login?: boolean }) {
  const open = useUiStore((s) => s.reviewOpen)
  const ref = useRef<HTMLButtonElement>(null)
  const [isTrigger, setIsTrigger] = useState(false)

  useEffect(() => {
    setIsTrigger(open && reviewTrigger.current === ref.current)
  }, [open])

  return (
    <button
      ref={ref}
      type="button"
      data-review-toggle
      className={cn('sb-review', login && 'sb-review-login')}
      aria-label="原型评审"
      aria-haspopup="dialog"
      aria-expanded={isTrigger}
      onClick={(event) => setReviewOpen(!getUi().reviewOpen, event.currentTarget)}
    >
      <Icon name="sliders" />
      <span>评审</span>
    </button>
  )
}

export function ReviewPanel() {
  const open = useUiStore((s) => s.reviewOpen)
  const scenario = useScenario()
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  const close = useCallback(() => setReviewOpen(false), [])

  // 贴着入口按钮摆放：放得下就在右侧（底边对齐），否则在正上方；始终留在视口内
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const panel = ref.current
      const anchor = reviewTrigger.current?.getBoundingClientRect()
      if (!panel || !anchor) return
      const gap = 8
      const inset = 12
      const width = panel.offsetWidth
      const height = panel.offsetHeight
      const beside = window.innerWidth > 768 && anchor.right + gap + width <= window.innerWidth - inset
      const left = beside ? anchor.right + gap : anchor.left
      const top = beside ? anchor.bottom - height : anchor.top - gap - height
      setPos({
        left: Math.max(inset, Math.min(left, window.innerWidth - width - inset)),
        top: Math.max(inset, Math.min(top, window.innerHeight - height - inset)),
      })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, scenario])

  useDismissable(open, () => setUi({ reviewOpen: false }), {
    panelRef: ref,
    ignoreSelector: '[data-review-toggle]',
    onEscape: close,
  })

  // 打开后把焦点放到当前场景（或关闭按钮）上
  useEffect(() => {
    if (!open) return
    const selected = ref.current?.querySelector<HTMLElement>('[data-scenario][aria-pressed="true"]')
    ;(selected ?? ref.current?.querySelector<HTMLElement>('[data-close]'))?.focus({ preventScroll: true })
  }, [open])

  if (!open) return null

  return (
    <div
      ref={ref}
      role="dialog"
      aria-labelledby="review-title"
      tabIndex={-1}
      style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden', left: 0, top: 0 }}
      className="fixed z-60 max-h-[calc(100dvh-12px)] w-[min(344px,calc(100vw-12px))] overflow-y-auto overscroll-contain rounded-md border border-border bg-card p-3 text-sm text-foreground shadow-overlay outline-none"
    >
      <div className="mb-2 flex items-center justify-between gap-3 border-b border-border-soft pb-2">
        <h2 id="review-title" className="text-sm font-semibold">
          原型评审
        </h2>
        <IconButton label="收起评审面板" data-close onClick={close} className="-mt-1 -mr-1">
          <Icon name="x" />
        </IconButton>
      </div>
      <div role="group" aria-label="预设场景" className="grid grid-cols-2 gap-1">
        {SCENARIOS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            data-scenario={key}
            aria-pressed={key === scenario}
            onClick={() => pickScenario(key)}
            className="inline-flex min-h-10 min-w-0 items-center rounded-sm border border-transparent bg-transparent px-2 py-2 text-left text-foreground outline-none hover:bg-surface-3 aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-accent-foreground"
          >
            {key} {label}
          </button>
        ))}
      </div>
      <span id="review-demo-title" className="mt-4 mb-2 block text-xs text-muted-foreground">
        状态演示
      </span>
      <div role="group" aria-labelledby="review-demo-title" className="grid grid-cols-3 gap-1">
        {DEMOS.map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            onClick={() => runDemo(kind)}
            className="inline-flex min-h-10 min-w-0 items-center justify-center rounded-sm border border-border bg-transparent px-2 py-2 text-[13px] text-foreground outline-none hover:bg-surface-3"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
