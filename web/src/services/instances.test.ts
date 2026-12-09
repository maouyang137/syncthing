import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuth } from './auth'
import { useUiStore } from '@/store/ui'
import { useService } from './runtime'
import { managementRequest } from './management'
import { reloadWorkspace } from './workspace'
import { activateInstance, removeInstance, saveInstance, useInstances, type ServiceInstance } from './instances'

vi.mock('./management', () => ({ managementRequest: vi.fn() }))
vi.mock('./workspace', () => ({
  INSTANCE_RELOAD_KEY: 'syncthing.instance.reload',
  pendingWorkspaceName: () => '',
  reloadWorkspace: vi.fn(),
}))

const instances: ServiceInstance[] = [
  { id: 'first', name: '工作电脑', url: 'http://127.0.0.1:8384', status: 'connected', current: true },
  { id: 'second', name: '家庭 NAS', url: 'https://nas.example:8384', status: 'connected', current: false },
]

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(managementRequest).mockReset()
  vi.mocked(reloadWorkspace).mockClear()
  useAuth.setState({ authenticated: true })
  useService.setState({ busy: false, status: 'connected' })
  useUiStore.setState({ dialogs: [], toast: null })
  useInstances.setState({ ready: true, error: '', activeId: 'first', instances, switching: false, switchTarget: '' })
})
afterEach(() => { vi.useRealTimers(); sessionStorage.clear() })

it('saves another instance without activating it or issuing engine lifecycle commands', async () => {
  vi.mocked(managementRequest).mockResolvedValueOnce({ activeId: 'first' })
    .mockResolvedValueOnce({ activeId: 'first', instances })
  await saveInstance({ name: '家庭 NAS', url: instances[1].url, apiKey: 'nas-test-key' })
  expect(vi.mocked(managementRequest).mock.calls.map(([path]) => path)).toEqual(['/instances', '/instances'])
  expect(useInstances.getState().activeId).toBe('first')
  expect(reloadWorkspace).not.toHaveBeenCalled()
})

it('keeps the transition visible until the whole application reloads after a verified activation', async () => {
  vi.mocked(managementRequest).mockResolvedValue({ activeId: 'second' })
  const pending = activateInstance('second')
  expect(useInstances.getState()).toMatchObject({ switching: true, switchTarget: '家庭 NAS', activeId: 'first' })
  await vi.advanceTimersByTimeAsync(299)
  expect(reloadWorkspace).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await pending
  expect(reloadWorkspace).toHaveBeenCalledWith('家庭 NAS')
  expect(managementRequest).toHaveBeenCalledExactlyOnceWith('/instances/second/activate', 'POST')
  expect(useInstances.getState().switching).toBe(true)
})

it('retains the original workspace when the target rejects activation', async () => {
  vi.mocked(managementRequest).mockRejectedValueOnce(new Error('目标无法连接'))
  const pending = activateInstance('second')
  await vi.advanceTimersByTimeAsync(300)
  await pending
  expect(useInstances.getState()).toMatchObject({ activeId: 'first', switching: false })
  expect(useService.getState().status).toBe('connected')
  expect(reloadWorkspace).not.toHaveBeenCalled()
  expect(useUiStore.getState().toast?.message).toBe('目标无法连接')
})

it('allows an unsaved editor to veto switching before a backend mutation', async () => {
  const veto = (event: Event) => event.preventDefault()
  window.addEventListener('before-instance-switch', veto)
  try {
    await activateInstance('second')
    expect(managementRequest).not.toHaveBeenCalled()
    expect(reloadWorkspace).not.toHaveBeenCalled()
    expect(useInstances.getState().switching).toBe(false)
  } finally { window.removeEventListener('before-instance-switch', veto) }
})

it('clears the active workspace on removal instead of silently selecting another instance', async () => {
  vi.mocked(managementRequest).mockResolvedValueOnce({ activeId: null })
  await removeInstance('first')
  expect(managementRequest).toHaveBeenCalledExactlyOnceWith('/instances/first', 'DELETE')
  expect(reloadWorkspace).toHaveBeenCalledWith('服务实例', '/instances')
  expect(useService.getState().status).toBe('disconnected')
})
