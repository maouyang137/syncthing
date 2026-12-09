import { create } from 'zustand'
import { managementRequest } from './management'
import { useAuth } from './auth'
import { toast } from '@/store/ui'

export interface EngineStatus {
  installed: boolean
  running: boolean
  url: string
  dataDirectory: string
  deviceId?: string
  deviceName?: string
  version?: string
}
export const useEngine = create<EngineStatus & { ready: boolean; busy: boolean; error: string }>(() => ({
  installed: false, running: false, url: '', dataDirectory: '', ready: false, busy: false, error: '',
}))
let refreshPending: Promise<void> | undefined

export async function refreshEngine() {
  if (refreshPending || useEngine.getState().busy) return refreshPending
  refreshPending = (async () => {
    try {
      const state = await managementRequest<EngineStatus>('/engine')
      if (!useAuth.getState().authenticated) return
      useEngine.setState({ ...state, ready: true, error: '' })
    } catch (error) { useEngine.setState({ ready: true, error: error instanceof Error ? error.message : '无法读取服务状态' }) }
    finally { refreshPending = undefined }
  })()
  return refreshPending
}

export async function engineAction(action: 'start' | 'stop' | 'restart') {
  if (useEngine.getState().busy) return false
  useEngine.setState({ busy: true, error: '' })
  try {
    const state = await managementRequest<EngineStatus>('/engine/' + action, 'POST')
    if (!useAuth.getState().authenticated) return false
    useEngine.setState({ ...state, ready: true })
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : '服务操作失败'
    useEngine.setState({ error: message })
    toast(message, undefined, 'error')
    return false
  } finally { useEngine.setState({ busy: false }) }
}

export async function saveLocalConfig(deviceName: string, url: string) {
  if (useEngine.getState().busy) return
  useEngine.setState({ busy: true, error: '' })
  try {
    const state = await managementRequest<EngineStatus>('/engine/config', 'PUT', { deviceName, url })
    useEngine.setState({ ...state, ready: true })
  } finally { useEngine.setState({ busy: false }) }
}
