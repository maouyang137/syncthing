import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/app'
import { initializeAuth, loginManager, logoutManager, useAuth } from './auth'
import { managementRequest, rememberManagerSession } from './management'
import { SyncthingApi } from './api'

beforeEach(() => {
  useAuth.setState({ ready: false, configured: true, authenticated: false, username: '', error: '' })
  useAppStore.setState({ mode: 'live', loggedIn: false })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear() })

it('keeps loading visible for at least 700ms before publishing a successful login', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ configured: true, authenticated: true, username: 'admin', token: 'opaque-session' }))))
  const pending = loginManager('admin', 'account-password', false)
  await vi.advanceTimersByTimeAsync(699)
  expect(useAuth.getState().authenticated).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  await pending
  expect(useAuth.getState().authenticated).toBe(true)
})

it('creates and restores a management session without making a Syncthing request', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ configured: false, authenticated: false, username: '' })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ configured: true, authenticated: true, username: 'admin', token: 'opaque-session' })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ configured: true, authenticated: true, username: 'admin' })))
    .mockResolvedValueOnce(new Response('{}'))
  vi.stubGlobal('fetch', fetcher)
  sessionStorage.setItem('syncthing.connection.session', 'obsolete-api-key')
  await initializeAuth()
  expect(useAuth.getState()).toMatchObject({ ready: true, configured: false, authenticated: false })
  expect(sessionStorage.getItem('syncthing.connection.session')).toBeNull()
  await loginManager('admin', 'account-password', true)
  expect(useAuth.getState().authenticated).toBe(true)
  expect(useAppStore.getState().loggedIn).toBe(true)
  expect(JSON.stringify(localStorage)).not.toContain('account-password')
  expect(JSON.stringify(sessionStorage)).not.toContain('account-password')
  await initializeAuth()
  expect(fetcher).toHaveBeenNthCalledWith(3, '/manager-api/session', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer opaque-session' }) }))
  await logoutManager()
  expect(useAuth.getState().authenticated).toBe(false)
  expect(sessionStorage.getItem('syncthing.manager.session')).toBeNull()
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(['/manager-api/session', '/manager-api/account', '/manager-api/session', '/manager-api/logout'])
})

it('keeps incorrect passwords distinct from an expired management session', async () => {
  const expired = vi.fn()
  window.addEventListener('manager-session-expired', expired)
  const fetcher = vi.fn().mockImplementation(() => Promise.resolve(new Response('{"error":"请重新登录"}', { status: 401 })))
  vi.stubGlobal('fetch', fetcher)
  try {
    rememberManagerSession('old-session')
    await expect(loginManager('admin', 'wrong-password', false)).rejects.toMatchObject({ status: 401 })
    expect(expired).not.toHaveBeenCalled()
    await expect(managementRequest('/engine')).rejects.toMatchObject({ status: 401 })
    expect(expired).toHaveBeenCalledOnce()
    expect(sessionStorage.getItem('syncthing.manager.session')).toBeNull()
  } finally { window.removeEventListener('manager-session-expired', expired) }
})

it('uses backend credentials for managed REST calls and preserves readable service errors with an empty key', async () => {
  rememberManagerSession('manager-session')
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ status: 200, body: '{"myID":"real-device"}' })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ status: 500, body: 'service unavailable' })))
  vi.stubGlobal('fetch', fetcher)
  const api = new SyncthingApi({ url: 'http://127.0.0.1:8384', apiKey: '', managed: true, instanceId: 'selected-instance' })
  expect(await api.get('/rest/system/status')).toEqual({ myID: 'real-device' })
  expect(fetcher).toHaveBeenCalledWith('/manager-api/service/request', expect.objectContaining({
    body: '{"path":"/rest/system/status","method":"GET","instanceId":"selected-instance"}', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer manager-session' },
  }))
  await expect(api.get('/rest/system/status')).rejects.toThrow('service unavailable')
})

it('explains an unavailable management backend independently of the sync engine', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 502 })))
  await initializeAuth()
  expect(useAuth.getState()).toMatchObject({ ready: true, authenticated: false, error: '暂时无法连接，请稍后重试。' })
})
