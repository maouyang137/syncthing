/* 外部链接：Tauri 下用系统浏览器打开，浏览器预览时开新标签页 */
import type { ReactNode } from 'react'
import { openExternal } from '@/lib/env'

export function ExternalLink({
  href,
  className,
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}) {
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        event.preventDefault()
        void openExternal(href)
      }}
    >
      {children}
    </a>
  )
}
