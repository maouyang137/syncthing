/* 站内导航的出口：动作函数（非 React 环境）也能跳转路由 */
import type { NavigateOptions, To } from 'react-router-dom'

type NavigateFn = (to: To, options?: NavigateOptions) => void

let navigateFn: NavigateFn | null = null

/** 由根组件在挂载后注入 */
export function setNavigator(fn: NavigateFn) {
  navigateFn = fn
}

export function navigateTo(to: To, options?: NavigateOptions) {
  navigateFn?.(to, options)
}
