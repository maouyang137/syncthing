/* 应用根：登录态判断、主题 / 场景标记的全局副作用、演示用的定时器 */
import { useEffect } from 'react'
import { createHashRouter, RouterProvider, useNavigate } from 'react-router-dom'
import { addLog, mutate, useIsLive, useLoggedIn, useScenario } from '@/store/app'
import { setNavigator } from '@/app/navigation'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useUiStore } from '@/store/ui'
import type { LogLevel } from '@/lib/types'
import { AppShell } from '@/components/layout/AppShell'
import { Sidebar } from '@/components/layout/Sidebar'
import { DialogHost } from '@/components/overlays/DialogHost'
import { SystemStatusPop } from '@/components/overlays/SystemStatusPop'
import { Toaster } from '@/components/overlays/Toaster'
import { LoginPage } from '@/features/login/LoginPage'
import { ReviewPanel } from '@/features/review/ReviewPanel'
import { FolderDrawer } from '@/features/folder-drawer/FolderDrawer'
import { initializeService, refreshService } from '@/services/runtime'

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
  const loggedIn = useLoggedIn()
  const scenario = useScenario()
  const theme = useUiStore((s) => s.theme)
  const live = useIsLive()

  useEffect(() => {
    if (!live) return
    void initializeService()
    const timer = window.setInterval(() => { void refreshService() }, 5000)
    const onFocus = () => { void refreshService() }
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [live])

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
        <div className="app workspace-frame">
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
      <DialogHost />
      {!live && <ReviewPanel />}
      <Toaster />
    </>
  )
}

const router = createHashRouter([{
  path: '*',
  element: <><Navigator /><Root /></>,
}])

export function App() {
  return <TooltipProvider delayDuration={300}><RouterProvider router={router} /></TooltipProvider>
}
