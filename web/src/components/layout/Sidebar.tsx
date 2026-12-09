/* 左侧导航：品牌 + 主入口 + 工具（主题、通知、显示 ID、设置、更多、评审） */
import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  MenuIcon,
} from '@/components/ui/dropdown-menu'
import { BrandMark, Icon, type IconName } from '@/components/shared/icons'
import { setReviewOpen } from '@/features/review/reviewState'
import { confirmLogout, confirmRestart, confirmShutdown } from '@/features/system/actions'
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed'
import { pushDialog, setUi, toggleSidebar, toggleTheme, useUiStore } from '@/store/ui'
import { cn } from '@/lib/utils'
import { useIsLive, useSystem } from '@/store/app'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { InfoPopover } from '@/features/local/InfoPopover'
import { refreshService } from '@/services/runtime'
import { useInstances } from '@/services/instances'

function NavItem({
  to,
  label,
  icon,
  current,
  tool = false,
}: {
  to: string
  label: string
  icon: IconName
  current: boolean
  /** 工具区的高度与排列（36px，排在分隔线下方） */
  tool?: boolean
}) {
  const navigate = useNavigate()
  return (
    <a
      href={`#${to}`}
      className={cn(tool ? 'sb-tool' : 'sb-tab')}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => {
        event.preventDefault()
        navigate(to)
      }}
    >
      <Icon name={icon} />
      <span className={tool ? 'sb-tool-text' : 'sb-tab-text'}>{label}</span>
    </a>
  )
}

export function Sidebar() {
  const live = useIsLive()
  const system = useSystem()
  const { activeId, instances } = useInstances()
  const currentInstance = instances.find((instance) => instance.id === activeId)
  const { offline, canWrite } = useServiceAccess()
  const dark = useUiStore((s) => s.theme) === 'dark'
  const collapsed = useSidebarCollapsed()
  const { pathname } = useLocation()
  const moreRef = useRef<HTMLButtonElement>(null)
  const [serviceDetails, setServiceDetails] = useState<'listeners' | 'discovery' | null>(null)
  const toggleLabel = collapsed ? '展开侧边栏' : '折叠侧边栏'

  return (
    <header className="sidebar workspace-sidebar">
      <div className="sb-left">
        <div className="sb-head">
          <span className="sb-brand">
            <BrandMark />
            <span className="sb-brand-text">Syncthing</span>
          </span>
          <button
            type="button"
            className="sb-collapse"
            aria-expanded={!collapsed}
            aria-controls="sidebar-nav sidebar-tools"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={toggleSidebar}
          >
            <Icon name="sidebar" />
          </button>
        </div>

        <nav className="sb-tabs" id="sidebar-nav" aria-label="主入口">
          {live ? <>
            <span className="sb-caption">工作空间</span>
            <NavItem to="/instances" label="服务实例" icon="server" current={pathname.startsWith('/instances')} />
            {currentInstance && <>
              <span className="sb-current-instance" title={currentInstance.name}>当前实例 · {currentInstance.name}</span>
              <NavItem to="/" label="同步概览" icon="refresh" current={pathname === '/'} />
              <NavItem to="/folders" label="文件夹" icon="folder" current={pathname === '/folders' || pathname === '/folders/new' || pathname.startsWith('/folder/')} />
              <NavItem to="/devices" label="对端设备" icon="network" current={pathname === '/devices' || pathname.startsWith('/device/')} />
              <NavItem to="/logs" label="日志" icon="logs" current={pathname.startsWith('/logs')} />
              <NavItem to="/settings/general" label="实例设置" icon="settings" current={pathname.startsWith('/settings') && pathname !== '/settings/service'} />
            </>}
          </> : <>
            <span className="sb-caption">工作空间</span>
            <NavItem to="/" label="本机" icon="monitor" current={pathname === '/' || pathname === '/folders/new' || pathname.startsWith('/folder/')} />
            <NavItem to="/devices" label="远程设备" icon="network" current={pathname === '/devices' || pathname.startsWith('/device/')} />
            <NavItem to="/logs" label="日志" icon="logs" current={pathname.startsWith('/logs')} />
            <NavItem to="/help" label="帮助" icon="help" current={pathname.startsWith('/help')} />
          </>}
        </nav>
        {!live && <nav className="sb-folders sb-desktop" aria-label="文件夹快捷入口">
          <span className="sb-caption">文件夹</span>
          {system.folders.map((folder) => <NavItem key={folder.id} to={`/folder/${encodeURIComponent(folder.id)}`} label={folder.label || folder.id} icon="folder" current={pathname === `/folder/${encodeURIComponent(folder.id)}`} />)}
          {!system.folders.length && <span className="sb-empty">添加文件夹后显示在这里</span>}
        </nav>}
      </div>

      <div className="sb-right" id="sidebar-tools" role="group" aria-label="工具">
        <span className="sb-caption sb-desktop">{live ? '应用' : '设置'}</span>
        {live ? <>
          <NavItem to="/local-service" label="本机" icon="monitor" tool current={pathname === '/local-service'} />
          <NavItem to="/help" label="帮助" icon="help" tool current={pathname.startsWith('/help')} />
        </> : <NavItem to="/settings" label="设置" icon="settings" tool current={pathname.startsWith('/settings')} />}

        {(!live || system.id) && <button
          type="button"
          className="sb-tool sb-desktop"
          aria-label={live ? '显示实例 ID' : '显示本机 ID'}
          onClick={() => pushDialog({ kind: 'show-id' })}
        >
          <Icon name="info" />
          <span className="sb-tool-text">{live ? '显示实例 ID' : '显示本机 ID'}</span>
        </button>}

        <DropdownMenu onOpenChange={(open) => open && setUi({ notificationsOpen: false })}>
          <DropdownMenuTrigger asChild>
            <button type="button" ref={moreRef} className="sb-tool sb-desktop" aria-label="更多" aria-haspopup="menu">
              <Icon name="more" />
              <span className="sb-tool-text">更多</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" sideOffset={20}>
            <DropdownMenuItem onSelect={toggleTheme}>
              <MenuIcon name={dark ? 'sun' : 'moon'} />
              {dark ? '切换浅色主题' : '切换深色主题'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => pushDialog({ kind: 'support-bundle' })}>
              <MenuIcon name="download" />
              支持捆绑包
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => pushDialog({ kind: 'about' })}>
              <MenuIcon name="info" />
              关于
            </DropdownMenuItem>
            {!live && <DropdownMenuItem onSelect={() => setReviewOpen(true, moreRef.current)}>
              <MenuIcon name="sliders" />
              原型评审
            </DropdownMenuItem>}
            <DropdownMenuSeparator />
            {live && (
              <DropdownMenuItem disabled={!canWrite} onSelect={() => { void refreshService() }}>
                <MenuIcon name="refresh" />刷新服务状态
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setServiceDetails('listeners')}>
              <MenuIcon name="lan" />监听程序
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setServiceDetails('discovery')}>
              <MenuIcon name="globe" />设备发现
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!canWrite} onSelect={() => confirmRestart()}>
              <MenuIcon name="restart" />
              重启
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canWrite} onSelect={() => confirmShutdown()}>
              <MenuIcon name="power" />
              关闭
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => confirmLogout()}>
              <MenuIcon name="logout" className="text-destructive" />
              注销
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="sb-service sb-desktop">
        <span className={`service-dot ${offline || (live && !currentInstance) ? 'is-offline' : ''}`} />
        <div><strong>{live ? currentInstance?.name || '尚未选择实例' : system.name || '本机同步服务'}</strong><span className={offline || (live && !currentInstance) ? 'text-warn' : ''}>{live ? !currentInstance ? '请先添加服务实例' : offline ? '服务暂时不可用' : '同步服务已连接' : '演示数据'}</span></div>
      </div>
      {serviceDetails && <InfoPopover kind={serviceDetails} anchor={moreRef} onClose={() => setServiceDetails(null)} />}
    </header>
  )
}
