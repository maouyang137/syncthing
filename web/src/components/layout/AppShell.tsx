/* 主区：独立滚动的 <main>；路由变化时回到顶部并把焦点交给它（同原型的 go()） */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import { Button } from '@/components/ui/button'
import { LocalPage } from '@/features/local/LocalPage'
import { DevicesPage } from '@/features/devices/DevicesPage'
import { LogsPage } from '@/features/logs/LogsPage'
import { HelpPage } from '@/features/help/HelpPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { ConnectionBanner } from '@/features/connection/ConnectionBanner'
import { FolderFormPage } from '@/features/folder-form/FolderFormDialog'
import { ServiceConnectionPage } from '@/features/settings/ServiceConnectionPage'
import { LocalConfigPage } from '@/features/local/LocalConfigPage'
import { FoldersPage } from '@/features/local/FoldersPage'
import { InstancesPage } from '@/features/instances/InstancesPage'
import { InstanceFormPage } from '@/features/instances/InstanceFormPage'
import { useIsLive } from '@/store/app'
import { useInstances } from '@/services/instances'

export function AppShell() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const collapsed = useSidebarCollapsed()
  const live = useIsLive()
  const { ready: instancesReady, activeId } = useInstances()
  const needsInstance = live && instancesReady && !activeId && !pathname.startsWith('/instances') && pathname !== '/local-service' && pathname !== '/help'

  // 折叠状态写到 <html> 上，布局、角标、提示都由 CSS 据此切换
  useEffect(() => {
    document.documentElement.dataset.sidebar = collapsed ? 'collapsed' : 'expanded'
  }, [collapsed])

  // 布局阶段就回到顶部并聚焦主区：页面自己的被动副作用（如恢复列表滚动位置）可以随后覆盖
  useLayoutEffect(() => {
    const main = mainRef.current
    if (!main) return
    main.scrollTo({ top: 0 })
    main.focus({ preventScroll: true })
  }, [pathname])

  return (
    <main ref={mainRef} className="main-area" tabIndex={-1}>
      <ConnectionBanner />
      <ErrorBoundary
        // 路由变化时重置：换一页就重新尝试渲染
        key={pathname}
        fallback={(retry) => (
          <section
            role="alert"
            className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface px-6 py-10 text-center"
          >
            <h2 className="text-base">这个页面没能显示</h2>
            <p className="text-[13px] text-muted-foreground">可以重试，或从侧边栏进入其它页面。</p>
            <Button variant="secondary" onClick={retry}>
              重试
            </Button>
          </section>
        )}
      >
        {needsInstance ? <Navigate to="/instances" replace /> : <Routes>
          {/* 二级视图（/folder/:id、/device/:id）仍属于各自的列表页 */}
          <Route path="/" element={<LocalPage />} />
          <Route path="/folders/new" element={<FolderFormPage />} />
          <Route path="/folder/:folderId" element={<LocalPage />} />
          <Route path="/folders" element={<FoldersPage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/device/:deviceId" element={<DevicesPage />} />
          <Route path="/logs" element={<LogsPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/instances" element={<InstancesPage />} />
          <Route path="/instances/new" element={<InstanceFormPage />} />
          <Route path="/instances/:instanceId/edit" element={<InstanceFormPage />} />
          <Route path="/local-service" element={<LocalConfigPage />} />
          <Route path="/settings" element={<Navigate to="/settings/general" replace />} />
          <Route path="/settings/service" element={<ServiceConnectionPage />} />
          <Route path="/settings/:cat" element={<SettingsPage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>}
      </ErrorBoundary>
    </main>
  )
}
