import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalConfigPage } from './LocalConfigPage'
import { useEngine } from '@/services/engine'
import { useInstances } from '@/services/instances'

vi.mock('@/services/engine', () => ({
  engineAction: vi.fn(),
  refreshEngine: vi.fn(),
  saveLocalConfig: vi.fn(),
  useEngine: Object.assign(vi.fn(), { getState: vi.fn(), setState: vi.fn() }),
}))

const mockUseEngine = vi.mocked(useEngine)

beforeEach(() => {
  mockUseEngine.mockImplementation((selector?: (state: ReturnType<typeof useEngine.getState>) => unknown) => {
    const state = {
      installed: true,
      running: true,
      url: 'http://127.0.0.1:8384',
      dataDirectory: 'C:/Syncthing',
      deviceId: 'DEVICE-ID',
      deviceName: '工作电脑',
      version: 'v2.0.0',
      ready: true,
      busy: false,
      error: '',
    }
    return selector ? selector(state) : state
  })
  useInstances.setState({ activeId: 'local', error: '', instances: [{ id: 'local', name: '工作电脑', url: 'http://127.0.0.1:8384', status: 'connected', current: true }], ready: true, switching: false, switchTarget: '' })
})

afterEach(cleanup)

function renderPage() {
  const router = createMemoryRouter([{ path: '*', element: <LocalConfigPage /> }], { initialEntries: ['/local-service'] })
  const view = render(<RouterProvider router={router} />)
  return { ...view, router }
}

it('moves status refresh beside the service status and locks configuration while running', () => {
  const { container, router } = renderPage()
  const fields = container.querySelector<HTMLFieldSetElement>('.local-service-form fieldset')!
  expect(fields.disabled).toBe(true)
  expect(screen.getByRole('button', { name: '刷新本机服务状态' }).parentElement).toBe(screen.getByText('运行中').parentElement)
  expect(screen.queryByRole('button', { name: '刷新状态' })).toBeNull()
  expect(screen.getByRole('button', { name: '重启' }).getAttribute('data-variant')).toBe('outline')
  expect(screen.getByRole('button', { name: '停止服务' }).getAttribute('data-variant')).toBe('danger-outline')
  expect(screen.queryByRole('button', { name: '保存更改' })).toBeNull()
  expect(screen.getByRole('textbox', { name: '设备名称' }).getAttribute('placeholder')).toBe('例如：工作电脑')
  expect(screen.getByRole('heading', { name: '本机实例信息' })).toBeTruthy()
  const facts = container.querySelector('.local-service-facts')!
  expect(facts.contains(screen.getByRole('textbox', { name: '程序版本' }))).toBe(true)
  expect(facts.contains(screen.getByRole('button', { name: '显示设备 ID' }))).toBe(true)
  expect(screen.getByText('http://127.0.0.1:8384')).toBeTruthy()
  expect(container.querySelector('.local-config-footer')?.textContent).not.toContain('本机配置已保存')
  expect(screen.getByRole('link', { name: /在服务实例中查看/ })).toBeTruthy()
  router.dispose()
})

it('allows local configuration edits only while stopped', async () => {
  mockUseEngine.mockImplementation((selector?: (state: ReturnType<typeof useEngine.getState>) => unknown) => {
    const state = {
      installed: true,
      running: false,
      url: 'http://127.0.0.1:8384',
      dataDirectory: 'C:/Syncthing',
      deviceName: '工作电脑',
      ready: true,
      busy: false,
      error: '',
    }
    return selector ? selector(state) : state
  })
  const { container, router } = renderPage()
  const fields = container.querySelector<HTMLFieldSetElement>('.local-service-form fieldset')!
  expect(fields.disabled).toBe(false)
  const facts = screen.getByRole('textbox', { name: '配置目录' })
  expect(container.querySelector('.local-instance-info')!.contains(facts)).toBe(true)
  expect(container.querySelector('.local-config-footer')!.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  const user = userEvent.setup()
  await user.type(screen.getByRole('textbox', { name: '设备名称' }), ' 新名称')
  expect(screen.getByRole('button', { name: '保存更改' }).hasAttribute('disabled')).toBe(false)
  router.dispose()
})
