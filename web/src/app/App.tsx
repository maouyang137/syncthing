/* 应用根：登录态判断、主题 / 场景标记的全局副作用、演示用的定时器 */
import { useEffect } from 'react'
import { createHashRouter, RouterProvider, useNavigate } from 'react-router-dom'
import { addLog, mutate, useAppStore, useIsLive, useLoggedIn, useScenario } from '@/store/app'
import { setNavigator } from '@/app/navigation'
import { TooltipProvider } from '@/components/ui/tooltip'
import { closeAllDialogs, closeDrawer, useUiStore } from '@/store/ui'
import type { LogLevel } from '@/lib/types'
import { AppShell } from '@/components/layout/AppShell'
import { Sidebar } from '@/components/layout/Sidebar'
import { DialogHost } from '@/components/overlays/DialogHost'
import { SystemStatusPop } from '@/components/overlays/SystemStatusPop'
import { Toaster } from '@/components/overlays/Toaster'
import { Icon } from '@/components/shared/icons'
import { LoginPage } from '@/features/login/LoginPage'
import { ReviewPanel } from '@/features/review/ReviewPanel'
import { FolderDrawer } from '@/features/folder-drawer/FolderDrawer'
import { refreshService, resetService, useService } from '@/services/runtime'
import { initializeAuth, useAuth } from '@/services/auth'
import { refreshEngine } from '@/services/engine'
import { connectSelectedInstance, finishInstanceReload, refreshInstances, useInstances } from '@/services/instances'

function Navigator() {
  const navigate = useNavigate()
  useEffect(() => setNavigator(navigate), [navigate])
  return null
}

/* 日志页停留时定期追加的模拟日志 */
const LOG_POOL: [LogLevel, string][] = [
  ['信息', '全局发现：向 discovery-lookup.syncthing.net 发送查询，2 个响应'],
  ['信息', '文件夹「文档」监视更改：检测到 1 个改动，已排队扫描'],
  ['信息', '完成对设备 E7Q5F3A… 的索引交换'],
  ['信息', '设备 P56IOI7…（家里的台式机）保持连接 tcp 192.168.1.20:22000，空闲 2m10s'],
  ['警告', '设备 A3G4B9C…（手机）连接失败：connection refused；50 秒后重试'],
  ['信息', '本地发现：收到广播来自 192.168.1.44 (B2D8E1F…)'],
]

/** 演示数据的动态部分：S2 的速率与同步进度跳动；日志页的滚动日志 */
function useDemoTickers() {
  const scenario = useScenario()
  const live = useIsLive()

  useEffect(() => {
    if (live || scenario !== 'S2') return
    const id = window.setInterval(() => {
      mutate((st) => {
        const s = st.data
        s.downRate = Math.max(200, Math.round(6840 + (Math.random() - 0.5) * 1800))
        s.upRate = Math.max(100, Math.round(2120 + (Math.random() - 0.5) * 600))
        const photos = s.folders.find((f) => f.id === 'photos')
        if (photos && photos.state === 'syncing') photos.progress = Math.min(100, photos.progress + 1.5)
      })
    }, 1200)
    return () => window.clearInterval(id)
  }, [scenario, live])

  useEffect(() => {
    if (live) return
    const id = window.setInterval(() => {
      if (document.hidden || !window.location.hash.startsWith('#/logs')) return
      const [lv, m] = LOG_POOL[Math.floor(Math.random() * LOG_POOL.length)]
      addLog(lv, m)
    }, 2500)
    return () => window.clearInterval(id)
  }, [live])
}

function Root() {
  const demoLoggedIn = useLoggedIn()
  const authenticated = useAuth((state) => state.authenticated)
  const scenario = useScenario()
  const theme = useUiStore((s) => s.theme)
  const live = useIsLive()
  const loggedIn = live ? authenticated : demoLoggedIn

  useEffect(() => {
    if (!live) return
    const expired = () => {
      useAuth.setState({ authenticated: false, error: '登录已失效，请重新登录' })
      useAppStore.setState({ loggedIn: false })
      resetService()
      closeAllDialogs()
      closeDrawer()
    }
    window.addEventListener('manager-session-expired', expired)
    void initializeAuth()
    return () => window.removeEventListener('manager-session-expired', expired)
  }, [live])

  useEffect(() => {
    if (!live || !authenticated) return
    let refreshing = false
    const refresh = async () => {
      if (refreshing) return
      refreshing = true
      try {
        await refreshInstances()
        if (!useAuth.getState().authenticated) return
        const activeId = useInstances.getState().activeId
        if (!activeId) resetService()
        else if (useService.getState().status === 'disconnected') await connectSelectedInstance()
        else await refreshService()
        await refreshEngine()
      } catch (error) {
        useInstances.setState({ ready: true, error: error instanceof Error ? error.message : '无法读取服务实例' })
      } finally { refreshing = false; await finishInstanceReload() }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 5000)
    const onFocus = () => { void refresh() }
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [live, authenticated])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    // <html data-view="login"> 让 toast 居中（没有侧边栏可偏移）
    document.documentElement.dataset.view = loggedIn ? 'app' : 'login'
    document.documentElement.dataset.scenario = scenario
  }, [loggedIn, scenario])

  useDemoTickers()

  return (
    <>
      {loggedIn ? (
        <div className={`app workspace-frame${live ? ' multi-instance' : ''}`}>
          <Sidebar />
          <AppShell />
        </div>
      ) : (
        <LoginPage />
      )}
      {loggedIn && (
        <>
          <SystemStatusPop />
          <FolderDrawer />
        </>
      )}
      {loggedIn && <InstanceTransition />}
      <DialogHost />
      {!live && <ReviewPanel />}
      <Toaster />
    </>
  )
}

function InstanceTransition() {
  const switching = useInstances((state) => state.switching)
  const target = useInstances((state) => state.switchTarget)
  if (!switching) return null
  return <div className="instance-transition" role="status" aria-live="polite">
    <div className="instance-transition-card">
      <span className="instance-transition-mark"><Icon name="refresh" /></span>
      <strong>正在切换到 {target}</strong>
      <p>重新载入此实例的文件夹、设备和同步状态…</p>
    </div>
  </div>
}

const router = createHashRouter([{
  path: '*',
  element: <><Navigator /><Root /></>,
}])

export function App() {
  return <TooltipProvider delayDuration={300}><RouterProvider router={router} /></TooltipProvider>
}
