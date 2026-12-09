/* 设备的动作：暂停 / 恢复单个、全部暂停 / 全部恢复、打开添加设备表单。演示数据下用定时器模拟重新连接 */
import { currentDevice, getScenario, isLive, mutate } from '@/store/app'
import { setDevicePaused } from '@/services/runtime'
import { pushDialog, toast } from '@/store/ui'
import type { Device } from '@/lib/types'

/** 场景没变才继续执行（切换场景后旧的定时器全部作废） */
function whileSame(scenario: string, fn: () => void) {
  return () => {
    if (getScenario() === scenario) fn()
  }
}

function update(id: string, fn: (d: Device) => void) {
  mutate((st) => {
    const d = st.data.devices.find((x) => x.id === id)
    if (d) fn(d)
  })
}

/** 暂停 / 恢复：恢复后约 2.5 秒设备重新连上（照原型） */
export function pauseDevice(id: string, pause: boolean) {
  if (isLive()) { void setDevicePaused(pause, id); return }
  const d = currentDevice(id)
  if (!d) return
  const was = d.state
  update(id, (x) => {
    x.paused = pause
    x.state = 'disconnected'
  })
  if (!pause) {
    setTimeout(
      whileSame(getScenario(), () => {
        const x = currentDevice(id)
        if (!x || x.paused || x.state !== 'disconnected' || x.dialError) return
        update(id, (y) => {
          y.state = was === 'connectedSyncing' ? 'connectedSyncing' : 'connectedSynced'
          y.seen = new Date().toISOString()
        })
      }),
      2500,
    )
  }
}

/** 添加远程设备：首次同步引导未完成时直接落在引导步骤 */
export function addDevice(firstSync: boolean) {
  pushDialog({ kind: 'device-form', deviceId: null, options: { firstSync } })
}

export function pauseAllDevices() {
  if (isLive()) { void setDevicePaused(true); return }
  mutate((st) => {
    for (const d of st.data.devices) {
      d.paused = true
      d.state = 'disconnected'
    }
  })
  toast('已暂停全部设备')
}

export function resumeAllDevices() {
  if (isLive()) { void setDevicePaused(false); return }
  mutate((st) => {
    for (const d of st.data.devices) {
      d.paused = false
    }
  })
  toast('已恢复全部设备')
  setTimeout(
    whileSame(getScenario(), () => {
      mutate((st) => {
        for (const d of st.data.devices) {
          if (!d.paused && !d.dialError) {
            d.state = 'connectedSynced'
            d.seen = new Date().toISOString()
          }
        }
      })
    }),
    2500,
  )
}
