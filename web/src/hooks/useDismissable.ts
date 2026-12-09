import { useEffect, useRef, type RefObject } from 'react'

export interface DismissOptions {
  panelRef: RefObject<HTMLElement | null>
  /** 在这些元素上按下不算「外部」（通常是触发按钮） */
  ignore?: RefObject<HTMLElement | null>[]
  /** 同上，按选择器匹配（触发按钮不在当前组件里时用） */
  ignoreSelector?: string
  /** Esc 的处理；默认与外部点击相同 */
  onEscape?: () => void
}

/** 浮层的关闭行为：外部按下、焦点移出、Esc。监听器只在打开期间存在 */
export function useDismissable(open: boolean, onDismiss: () => void, options: DismissOptions) {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    if (!open) return
    const isInside = (target: EventTarget | null) => {
      const node = target as Node | null
      const { panelRef, ignore = [], ignoreSelector } = latest.current
      if (!node) return true
      if (panelRef.current?.contains(node)) return true
      if (ignore.some((ref) => ref.current?.contains(node))) return true
      return ignoreSelector
        ? node instanceof Element && node.closest(ignoreSelector) !== null
        : false
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!isInside(event.target)) onDismiss()
    }
    const onFocusIn = (event: FocusEvent) => {
      if (!isInside(event.target)) onDismiss()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      const { onEscape } = latest.current
      if (onEscape) onEscape()
      else onDismiss()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, onDismiss])
}
