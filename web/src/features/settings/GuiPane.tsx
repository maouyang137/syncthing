/* 设置 · 界面：监听地址（含校验）、登录信息、HTTPS、主题、UNIX 套接字权限 */
import { useSystem } from '@/store/app'
import type { ThemeMode } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Icon } from '@/components/shared/icons'
import { Notice } from '@/components/shared/primitives'
import { SimpleSelect } from '@/components/shared/select'
import { validateGuiAddress } from './actions'
import { SetCard, SetRow } from './parts'
import type { PaneProps } from './parts'

export function GuiPane({ draft, patch }: PaneProps) {
  const data = useSystem()
  // 原型在渲染后校验一次地址；这里直接由当前值推导
  const addr = validateGuiAddress(draft.guiAddress)

  return (
    <SetCard title="界面">
      <SetRow
        label="监听地址"
        htmlFor="set-gui-address"
        help="保持 127.0.0.1。"
        error={addr.msg}
        warning={addr.warn ? '允许从其它机器访问管理界面。请务必设置密码，否则同一网络内的任何人都能控制 Syncthing。' : ''}
      >
        <Input
          id="set-gui-address"
          value={draft.guiAddress}
          placeholder="127.0.0.1:8384"
          className={`font-mono text-[13px] ${addr.msg ? 'border-destructive' : addr.warn ? 'border-warn' : ''}`}
          onChange={(e) =>
            patch((d) => {
              d.guiAddress = e.target.value
            })
          }
        />
      </SetRow>
      <SetRow label="用户名" htmlFor="set-gui-user" help="留空为不需要登录。">
        <Input
          id="set-gui-user"
          autoComplete="off"
          value={draft.guiUser}
          onChange={(e) =>
            patch((d) => {
              d.guiUser = e.target.value
            })
          }
        />
      </SetRow>
      <SetRow label="密码" htmlFor="set-gui-password" help="留空为不需要密码。">
        <Input
          id="set-gui-password"
          type="password"
          autoComplete="new-password"
          value={draft.guiPassword}
          onChange={(e) =>
            patch((d) => {
              d.guiPassword = e.target.value
            })
          }
        />
      </SetRow>
      <SetRow label="使用 HTTPS">
        <Switch
          checked={draft.useTls}
          onCheckedChange={(v) =>
            patch((d) => {
              d.useTls = v
            })
          }
        />
      </SetRow>
      <SetRow label="启动浏览器" help="启动时自动打开管理界面。">
        <Switch
          checked={draft.openBrowser}
          onCheckedChange={(v) =>
            patch((d) => {
              d.openBrowser = v
            })
          }
        />
      </SetRow>
      <SetRow label="主题">
        <SimpleSelect
          value={draft.theme}
          label="主题"
          options={[
            { value: 'light', label: '亮色' },
            { value: 'dark', label: '暗色' },
          ]}
          onValueChange={(v) =>
            patch((d) => {
              d.theme = v as ThemeMode
            })
          }
          triggerClassName="w-auto min-w-[140px]"
        />
      </SetRow>
      <SetRow label="UNIX 套接字权限" htmlFor="set-unix-perm" help="仅 unix:// 时生效。">
        <Input
          id="set-unix-perm"
          value={draft.unixSocketPermissions}
          placeholder="例如 0770"
          className="font-mono text-[13px]"
          onChange={(e) =>
            patch((d) => {
              d.unixSocketPermissions = e.target.value
            })
          }
        />
      </SetRow>
      {data.guiOverridden && (
        <Notice tone="warn" className="mx-6 mb-4">
          <Icon name="alert" />
          <span>监听地址已被启动参数覆盖。</span>
        </Notice>
      )}
    </SetCard>
  )
}
