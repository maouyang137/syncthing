/* 监听程序 / 设备发现的信息弹层的开关状态 */
import { useRef, useState } from 'react'

export function useInfoPopover() {
  const [open, setOpen] = useState<'listeners' | 'discovery' | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const toggle = (kind: 'listeners' | 'discovery') => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    if (open === kind) {
      setOpen(null)
      return
    }
    anchor.current = event.currentTarget
    setOpen(kind)
  }
  return { open, toggle, close: () => setOpen(null), anchor }
}
