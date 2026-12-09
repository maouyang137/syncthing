import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store/app'
import { useUiStore } from '@/store/ui'
import { useAuth } from '@/services/auth'
import { Toaster } from '@/components/overlays/Toaster'
import { LoginPage } from './LoginPage'

beforeEach(() => {
  useAppStore.setState({ mode: 'live', loggedIn: false })
  useAuth.setState({ ready: true, configured: false, authenticated: false, username: '', error: '' })
  useUiStore.setState({ toast: null })
})
afterEach(() => { cleanup(); useUiStore.setState({ toast: null }); localStorage.clear() })

it('shows startup errors as a toast without diagnostic content or a footer inside the form', () => {
  useAuth.setState({ error: '暂时无法连接，请稍后重试。' })
  const { container } = render(<><LoginPage /><Toaster /></>)
  expect(screen.getByRole('alert').textContent).toBe('暂时无法连接，请稍后重试。')
  expect(container.querySelector('form [role="alert"]')).toBeNull()
  expect(container.querySelector('.connect-native')).toBeNull()
})

it('uses a toast when the confirmation password does not match', async () => {
  const user = userEvent.setup()
  render(<><LoginPage /><Toaster /></>)
  await user.type(screen.getByLabelText('用户名', { exact: true }), 'admin')
  await user.type(screen.getByLabelText('密码', { exact: true }), 'account-password')
  await user.type(screen.getByLabelText('确认密码'), 'different-password')
  await user.click(screen.getByRole('button', { name: '创建账号并登录' }))
  expect(screen.getByRole('alert').textContent).toBe('两次输入的密码不一致')
  expect(document.querySelector('form [role="alert"]')).toBeNull()
})

it('keeps the login label while showing the loading spinner', async () => {
  useAuth.setState({ configured: true })
  let finishLogin!: () => void
  const login = vi.spyOn(await import('@/services/auth'), 'loginManager').mockImplementation(() => new Promise<void>((resolve) => { finishLogin = resolve }))
  const user = userEvent.setup()
  render(<LoginPage />)
  await user.type(screen.getByLabelText('用户名', { exact: true }), 'admin')
  await user.type(screen.getByLabelText('密码', { exact: true }), 'account-password')
  await user.click(screen.getByRole('button', { name: '登录' }))
  expect(login).toHaveBeenCalledWith('admin', 'account-password', false)
  const button = screen.getByRole('button', { name: '登录' }) as HTMLButtonElement
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(button.querySelector('[data-slot="button-spinner"]')).not.toBeNull()
  expect(screen.queryByText('请稍候…')).toBeNull()
  await act(async () => { finishLogin() })
  expect(button.disabled).toBe(false)
})
