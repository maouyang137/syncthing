import { create } from 'zustand'
import { toast, useUiStore } from '@/store/ui'
import { useAuth } from './auth'
import { connectService, resetService, useService } from './runtime'
import type { Connection } from './connection'
import { managementRequest } from './management'
import { INSTANCE_RELOAD_KEY, pendingWorkspaceName, reloadWorkspace } from './workspace'

export interface ServiceInstance {
  id: string
  name: string
  url: string
  status: 'connected' | 'offline'
  current: boolean
}

export interface InstanceProbe {
  deviceId: string
  version: string
  name: string
}

interface InstanceList { activeId: string | null; instances: ServiceInstance[] }
interface InstanceState extends InstanceList {
  ready: boolean
  error: string
  switching: boolean
  switchTarget: string
}

const pendingName = pendingWorkspaceName()
export const useInstances = create<InstanceState>(() => ({
  ready: false, error: '', activeId: null, instances: [], switching: !!pendingName, switchTarget: pendingName,
}))

export async function refreshInstances() {
  const result = await managementRequest<InstanceList>('/instances')
  if (useAuth.getState().authenticated) useInstances.setState({ ready: true, error: '', ...result })
  return result
}

let connecting: Promise<boolean> | undefined
export function connectSelectedInstance(): Promise<boolean> {
  if (connecting) return connecting
  const activeId = useInstances.getState().activeId
  if (!activeId) { resetService(); return Promise.resolve(false) }
  connecting = (async () => {
    try {
      const connection = await managementRequest<Connection>('/connection')
      if (!useAuth.getState().authenticated || useInstances.getState().activeId !== activeId || connection.instanceId !== activeId) return false
      await connectService(connection)
      return true
    } catch { return false }
    finally { connecting = undefined }
  })()
  return connecting
}

export async function finishInstanceReload() {
  if (!pendingWorkspaceName()) return
  await new Promise((resolve) => window.setTimeout(resolve, 220))
  sessionStorage.removeItem(INSTANCE_RELOAD_KEY)
  useInstances.setState({ switching: false, switchTarget: '' })
}

export function testInstance(input: { name: string; url: string; apiKey: string }, id?: string) {
  if (id && !input.url) return managementRequest<InstanceProbe>(`/instances/${encodeURIComponent(id)}/test`, 'POST')
  return managementRequest<InstanceProbe>('/instances/test', 'POST', { ...input, ...(id ? { id } : {}) })
}

export async function saveInstance(input: { name: string; url: string; apiKey: string }, id?: string) {
  await managementRequest(id ? `/instances/${encodeURIComponent(id)}` : '/instances', id ? 'PUT' : 'POST', input)
  await refreshInstances()
  if (id === useInstances.getState().activeId) {
    useInstances.setState({ switching: true, switchTarget: input.name || input.url })
    resetService('connecting')
    reloadWorkspace(input.name || input.url, '/instances')
  }
}

function canChangeWorkspace() {
  if (useService.getState().busy || useUiStore.getState().dialogs.length) {
    toast('请先完成当前操作，再切换实例')
    return false
  }
  if (!window.dispatchEvent(new Event('before-instance-switch', { cancelable: true }))) {
    toast('请先保存或放弃当前页面的更改，再切换实例')
    return false
  }
  return true
}

export async function activateInstance(id: string) {
  const state = useInstances.getState()
  if (state.switching || state.activeId === id || !canChangeWorkspace()) return
  const target = state.instances.find((instance) => instance.id === id)
  if (!target) return
  useInstances.setState({ switching: true, switchTarget: target.name })
  try {
    await Promise.all([
      managementRequest(`/instances/${encodeURIComponent(id)}/activate`, 'POST'),
      new Promise((resolve) => window.setTimeout(resolve, 300)),
    ])
    resetService('connecting')
    reloadWorkspace(target.name)
  } catch (error) {
    useInstances.setState({ switching: false, switchTarget: '' })
    toast(error instanceof Error ? error.message : '切换服务实例失败', undefined, 'error')
  }
}

export async function removeInstance(id: string) {
  const state = useInstances.getState()
  const removed = state.instances.find((instance) => instance.id === id)
  if (!removed || state.switching) return
  try {
    await managementRequest(`/instances/${encodeURIComponent(id)}`, 'DELETE')
    if (state.activeId === id) {
      resetService()
      reloadWorkspace('服务实例', '/instances')
    } else {
      await refreshInstances()
      toast(`已移除服务实例「${removed.name}」`)
    }
  } catch (error) {
    toast(error instanceof Error ? error.message : '无法移除服务实例', undefined, 'error')
  }
}

export async function addLocalInstance() {
  await managementRequest('/instances/local', 'POST')
  await refreshInstances()
  toast('本机服务已添加，可在服务实例中切换')
}
