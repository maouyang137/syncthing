import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { SCENARIOS } from '@/data/demo'
import { useAppStore } from '@/store/app'
import { useUiStore } from '@/store/ui'
import { useAuth } from '@/services/auth'
import { useInstances } from '@/services/instances'
import { useService } from '@/services/runtime'
import { ConnectionBanner } from '@/features/connection/ConnectionBanner'
import { Sidebar } from './Sidebar'

beforeEach(() => {
  useAppStore.setState({ mode: 'live', loggedIn: true, data: SCENARIOS.S1() })
  useAuth.setState({ ready: true, authenticated: true, username: 'admin' })
  useInstances.setState({ ready: true, activeId: null, instances: [], switching: false })
  useService.setState({ status: 'disconnected', busy: false })
  useUiStore.setState({ dialogs: [], notificationsOpen: false })
})
afterEach(cleanup)

function renderWorkspace() {
  const router = createMemoryRouter([{ path: '*', element: <><Sidebar /><main><ConnectionBanner /></main></> }], {
    initialEntries: ['/local-service'],
  })
  const view = render(<RouterProvider router={router} />)
  return { ...view, router }
}

it('keeps logout in the account menu while connection controls stay in the top bar', async () => {
  const user = userEvent.setup()
  const { container, router } = renderWorkspace()
  const account = container.querySelector<HTMLElement>('.sb-account')!
  expect(container.querySelector('.sb-current-instance')?.textContent).toBe('尚未选择')
  expect(within(account).getByRole('button', { name: '账号 admin' }).textContent).toBe('admin')
  expect(within(account).queryByRole('button', { name: '退出登录' })).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('button', { name: '退出登录' })).toBeNull()
  expect(screen.getByRole('button', { name: '切换实例' })).toBeDefined()
  const bar = container.querySelector('.instance-service-bar')!
  expect(bar.querySelector('.service-current')?.textContent).toBe('未选择实例')
  expect(bar.querySelector('.service-address')).toBeNull()
  expect(bar.querySelector('.service-state')).toBeNull()
  expect(container.querySelector('.sb-service')).toBeNull()
  expect(screen.queryByRole('button', { name: '更多' })).toBeNull()
  expect(screen.queryByRole('button', { name: /折叠侧边栏|展开侧边栏/ })).toBeNull()
  await user.click(within(account).getByRole('button', { name: '账号 admin' }))
  expect((await screen.findByRole('menu')).getAttribute('data-side')).toBe('top')
  await user.click(await screen.findByRole('menuitem', { name: '退出登录' }))
  expect(useUiStore.getState().dialogs.at(-1)).toMatchObject({ kind: 'confirm', opts: { title: '退出登录' } })
  router.dispose()
})

it('retains the workspace hierarchy without navigating disabled instance entries', async () => {
  const user = userEvent.setup()
  const { router } = renderWorkspace()
  for (const label of ['同步概览', '文件夹', '对端设备', '日志', '实例设置']) {
    const entry = screen.getByRole('link', { name: label })
    expect(entry.getAttribute('aria-disabled')).toBe('true')
    await user.click(entry)
    expect(router.state.location.pathname).toBe('/local-service')
  }
  await user.click(screen.getByRole('link', { name: '服务实例' }))
  expect(router.state.location.pathname).toBe('/instances')
  router.dispose()
})

it('enables instance navigation and exposes utility actions through the account menu', async () => {
  useInstances.setState({ activeId: 'work', instances: [{ id: 'work', name: '工作电脑', url: 'http://127.0.0.1:8384', status: 'connected', current: true }] })
  useService.setState({ status: 'connected' })
  const user = userEvent.setup()
  const { container, router } = renderWorkspace()
  expect(container.querySelector('.sb-current-instance')?.textContent).toBe('工作电脑')
  const bar = container.querySelector('.instance-service-bar')!
  expect(bar.querySelector('.service-current')?.textContent).toBe('工作电脑')
  expect(bar.querySelector('.service-address')?.textContent).toBe('http://127.0.0.1:8384')
  expect(bar.querySelector('.service-state')).toBeNull()
  const devices = screen.getByRole('link', { name: '对端设备' })
  expect(devices.getAttribute('aria-disabled')).toBeNull()
  await user.click(devices)
  expect(router.state.location.pathname).toBe('/devices')
  await user.click(screen.getByRole('button', { name: '账号 admin' }))
  expect(await screen.findByRole('menuitem', { name: '显示实例 ID' })).toBeDefined()
  expect(screen.getByRole('menuitem', { name: '关于' })).toBeDefined()
  await user.keyboard('{Escape}')
  router.dispose()
})
