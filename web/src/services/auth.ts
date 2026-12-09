import { create } from 'zustand'
import { useAppStore } from '@/store/app'
import { forgetManagerSession, managementRequest, rememberManagerSession } from './management'

interface AuthState { ready: boolean; configured: boolean; authenticated: boolean; username: string; error: string }
interface Session { configured: boolean; authenticated: boolean; username: string; token?: string }
export const useAuth = create<AuthState>(() => ({ ready: false, configured: true, authenticated: false, username: '', error: '' }))
let initializing: Promise<void> | undefined

export function initializeAuth() {
  if (initializing) return initializing
  initializing = (async () => {
    try {
      const session = await managementRequest<Session>('/session')
      sessionStorage.removeItem('syncthing.connection.session')
      useAuth.setState({ ...session, error: '' })
      useAppStore.setState({ loggedIn: session.authenticated })
    }
    catch (error) { useAuth.setState({ error: error instanceof Error ? error.message : '无法读取登录状态' }) }
    finally { useAuth.setState({ ready: true }); initializing = undefined }
  })()
  return initializing
}

export async function loginManager(username: string, password: string, create: boolean) {
  // Keep the submit feedback visible before publishing the authenticated state.
  const [result] = await Promise.allSettled([
    managementRequest<Session>(create ? '/account' : '/login', 'POST', { username, password }),
    new Promise<void>((resolve) => setTimeout(resolve, 700)),
  ])
  if (result.status === 'rejected') throw result.reason
  const session = result.value
  if (!session.token) throw new Error('管理后台没有返回有效的登录会话')
  rememberManagerSession(session.token)
  localStorage.setItem('syncthing.manager.username', username.trim())
  useAuth.setState({ ...session, ready: true, error: '' })
  useAppStore.setState({ loggedIn: true })
}

export async function logoutManager() {
  await managementRequest('/logout', 'POST')
  forgetManagerSession()
  useAuth.setState({ authenticated: false, username: '', error: '' })
  useAppStore.setState({ loggedIn: false })
}
