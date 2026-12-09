import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SCENARIOS } from '@/data/demo'
import { useAppStore } from '@/store/app'
import { SettingsPage } from './SettingsPage'

beforeEach(() => {
  // jsdom omits this layout API, used by Radix Select's keyboard navigation.
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
  useAppStore.setState({ mode: 'demo', loggedIn: true, scenario: 'S1', data: SCENARIOS.S1() })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
})

it('guards category and external navigation while preserving a cancelled settings draft', async () => {
  const user = userEvent.setup()
  const router = createMemoryRouter([
    { path: '/settings/:cat', element: <SettingsPage /> },
    { path: '/devices', element: <h1>Remote devices</h1> },
  ], { initialEntries: ['/settings/general'] })
  render(<RouterProvider router={router} />)
  const name = screen.getByRole('textbox', { name: '设备名' }) as HTMLInputElement
  await user.clear(name)
  await user.type(name, 'Unsaved name')
  await user.click(screen.getByRole('tab', { name: '高级' }))
  await screen.findByRole('dialog', { name: '有未保存的设置' })
  await user.click(screen.getByRole('button', { name: '继续编辑' }))
  expect(name.value).toBe('Unsaved name')
  expect(router.state.location.pathname).toBe('/settings/general')
  await act(async () => { await router.navigate('/devices') })
  await screen.findByRole('dialog', { name: '有未保存的设置' })
  await user.click(screen.getByRole('button', { name: '离开此页' }))
  await screen.findByRole('heading', { name: 'Remote devices' })
  expect(useAppStore.getState().data.settings.deviceName).not.toBe('Unsaved name')
  router.dispose()
})

it('keeps advanced sublinks behind the same draft navigation guard', async () => {
  const user = userEvent.setup()
  const router = createMemoryRouter([{ path: '/settings/:cat', element: <SettingsPage /> }], {
    initialEntries: ['/settings/advanced'],
  })
  render(<RouterProvider router={router} />)
  screen.getByRole('combobox', { name: '自动升级' }).focus()
  await user.keyboard('{ArrowDown}')
  await screen.findByRole('option', { name: '不升级' })
  await user.keyboard('{Home}{Enter}')
  await user.click(screen.getByRole('button', { name: '界面与认证' }))
  await screen.findByRole('dialog', { name: '有未保存的设置' })
  await user.click(screen.getByRole('button', { name: '继续编辑' }))
  expect(router.state.location.pathname).toBe('/settings/advanced')
  await user.click(screen.getByRole('button', { name: '放弃更改' }))
  await user.click(screen.getByRole('button', { name: '界面与认证' }))
  expect(router.state.location.pathname).toBe('/settings/gui')
  router.dispose()
})
