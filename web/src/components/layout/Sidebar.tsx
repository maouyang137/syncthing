/* 左侧导航：品牌 + 主入口 + 工具（主题、通知、显示 ID、设置、更多、评审） */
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
import { NotificationCenter } from '@/components/overlays/NotificationCenter'
import { ReviewEntry } from '@/features/review/ReviewPanel'
import { confirmLogout, confirmRestart, confirmShutdown } from '@/features/system/actions'
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed'
import { pushDialog, setUi, toggleSidebar, toggleTheme, useUiStore } from '@/store/ui'
import { cn } from '@/lib/utils'
import { useIsLive } from '@/store/app'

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
  const dark = useUiStore((s) => s.theme) === 'dark'
  const collapsed = useSidebarCollapsed()
  const { pathname } = useLocation()
  const toggleLabel = collapsed ? '展开侧边栏' : '折叠侧边栏'

  return (
    <header className="sidebar">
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
          <NavItem
            to="/"
            label="本机"
            icon="folder"
            current={pathname === '/' || pathname.startsWith('/folder/')}
          />
          <NavItem
            to="/devices"
            label="远程设备"
            icon="devices"
            current={pathname === '/devices' || pathname.startsWith('/device/')}
          />
          <NavItem to="/logs" label="日志" icon="logs" current={pathname.startsWith('/logs')} />
          <NavItem to="/help" label="帮助" icon="help" current={pathname.startsWith('/help')} />
        </nav>
      </div>

      <div className="sb-right" id="sidebar-tools" role="group" aria-label="工具">
        <button
          type="button"
          className="sb-tool sb-desktop"
          aria-label="切换主题"
          aria-pressed={dark}
          onClick={toggleTheme}
        >
          <Icon name={dark ? 'sun' : 'moon'} />
          <span className="sb-tool-text">切换主题</span>
        </button>

        <NotificationCenter />

        <button
          type="button"
          className="sb-tool sb-desktop"
          aria-label="显示 ID"
          onClick={() => pushDialog({ kind: 'show-id' })}
        >
          <Icon name="qrId" />
          <span className="sb-tool-text">显示 ID</span>
        </button>

        <NavItem to="/settings" label="设置" icon="settings" tool current={pathname.startsWith('/settings')} />

        <DropdownMenu onOpenChange={(open) => open && setUi({ notificationsOpen: false })}>
          <DropdownMenuTrigger asChild>
            <button type="button" className="sb-tool sb-desktop" aria-label="更多">
              <Icon name="more" />
              <span className="sb-tool-text">更多</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" sideOffset={20}>
            <DropdownMenuItem onSelect={() => pushDialog({ kind: 'support-bundle' })}>
              <MenuIcon name="download" />
              支持捆绑包
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => pushDialog({ kind: 'about' })}>
              <MenuIcon name="info" />
              关于
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => confirmRestart()}>
              <MenuIcon name="restart" />
              重启
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => confirmShutdown()}>
              <MenuIcon name="power" />
              关闭
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => confirmLogout()}>
              <MenuIcon name="logout" className="text-destructive" />
              注销
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {!live && <ReviewEntry />}
      </div>
    </header>
  )
}
