/* 评审面板的开关与动作（面板组件见 ReviewPanel.tsx）。独立于产品状态 */
import { applyScenario, getData, mutate } from '@/store/app'
import { openFolderDrawer, resetUiForScenario, setUi, toast } from '@/store/ui'
import { navigateTo } from '@/app/navigation'
import type { ScenarioKey } from '@/data/demo'

/** 打开面板的那颗入口按钮（侧边栏或登录页） */
export const reviewTrigger: { current: HTMLElement | null } = { current: null }

/** 打开 / 收起评审面板。收起时把焦点还给入口；`restoreFocus=false` 用于点击外部 */
export function setReviewOpen(open: boolean, el?: HTMLElement | null, restoreFocus = true) {
  if (open) {
    if (el) reviewTrigger.current = el
    setUi({ reviewOpen: true, notificationsOpen: false })
    return
  }
  const target = reviewTrigger.current
  setUi({ reviewOpen: false })
  if (restoreFocus && target && target.isConnected) target.focus({ preventScroll: true })
}

/** 切换预设场景：回到本机页、界面状态复位、面板收起 */
export function pickScenario(key: ScenarioKey) {
  const back = reviewTrigger.current
  applyScenario(key)
  resetUiForScenario()
  setUi({ reviewOpen: false })
  navigateTo('/', { replace: true })
  requestAnimationFrame(() => back?.focus({ preventScroll: true }))
}

export function runDemo(kind: 'loading' | 'drawer-loading' | 'conn-error') {
  if (kind === 'loading') {
    mutate((st) => {
      st.loading = 'list'
    })
    setTimeout(() => {
      mutate((st) => {
        st.loading = null
      })
    }, 1200)
  } else if (kind === 'drawer-loading') {
    const f = getData().folders[0]
    if (!f) {
      toast('当前场景没有文件夹可打开')
      return
    }
    openFolderDrawer(f.id)
  } else {
    mutate((st) => {
      st.data.systemStatus = { connError: true, reconnecting: new Date().toISOString() }
    })
    toast('模拟连接错误：管理界面与后端失联，正在自动重试')
    setTimeout(() => {
      mutate((st) => {
        st.data.systemStatus = null
      })
    }, 5000)
  }
}
