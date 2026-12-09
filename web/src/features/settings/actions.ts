/* 设置页的动作：GUI 地址校验、草稿提交、忽略条目移除、高级配置生成与保存
   （对应原型的 validateGuiAddress / saveSettings / buildAdv / renderAdvancedPane 的 save） */
import { addLog, isLive, mutate } from '@/store/app'
import { unavailable } from '@/services/runtime'
import { getUi, setTheme, toast } from '@/store/ui'
import { confirmRestart } from '@/features/system/actions'
import { shortId } from '@/lib/format'
import type { IconName } from '@/components/shared/icons'
import type { AdvancedConfig, Settings, SystemInfo } from '@/lib/types'

export type SettingsCat =
  | 'general'
  | 'gui'
  | 'conn'
  | 'ignored-devices'
  | 'ignored-folders'
  | 'defaults'
  | 'advanced'

/** 设置分类：id 与原型 SETTINGS_CATS 一致 */
export const SETTINGS_CATS: { id: SettingsCat; label: string; icon: IconName }[] = [
  { id: 'general', label: '通用', icon: 'sliders' },
  { id: 'gui', label: '界面', icon: 'monitor' },
  { id: 'conn', label: '连接', icon: 'network' },
  { id: 'ignored-devices', label: '忽略的设备', icon: 'ban' },
  { id: 'ignored-folders', label: '忽略的文件夹', icon: 'ban' },
  { id: 'defaults', label: '默认配置', icon: 'listPlus' },
  { id: 'advanced', label: '高级配置', icon: 'terminal' },
]

export const isCat = (v: string | undefined): v is SettingsCat => SETTINGS_CATS.some((c) => c.id === v)

/** 校验 GUI 监听地址；msg 非空为错误，warn 为允许外部访问的安全提示 */
export function validateGuiAddress(v: string): { msg: string; warn: boolean } {
  const t = v.trim()
  const m = t.match(/^(?:[^:]+):(\d+)$/)
  let msg = ''
  let warn = false
  if (t) {
    if (!t.startsWith('unix://')) {
      if (!m) msg = '格式应为 地址:端口，例如 127.0.0.1:8384'
      else {
        const port = +m[1]
        if (port < 1024 || port > 65535) msg = '端口必须在 1024–65535 之间'
      }
    }
    if (!t.startsWith('127.0.0.1') && !t.startsWith('localhost') && !t.startsWith('unix://')) warn = true
  }
  return { msg, warn }
}

/** 由当前数据生成高级配置的分组键值（原型的 buildAdv） */
export function buildAdv(s: SystemInfo): AdvancedConfig {
  const K = (a: [string, string][]) => a.map(([k, v]) => ({ k, v }))
  return {
    __dirty: false,
    groups: [
      {
        id: 'gui',
        title: 'GUI',
        kv: K([
          ['address', '127.0.0.1:8384'],
          ['user', ''],
          ['password', ''],
          ['apikey', 's3cr3tAx7QpW4eR9tZ2kLmN8vB1cD6fGhJ0a'],
          ['useTLS', 'false'],
          ['theme', 'default'],
          ['debugging', 'false'],
        ]),
      },
      {
        id: 'options',
        title: '选项',
        kv: K([
          ['listenAddresses', '["tcp://0.0.0.0:22000", "quic://0.0.0.0:22000"]'],
          ['globalAnnounceEnabled', 'true'],
          ['localAnnounceEnabled', 'true'],
          ['relaysEnabled', 'true'],
          ['natEnabled', 'true'],
          ['urAccepted', '0'],
          ['restartOnWakeup', 'true'],
          ['autoUpgradeIntervalH', '12'],
          ['progressUpdateIntervalS', '5'],
          ['limitBandwidthInLan', 'false'],
          ['maxRecvKbps', '0'],
          ['maxSendKbps', '0'],
          ['cacheIgnoredFiles', 'false'],
          ['overwriteRemoteDeviceNamesOnConnect', 'false'],
          ['crashReportingEnabled', 'true'],
        ]),
      },
      {
        id: 'ldap',
        title: 'LDAP',
        kv: K([
          ['address', 'ldap://ldap.example.com:389'],
          ['bindDN', 'cn=svc-syncthing,ou=services,dc=example,dc=com'],
          ['domain', 'example.com'],
          ['user', ''],
          ['password', ''],
          ['deviceID', ''],
          ['caseSensitiveUserName', 'false'],
        ]),
      },
      ...s.folders.map((f) => ({
        id: 'folder-' + f.id,
        title: '文件夹 · ' + (f.label || f.id),
        kv: K([
          ['id', f.id],
          ['label', f.label],
          ['path', f.path],
          ['type', f.type],
          ['rescanIntervalS', String(f.rescanInterval)],
          ['fsWatcherEnabled', String(f.watch === true)],
          ['fsWatcherDelayS', '10'],
          ['ignorePerms', String(f.ignorePerms)],
          ['autoNormalize', 'true'],
          ['minDiskFree', JSON.stringify({ value: f.minDiskFree.value, unit: f.minDiskFree.unit })],
          ['versioning', JSON.stringify(f.versioning)],
          ['copiers', '0'],
          ['pullerMaxPendingKiB', '0'],
          ['hashers', '0'],
          ['order', f.order],
          ['ignoreDelete', String(!!f.ignoreDelete)],
          ['scanProgressIntervalS', '0'],
          ['pullerPauseS', '0'],
          ['maxConflicts', '10'],
          ['disableSparseFiles', 'false'],
          ['disableTempIndexes', 'false'],
          ['paused', String(f.paused)],
          ['markerName', '.stfolder'],
          ['copyOwnershipFromParent', 'false'],
          ['modTimeWindowS', '0'],
          ['maxConcurrentWrites', '2'],
          ['disableFsync', 'false'],
          ['blockPullOrder', 'standard'],
          ['copyRangeMethod', 'standard'],
          ['caseSensitiveFS', 'false'],
          ['journalAgeHours', '24'],
        ]),
      })),
      ...s.devices.map((d) => ({
        id: 'device-' + d.id,
        title: '设备 · ' + (d.name || shortId(d.id)),
        kv: K([
          ['deviceID', d.id],
          ['name', d.name || ''],
          ['addresses', JSON.stringify(d.addresses || ['dynamic'])],
          ['compression', d.compression],
          ['certName', ''],
          ['introducer', String(d.introducer)],
          ['skipIntroductionRemovals', 'false'],
          ['introducedBy', d.introducedBy || ''],
          ['paused', String(d.paused)],
          ['allowedNetworks', '0.0.0.0/0, ::/0'],
          ['autoAcceptFolders', String(d.autoAccept)],
          ['maxSendKbps', String(d.limitUp)],
          ['maxRecvKbps', String(d.limitDown)],
          ['maxRequestKiB', '0'],
          ['untrusted', String(d.untrusted)],
          ['remoteGuiPort', '0'],
        ]),
      })),
      {
        id: 'defaults',
        title: '默认值',
        kv: K([
          ['folder.type', 'sendreceive'],
          ['folder.rescanIntervalS', '3600'],
          ['folder.fsWatcherEnabled', 'true'],
          ['folder.fsWatcherDelayS', '10'],
          ['folder.ignorePerms', 'false'],
          ['folder.autoNormalize', 'true'],
          ['folder.minDiskFree', '{"unit":"%","value":1}'],
          ['folder.versioning', '{"type":"","params":{"cleanoutDays":0,"cleanInterval":3600}}'],
          ['folder.copiers', '0'],
          ['folder.hashers', '0'],
          ['folder.order', 'random'],
          ['folder.ignoreDelete', 'false'],
          ['device.compression', 'metadata'],
          ['device.introducer', 'false'],
          ['device.skipIntroductionRemovals', 'false'],
          ['device.allowedNetworks', '0.0.0.0/0, ::/0'],
          ['device.autoAcceptFolders', 'false'],
          ['device.maxSendKbps', '0'],
          ['device.maxRecvKbps', '0'],
          ['device.untrusted', 'false'],
          ['ignores.lines', '// 在这里编辑默认忽略模式\n(?d).DS_Store\n(?d)Thumbs.db'],
        ]),
      },
    ],
  }
}

let advTimer: ReturnType<typeof setTimeout> | undefined

/** 高级配置的保存：清除脏标记，150ms 后提示（原型 renderAdvancedPane 的 save） */
export function saveAdvanced() {
  if (isLive()) { unavailable('高级配置'); return }
  mutate((st) => {
    if (st.data.adv) st.data.adv.__dirty = false
  })
  clearTimeout(advTimer)
  advTimer = setTimeout(() => {
    toast('高级配置已保存')
    addLog('信息', '高级配置已保存；版本 43')
  }, 150)
}

/** 修改高级配置里的一个值 */
export function setAdvValue(groupId: string, k: string, v: string) {
  if (isLive()) { unavailable('高级配置'); return }
  mutate((st) => {
    const adv = st.data.adv
    if (!adv) return
    const item = adv.groups.find((g) => g.id === groupId)?.kv.find((x) => x.k === k)
    if (item) item.v = v
    adv.__dirty = true
  })
  saveAdvanced()
}

let restartToastShown = false
let savingTimer: ReturnType<typeof setTimeout> | undefined

/** 提交设置草稿（原型的 saveSettings）；GUI 地址非法时不写入，返回 false */
export function commitSettings(draft: Settings, cat: SettingsCat): boolean {
  if (isLive()) return false
  if (cat === 'gui' && validateGuiAddress(draft.guiAddress).msg) return false
  const reasons: string[] = []
  mutate((st) => {
    const o = st.data.settings
    if (draft.guiAddress !== o.guiAddress) reasons.push('界面监听地址已改为 ' + draft.guiAddress)
    if (JSON.stringify(draft.syncListen) !== JSON.stringify(o.syncListen)) reasons.push('同步协议监听地址已更改')
    if (draft.guiUser !== o.guiUser || draft.guiPassword !== o.guiPassword) reasons.push('界面登录信息已更改')
    if (draft.useTls !== o.useTls) reasons.push('HTTPS 已' + (draft.useTls ? '启用' : '禁用'))
    if (draft.limitDown !== o.limitDown || draft.limitUp !== o.limitUp) reasons.push('速率限制已更改')
    if (draft.natEnabled !== o.natEnabled) reasons.push('NAT 穿透已更改')
    if (draft.localAnnounceEnabled !== o.localAnnounceEnabled) reasons.push('本地发现已更改')
    if (draft.globalAnnounceEnabled !== o.globalAnnounceEnabled) reasons.push('全局发现已更改')
    if (draft.relaysEnabled !== o.relaysEnabled) reasons.push('中继已更改')
    Object.assign(o, draft)
    st.data.name = draft.deviceName
    st.data.guiPasswordSet = !!draft.guiPassword
    st.data.remoteAccessNoPassword =
      !draft.guiPassword && !draft.guiAddress.startsWith('127.0.0.1') && !draft.guiAddress.startsWith('unix://')
    st.data.announcements = st.data.announcements.filter((a) => !(a.kind === 'password' && draft.guiPassword))
    st.data.limitDown = draft.limitDown
    st.data.limitUp = draft.limitUp
    st.data.urAccepted = draft.urAccepted
    if (reasons.length) {
      st.data.needsRestart = true
      st.data.restartNeededFor = [...new Set([...st.data.restartNeededFor, ...reasons])]
    }
    st.data.systemStatus = { saving: true }
  })
  if (draft.theme !== getUi().theme) setTheme(draft.theme)
  clearTimeout(savingTimer)
  savingTimer = setTimeout(() => {
    mutate((st) => {
      if (st.data.systemStatus?.saving) st.data.systemStatus = null
    })
  }, 600)
  if (reasons.length && !restartToastShown) {
    restartToastShown = true
    toast('已保存。部分改动需要重启才生效', { label: '重启', run: () => confirmRestart(true) })
  }
  return true
}

/** 取消忽略一个设备 / 文件夹（原型忽略分类里的「取消忽略」） */
export function unignore(cat: 'ignored-devices' | 'ignored-folders', index: number) {
  if (isLive()) { unavailable('忽略条目管理'); return }
  mutate((st) => {
    const list = cat === 'ignored-devices' ? st.data.ignored.devices : st.data.ignored.folders
    list.splice(index, 1)
  })
  toast('已取消忽略')
}
