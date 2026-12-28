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
import { pushDialog, setUi, toggleTheme, useUiStore } from '@/store/ui'
import { cn } from '@/lib/utils'
import { useIsLive, useSystem } from '@/store/app'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { InfoPopover } from '@/features/local/InfoPopover'
import { refreshService } from '@/services/runtime'
import { useInstances } from '@/services/instances'
import { useAuth } from '@/services/auth'

function NavItem({
  to,
  label,
  icon,
  current,
  tool = false,
  disabled = false,
}: {
  to: string
  label: string
  icon: IconName
  current: boolean
  /** 工具区的高度与排列（36px，排在分隔线下方） */
  tool?: boolean
  disabled?: boolean
}) {
  const navigate = useNavigate()
  return (
    <a
      href={`#${to}`}
      className={cn(tool ? 'sb-tool' : 'sb-tab')}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      title={disabled ? '请先选择服务实例' : undefined}
      onClick={(event) => {
        event.preventDefault()
        if (!disabled) navigate(to)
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
  const username = useAuth((state) => state.username)
  const currentInstance = instances.find((instance) => instance.id === activeId)
  const { offline, canWrite } = useServiceAccess()
  const dark = useUiStore((s) => s.theme) === 'dark'
  const { pathname } = useLocation()
  const moreRef = useRef<HTMLButtonElement>(null)
  const [serviceDetails, setServiceDetails] = useState<'listeners' | 'discovery' | null>(null)

  const toolsMenu = <DropdownMenu onOpenChange={(open) => open && setUi({ notificationsOpen: false })}>
    <DropdownMenuTrigger asChild>
      <button type="button" ref={moreRef} className={live ? 'sb-account-menu' : 'sb-tool sb-desktop'} aria-label={live ? `账号 ${username}` : '更多'} aria-haspopup="menu">
        <Icon name={live ? 'user' : 'more'} />
        <span className={live ? 'sb-account-name' : 'sb-tool-text'}>{live ? username : '更多'}</span>
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent side={live ? 'top' : 'right'} align={live ? 'start' : 'end'} sideOffset={live ? 8 : 20}>
      {live && <DropdownMenuItem disabled={!currentInstance || !system.id} onSelect={() => pushDialog({ kind: 'show-id' })}>
        <MenuIcon name="info" />显示实例 ID
      </DropdownMenuItem>}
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
      <DropdownMenuItem disabled={live && !currentInstance} onSelect={() => setServiceDetails('listeners')}>
        <MenuIcon name="lan" />监听程序
      </DropdownMenuItem>
      <DropdownMenuItem disabled={live && !currentInstance} onSelect={() => setServiceDetails('discovery')}>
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
      {live && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => confirmLogout()}>
          <MenuIcon name="logout" className="text-destructive" />
          退出登录
        </DropdownMenuItem>
      </>}
    </DropdownMenuContent>
  </DropdownMenu>

  return (
    <header className="sidebar workspace-sidebar">
      <div className="sb-left">
        <div className="sb-head">
          <span className="sb-brand">
            <BrandMark />
            <span className="sb-brand-text">Syncthing</span>
          </span>
        </div>

        <nav className="sb-tabs" id="sidebar-nav" aria-label="主入口">
          {live ? <>
            <span className="sb-caption">工作空间</span>
            <NavItem to="/instances" label="服务实例" icon="server" current={pathname.startsWith('/instances')} />
            <span className="sb-current-instance" title={currentInstance?.name}>{currentInstance?.name || '尚未选择'}</span>
            <NavItem to="/" label="同步概览" icon="refresh" current={!!currentInstance && pathname === '/'} disabled={!currentInstance} />
            <NavItem to="/folders" label="文件夹" icon="folder" current={!!currentInstance && (pathname === '/folders' || pathname === '/folders/new' || pathname.startsWith('/folder/'))} disabled={!currentInstance} />
            <NavItem to="/devices" label="对端设备" icon="network" current={!!currentInstance && (pathname === '/devices' || pathname.startsWith('/device/'))} disabled={!currentInstance} />
            <NavItem to="/logs" label="日志" icon="logs" current={!!currentInstance && pathname.startsWith('/logs')} disabled={!currentInstance} />
            <NavItem to="/settings/general" label="实例设置" icon="settings" current={!!currentInstance && pathname.startsWith('/settings') && pathname !== '/settings/service'} disabled={!currentInstance} />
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

        {!live && <button
          type="button"
          className="sb-tool sb-desktop"
          aria-label={live ? '显示实例 ID' : '显示本机 ID'}
          onClick={() => pushDialog({ kind: 'show-id' })}
        >
          <Icon name="info" />
          <span className="sb-tool-text">{live ? '显示实例 ID' : '显示本机 ID'}</span>
        </button>}

        {!live && toolsMenu}
      </div>
      {live ? <div className="sb-account">
        {toolsMenu}
      </div> : <div className="sb-service sb-desktop">
        <span className={`service-dot ${offline ? 'is-offline' : ''}`} />
        <div><strong>{system.name || '本机同步服务'}</strong><span>演示数据</span></div>
      </div>}
      {serviceDetails && <InfoPopover kind={serviceDetails} anchor={moreRef} onClose={() => setServiceDetails(null)} />}
    </header>
  )
}
