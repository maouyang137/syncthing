import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '@/lib/env'

const SESSION_KEY = 'syncthing.manager.session'
export class ManagementError extends Error {
  readonly status: number
  constructor(message: string, status = 0) { super(message); this.name = 'ManagementError'; this.status = status }
}

export function forgetManagerSession() { sessionStorage.removeItem(SESSION_KEY) }
export function rememberManagerSession(token: string) { sessionStorage.setItem(SESSION_KEY, token) }

export async function managementRequest<T>(path: string, method = 'GET', body: unknown = null): Promise<T> {
  const token = sessionStorage.getItem(SESSION_KEY) || ''
  let response: { status: number; body: string }
  try {
    if (isTauri) {
      response = await invoke('manager_request', { path, method, body, token })
    } else {
      const fetched = await fetch('/manager-api' + path, {
        method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: method === 'GET' ? undefined : JSON.stringify(body),
        credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(30000),
      })
      response = { status: fetched.status, body: await fetched.text() }
    }
  } catch { throw new ManagementError('暂时无法连接，请稍后重试。') }
  let data: T & { error?: string }
  try { data = JSON.parse(response.body) } catch { throw new ManagementError('暂时无法连接，请稍后重试。', response.status) }
  if (response.status < 200 || response.status >= 300) {
    if (response.status === 401 && path !== '/login') {
      forgetManagerSession()
      window.dispatchEvent(new Event('manager-session-expired'))
    }
    throw new ManagementError(data.error || '管理后台请求失败，请重试', response.status)
  }
  return data
}
