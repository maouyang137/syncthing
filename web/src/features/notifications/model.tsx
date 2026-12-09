/* 通知中心的数据：把安全提醒、待处理请求、错误、系统提醒收进一组条目，按固定顺序分组 */
import { deviceName, getData, isLive, mutate } from '@/store/app'
import { runServiceAction } from '@/services/runtime'
import type { SystemInfo } from '@/lib/types'
import type { IconName } from '@/components/shared/icons'
import { confirmRestart, confirmUpgrade } from '@/features/system/actions'
import {
  acceptDeviceRequest,
  acceptFolderRequest,
  dismissRequest,
  ignoreRequest,
  shareExistingFolder,
} from '@/features/requests/actions'

export type NotifGroup = 'danger' | 'request' | 'errors' | 'system'
export type NotifSeverity = 'danger' | 'request' | 'warn' | 'info'

export interface NotifAction {
  kind: 'primary' | 'secondary' | 'ghost'
  label: string
  run: () => void
}

export interface NotifListRow {
  /** 时间列；无则不显示 */
  t?: string | null
  /** 只显示时分 */
  hm?: boolean
  m: string
}

export interface NotifItem {
  key: string
  group: NotifGroup
  sev: NotifSeverity
  icon: IconName
  title: string
  desc?: string
  time?: string | null
  list?: NotifListRow[]
  actions?: NotifAction[]
}

export const GROUP_ORDER: NotifGroup[] = ['danger', 'request', 'errors', 'system']

export const GROUP_LABEL: Record<NotifGroup, string> = {
  danger: '安全',
  request: '待处理请求',
  errors: '错误',
  system: '系统',
}

const ANNOUNCEMENT_TITLE: Record<string, string> = {
  password: '尚未设置界面密码',
  watch: '监视更改',
  crash: '崩溃报告',
  'upgrade-channel': '自动升级',
}

/** 通知里的动作需要的导航能力（点击时通知弹层已经关闭） */
export interface NotifNav {
  go: (view: 'settings' | 'logs', cat?: string) => void
  openFolder: (id: string) => void
}

/** 已读键：切换场景后重新计数 */
export const notifKey = (scenario: string, key: string) => `${scenario}:${key}`

export function collectNotifications(s: SystemInfo, nav: NotifNav): { items: NotifItem[]; groups: NotifGroup[] } {
  const out: NotifItem[] = []

  if (s.remoteAccessNoPassword) {
    out.push({
      key: 'sec-remote',
      group: 'danger',
      sev: 'danger',
      icon: 'shield',
      title: '管理界面允许远程无密码访问',
      desc: '同一网络内的任何设备都能打开这个页面并控制 Syncthing。',
      time: null,
      actions: [{ kind: 'primary', label: '设置密码', run: () => nav.go('settings', 'gui') }],
    })
  }

  for (const r of s.requests) {
    const isDevice = r.kind === 'device'
    const existing = s.folders.some((f) => f.id === r.folderId)
    out.push({
      key: 'req-' + r.id,
      group: 'request',
      sev: 'request',
      icon: isDevice ? 'devices' : 'folder',
      title: isDevice
        ? `设备 ${r.name || r.deviceId.split('-')[0]} 想要连接`
        : `${r.deviceName || deviceName(r.deviceId)} 想要共享文件夹 ${r.folderLabel || r.folderId}`,
      desc: isDevice ? `ID ${r.deviceId}${r.address ? ' · ' + r.address : ''}` : `文件夹 ID ${r.folderId}`,
      time: r.at,
      actions: [
        {
          kind: 'primary',
          label: isDevice ? '添加设备' : existing ? '共享' : '添加',
          run: () => (isDevice ? acceptDeviceRequest(r) : existing ? shareExistingFolder(r) : acceptFolderRequest(r)),
        },
        { kind: 'ghost', label: '永久忽略', run: () => ignoreRequest(r) },
        { kind: 'ghost', label: '暂不处理', run: () => dismissRequest(r) },
      ],
    })
  }

  if (s.needsRestart) {
    out.push({
      key: 'restart',
      group: 'system',
      sev: 'warn',
      icon: 'restart',
      title: '需要重启',
      desc: '已保存未生效：' + s.restartNeededFor.join('；'),
      time: null,
      actions: [{ kind: 'primary', label: '重启', run: () => confirmRestart(true) }],
    })
  }

  if (s.upgrade) {
    const u = s.upgrade
    out.push({
      key: 'upgrade-' + u.version,
      group: 'system',
      sev: u.major ? 'danger' : 'info',
      icon: u.major ? 'alert' : 'download',
      title: (u.major ? '重大版本 ' : '有新版本 ') + u.version,
      desc: u.major ? '可能不兼容，请先阅读发行说明。' : '升级过程中同步会短暂中断。',
      time: null,
      actions: [{ kind: 'primary', label: u.major ? '查看并升级' : '升级', run: () => confirmUpgrade() }],
    })
  }

  for (const a of s.announcements) {
    const dropAnnouncement = () => {
      const id = a.id
      mutate((st) => {
        st.data.announcements = st.data.announcements.filter((x) => x.id !== id)
      })
    }
    let main: NotifAction
    if (a.kind === 'password') {
      main = { kind: 'primary', label: '设置密码', run: () => nav.go('settings', 'gui') }
    } else if (a.kind === 'watch') {
      main = {
        kind: 'secondary',
        label: '为所有文件夹启用',
        run: () => {
          mutate((st) => {
            for (const f of st.data.folders) f.watch = true
            st.data.announcements = st.data.announcements.filter((x) => x.id !== a.id)
          })
        },
      }
    } else {
      main = { kind: 'secondary', label: '前往设置', run: () => nav.go('settings', 'general') }
    }
    out.push({
      key: 'ann-' + a.id,
      group: 'system',
      sev: 'info',
      icon: 'megaphone',
      title: ANNOUNCEMENT_TITLE[a.kind] ?? '公告',
      desc: a.text,
      time: null,
      actions: [main, { kind: 'ghost', label: '关闭', run: dropAnnouncement }],
    })
  }

  if (s.errors.length) {
    out.push({
      key: 'errors',
      group: 'errors',
      sev: 'danger',
      icon: 'alert',
      title: `${s.errors.length} 条错误提示`,
      desc: '同步过程中出现了错误，会自动重试；持续出现请查看日志。',
      time: s.errors[0].at,
      list: s.errors.map((e) => ({ t: e.at, m: e.msg, hm: true })),
      actions: [
        { kind: 'secondary', label: '查看日志', run: () => nav.go('logs') },
        {
          kind: 'ghost',
          label: '清除',
          run: () => {
            if (isLive()) { void runServiceAction('已清除服务错误提示', (client) => client.post('/rest/system/error/clear')); return }
            mutate((st) => {
              st.data.errors = []
            })
          },
        },
      ],
    })
  }

  if (s.watcherErrors.length) {
    out.push({
      key: 'watcher',
      group: 'errors',
      sev: 'warn',
      icon: 'eyeOff',
      title: '文件系统监视器错误',
      desc: '这些文件夹暂时无法实时检测改动，会回退到周期扫描。',
      time: null,
      list: s.watcherErrors.map((w) => ({ t: null, m: w.folder + '：' + w.msg })),
      actions: [
        {
          kind: 'secondary',
          label: '打开文件夹',
          run: () => {
            const label = getData().watcherErrors[0]?.folder
            const f = getData().folders.find((x) => x.label === label)
            if (f) nav.openFolder(f.id)
          },
        },
      ],
    })
  }

  const rank: Record<NotifGroup, number> = { danger: 0, request: 1, errors: 2, system: 3 }
  out.sort((a, b) => rank[a.group] - rank[b.group])
  return { items: out, groups: GROUP_ORDER.filter((g) => out.some((i) => i.group === g)) }
}
