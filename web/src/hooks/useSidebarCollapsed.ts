import { useEffect, useState } from 'react'
import { useUiStore } from '@/store/ui'

/** 侧边栏当前是否折叠：用户点过就按偏好，否则跟随窗口宽度（≤1024 自动折叠） */
export function useSidebarCollapsed(): boolean {
  const pref = useUiStore((s) => s.sidebarCollapsed)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1024px)').matches)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1024px)')
    const onChange = () => setNarrow(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return pref ?? narrow
}
