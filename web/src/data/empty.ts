import type { SystemInfo } from '@/lib/types'

/** 尚未连接时的中性状态，不能使用演示场景作为真实数据的占位。 */
export function emptySystem(): SystemInfo {
  return {
    id: '', name: '尚未连接', version: '', codename: '', buildDate: '', uptime: 0,
    downRate: 0, upRate: 0, downTotal: 0, upTotal: 0, limitDown: 0, limitUp: 0,
    localFiles: 0, localDirs: 0, localBytes: 0, listeners: { ok: [], failed: [] },
    discovery: { local: { ok: false, msg: '' }, global: { ok: false, msg: '' }, count: 0, total: 0 },
    needsRestart: false, restartNeededFor: [], guiPasswordSet: false, remoteAccessNoPassword: false,
    guiOverridden: false, upgrade: null, announcements: [], errors: [], watcherErrors: [],
    systemStatus: null, adv: null, ignored: { devices: [], folders: [] }, requests: [],
    recentChanges: [], logs: [], devices: [], folders: [],
    settings: {
      deviceName: '', apiKey: '', minHomeDiskFree: { value: 1, unit: 'GB' }, urAccepted: 0,
      autoUpgrade: 'off', guiAddress: '', guiUser: '', guiPassword: '', useTls: false,
      openBrowser: false, theme: 'light', unixSocketPermissions: '', syncListen: [],
      limitDown: 0, limitUp: 0, limitLan: false, natEnabled: false,
      localAnnounceEnabled: false, globalAnnounceEnabled: false, globalAnnounceServers: [], relaysEnabled: false,
    },
  }
}
