/* 系统级操作：重启、升级、关闭、注销。演示数据下用定时器模拟状态变化 */
import { addLog, getData, isLive, mutate } from '@/store/app'
import { resetService, systemAction } from '@/services/runtime'
import { logoutManager } from '@/services/auth'
import { closeAllDialogs, closeDrawer, confirm, toast } from '@/store/ui'
import { navigateTo } from '@/app/navigation'
import { ExternalLink } from '@/components/shared/ExternalLink'
import { Button } from '@/components/ui/button'

type SystemKind = 'restarting' | 'upgrading' | 'shutdown'

export function confirmRestart(fromBanner = false) {
  const s = getData()
  confirm({
    title: '重启 Syncthing',
    body: <p>{fromBanner && s.needsRestart ? '重启后，已保存的设置才会生效。' : '同步中断约 10 秒。'}</p>,
    list: s.needsRestart ? s.restartNeededFor : ['所有连接会断开并在重启后自动恢复'],
    okText: '重启',
    onOk: () => doSystem('restarting'),
  })
}

export function confirmUpgrade() {
  const s = getData()
  const u = s.upgrade
  if (!u) return
  confirm({
    title: u.major ? `升级到 ${u.version}（重大版本）` : `升级到 ${u.version}`,
    danger: u.major,
    body: u.major ? (
      <p>
        <b>重大版本</b>，可能不兼容。
        <ExternalLink href={u.notes}>先读发行说明</ExternalLink>。
      </p>
    ) : (
      <p>同步短暂中断，完成后自动恢复。</p>
    ),
    list: [`当前版本 ${s.version} → 新版本 ${u.version}`],
    okText: u.major ? '我已了解，继续升级' : '升级',
    extra: (
      <Button variant="ghost" asChild>
        <ExternalLink href={u.notes}>发行说明</ExternalLink>
      </Button>
    ),
    onOk: () => doSystem('upgrading'),
  })
}

export function confirmShutdown() {
  confirm({
    title: '关闭 Syncthing',
    danger: true,
    body: <p>所有同步停止，直到重新启动。</p>,
    list: ['排队的同步中断，重启后继续', '不丢数据'],
    okText: '关闭',
    onOk: () => doSystem('shutdown'),
  })
}

export function confirmLogout() {
  confirm({
    title: '退出登录',
    hideFooterBorder: true,
    body: <p>{isLive() ? '退出当前管理账号，Syncthing 服务继续同步。' : '需重新登录。'}</p>,
    okText: '退出登录',
    onOk: () => {
      if (isLive()) {
        void logoutManager().then(() => { resetService(); closeAllDialogs(); closeDrawer(); navigateTo('/login', { replace: true }) })
          .catch((error) => toast(error instanceof Error ? error.message : '退出失败，请重试', undefined, 'error'))
        return
      }
      mutate((st) => {
        st.scenario = 'S6'
        st.loggedIn = false
      })
      navigateTo('/login', { replace: true })
    },
  })
}

export function doSystem(kind: SystemKind) {
  closeAllDialogs()
  closeDrawer()
  if (isLive()) {
    void systemAction(kind)
    return
  }
  mutate((st) => {
    st.data.systemStatus = { [kind]: true }
    if (kind === 'restarting') st.data.systemStatus!.saving = true
  })
  if (kind === 'shutdown') {
    addLog('信息', '收到关闭请求')
    setTimeout(() => {
      mutate((st) => {
        st.data.systemStatus = { shutdown: true }
      })
    }, 300)
    return
  }
  setTimeout(
    () => {
      mutate((st) => {
        const s = st.data
        if (kind === 'upgrading' && s.upgrade) {
          s.version = s.upgrade.version
          s.upgrade = null
          s.logs.push({ at: new Date().toISOString(), lv: '信息', m: '已升级到 ' + s.version })
        }
        s.needsRestart = false
        s.restartNeededFor = []
        s.systemStatus = { reconnecting: new Date().toISOString() }
      })
      setTimeout(() => {
        mutate((st) => {
          st.data.systemStatus = null
          st.data.uptime = 12
        })
        toast(kind === 'upgrading' ? `已升级到 ${getData().version}` : '已重启，设置已生效')
      }, 1200)
    },
    kind === 'upgrading' ? 4200 : 2600,
  )
}
