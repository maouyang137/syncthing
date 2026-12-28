import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LocalConfigPage } from './LocalConfigPage'
import { engineAction, saveLocalConfig, useEngine } from '@/services/engine'
import { useInstances } from '@/services/instances'
import { useUiStore } from '@/store/ui'

vi.mock('@/services/engine', () => ({
  engineAction: vi.fn(),
  refreshEngine: vi.fn(),
  saveLocalConfig: vi.fn(),
  useEngine: Object.assign(vi.fn(), { getState: vi.fn(), setState: vi.fn() }),
}))

const mockUseEngine = vi.mocked(useEngine)
vi.mock('@/services/instances', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/services/instances')>(),
  refreshInstances: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => {
  vi.mocked(saveLocalConfig).mockReset()
  mockUseEngine.mockImplementation((selector?: (state: ReturnType<typeof useEngine.getState>) => unknown) => {
    const state = {
      installed: true,
      running: true,
      webRunning: true,
      syncRunning: true,
      url: 'http://127.0.0.1:8384',
      syncPort: 22000,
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

it('shows separate controls and statuses and locks configuration while either service runs', () => {
  const { container, router } = renderPage()
  const fields = container.querySelector<HTMLFieldSetElement>('.local-service-form fieldset')!
  expect(fields.disabled).toBe(true)
  expect(screen.getByRole('button', { name: '刷新本机服务状态' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '刷新状态' })).toBeNull()
  for (const name of ['Web 管理服务', '同步服务']) {
    const row = within(screen.getByRole('region', { name }))
    expect(row.getByRole('status').textContent).toBe('运行中')
    expect(row.getByRole('button', { name: `重启${name}` })).toBeTruthy()
    expect(row.getByRole('button', { name: `停止${name}` }).getAttribute('data-variant')).toBe('danger-outline')
  }
  expect(screen.queryByRole('button', { name: '保存更改' })).toBeNull()
  expect(screen.getByRole('textbox', { name: '设备名称' }).getAttribute('placeholder')).toBe('例如：工作电脑')
  expect(screen.queryByRole('textbox', { name: 'Web 管理端口' })).toBeNull()
  expect(screen.queryByRole('textbox', { name: '同步端口' })).toBeNull()
  expect(screen.getByRole('button', { name: '编辑Web 管理端口：8384' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: '编辑同步端口：22000' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('heading', { name: '本机实例信息' })).toBeTruthy()
  const facts = container.querySelector('.local-service-facts')!
  expect(facts.contains(screen.getByRole('button', { name: '显示设备 ID' }))).toBe(true)
  expect(screen.getByRole('textbox', { name: '程序版本' })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Web 管理服务' })).getByText('8384')).toBeTruthy()
  expect(container.querySelector('.local-config-footer')?.textContent).not.toContain('本机配置已保存')
  expect(screen.getByRole('link', { name: /在服务实例中查看/ })).toBeTruthy()
  router.dispose()
})

it('does not present the default sync port as an observed value when status omits it', () => {
  mockUseEngine.mockImplementation((selector?: (state: ReturnType<typeof useEngine.getState>) => unknown) => {
    const state = {
      installed: true,
      running: true,
      webRunning: true,
      syncRunning: false,
      url: 'http://127.0.0.1:8384',
      dataDirectory: 'C:/Syncthing',
      deviceName: '工作电脑',
      ready: true,
      busy: false,
      error: '',
    }
    return selector ? selector(state) : state
  })
  const { router } = renderPage()

  expect(screen.getByRole('button', { name: '编辑同步端口：未配置' })).toBeTruthy()

  router.dispose()
})

it('allows local configuration edits only while stopped', async () => {
  mockUseEngine.mockImplementation((selector?: (state: ReturnType<typeof useEngine.getState>) => unknown) => {
    const state = {
      installed: true,
      running: false,
      webRunning: false,
      syncRunning: false,
      url: 'http://127.0.0.1:8384',
      syncPort: 22000,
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

function stoppedEngine() {
  mockUseEngine.mockReturnValue({ installed: true, running: false, webRunning: false, syncRunning: false, url: 'http://127.0.0.1:8384', syncPort: 22000, dataDirectory: 'C:/Syncthing', deviceName: '工作电脑', ready: true, busy: false, error: '' })
  useInstances.setState({ activeId: null })
}

it.each([
  { label: 'Web 管理端口', previous: '8384', next: '8385', guiPort: 8385, syncPort: 22000 },
  { label: '同步端口', previous: '22000', next: '22010', guiPort: 8384, syncPort: 22010 },
])('saves $label inline without changing the other port', async ({ label, previous, next, guiPort, syncPort }) => {
  stoppedEngine()
  const { router } = renderPage()
  const user = userEvent.setup()
  const trigger = screen.getByRole('button', { name: `编辑${label}：${previous}` })
  await user.click(trigger)
  const input = screen.getByRole('textbox', { name: label }) as HTMLInputElement
  expect(document.activeElement).toBe(input)
  expect(input.selectionStart).toBe(0)
  expect(input.selectionEnd).toBe(previous.length)
  expect(screen.getByRole('textbox', { name: '设备名称' }).hasAttribute('disabled')).toBe(true)
  await user.clear(input)
  await user.type(input, next)
  await user.keyboard('{Enter}')
  await waitFor(() => expect(screen.queryByRole('textbox', { name: label })).toBeNull())
  expect(saveLocalConfig).toHaveBeenCalledExactlyOnceWith('工作电脑', guiPort, syncPort)
  expect(screen.getByText(`${label}已保存为 ${next}`)).toBeTruthy()
  router.dispose()
})

it('cancels inline edits with Escape and restores trigger focus without saving', async () => {
  stoppedEngine()
  const { router } = renderPage()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '编辑同步端口：22000' }))
  await user.clear(screen.getByRole('textbox', { name: '同步端口' }))
  await user.type(screen.getByRole('textbox', { name: '同步端口' }), '22010')
  await user.keyboard('{Escape}')
  expect(saveLocalConfig).not.toHaveBeenCalled()
  expect(screen.queryByRole('textbox', { name: '同步端口' })).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: '编辑同步端口：22000' })))
  router.dispose()
})

it('validates inline ports, clears errors when corrected and preserves edits after a failed save', async () => {
  stoppedEngine()
  const { router } = renderPage()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '编辑同步端口：22000' }))
  const input = screen.getByRole('textbox', { name: '同步端口' })
  await user.clear(input)
  await user.type(input, '65536')
  expect(screen.queryByRole('alert')).toBeNull()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('alert').textContent).toBe('请输入 1–65535 之间的整数')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(saveLocalConfig).not.toHaveBeenCalled()
  await user.clear(input)
  await user.type(input, '8384')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('alert').textContent).toBe('Web 管理端口和同步端口不能相同')
  await user.clear(input)
  await user.type(input, '22010')
  expect(screen.queryByRole('alert')).toBeNull()
  vi.mocked(saveLocalConfig).mockRejectedValueOnce(new Error('端口被占用，请更换端口'))
  await user.click(screen.getByRole('button', { name: '保存同步端口' }))
  expect(screen.getByRole('alert').textContent).toBe('端口被占用，请更换端口')
  expect((screen.getByRole('textbox', { name: '同步端口' }) as HTMLInputElement).value).toBe('22010')
  await user.click(screen.getByRole('button', { name: '保存同步端口' }))
  await waitFor(() => expect(screen.queryByRole('textbox', { name: '同步端口' })).toBeNull())
  router.dispose()
})

it('saves an inline port when focus leaves the editor and allows cancelling with its button', async () => {
  stoppedEngine()
  const { router } = renderPage()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '编辑同步端口：22000' }))
  await user.clear(screen.getByRole('textbox', { name: '同步端口' }))
  await user.type(screen.getByRole('textbox', { name: '同步端口' }), '22010')
  await user.click(screen.getByRole('heading', { name: '同步服务' }))
  await waitFor(() => expect(saveLocalConfig).toHaveBeenCalledExactlyOnceWith('工作电脑', 8384, 22010))
  await waitFor(() => expect(screen.queryByRole('textbox', { name: '同步端口' })).toBeNull())
  vi.mocked(saveLocalConfig).mockClear()
  await user.click(screen.getByRole('button', { name: '编辑同步端口：22000' }))
  await user.clear(screen.getByRole('textbox', { name: '同步端口' }))
  await user.type(screen.getByRole('textbox', { name: '同步端口' }), '22020')
  await user.click(screen.getByRole('button', { name: '取消编辑同步端口' }))
  expect(saveLocalConfig).not.toHaveBeenCalled()
  router.dispose()
})

it('keeps pending port saves single and does not steal focus after a blur save', async () => {
  stoppedEngine()
  let completeSave = () => {}
  vi.mocked(saveLocalConfig).mockImplementationOnce(() => new Promise<void>((resolve) => { completeSave = resolve }))
  const { router } = renderPage()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '编辑同步端口：22000' }))
  await user.clear(screen.getByRole('textbox', { name: '同步端口' }))
  await user.type(screen.getByRole('textbox', { name: '同步端口' }), '22010')
  const editor = screen.getByRole('form', { name: '编辑同步端口' })
  const refresh = screen.getByRole('button', { name: '刷新本机服务状态' })
  await user.click(refresh)
  fireEvent.submit(editor)
  fireEvent.submit(editor)
  expect(saveLocalConfig).toHaveBeenCalledExactlyOnceWith('工作电脑', 8384, 22010)
  expect(screen.getByRole('textbox', { name: '同步端口' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByRole('button', { name: '取消编辑同步端口' }).hasAttribute('disabled')).toBe(true)
  completeSave()
  await waitFor(() => expect(screen.queryByRole('textbox', { name: '同步端口' })).toBeNull())
  await new Promise((resolve) => window.requestAnimationFrame(resolve))
  expect(document.activeElement).toBe(refresh)
  router.dispose()
})

it.each([
  { webRunning: true, syncRunning: false, target: 'sync', label: '启动同步服务' },
  { webRunning: false, syncRunning: true, target: 'web', label: '启动Web 管理服务' },
])('starts $target without issuing commands to the other service', async ({ webRunning, syncRunning, target, label }) => {
  mockUseEngine.mockReturnValue({ installed: true, running: true, webRunning, syncRunning, url: 'http://127.0.0.1:8384', syncPort: 22000, dataDirectory: 'C:/Syncthing', ready: true, busy: false, error: '' })
  vi.mocked(engineAction).mockClear()
  const { container, router } = renderPage()
  expect(within(screen.getByRole('region', { name: 'Web 管理服务' })).getByRole('status').textContent).toBe(webRunning ? '运行中' : '已停止')
  expect(within(screen.getByRole('region', { name: '同步服务' })).getByRole('status').textContent).toBe(syncRunning ? '运行中' : '已停止')
  expect(container.querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(true)
  await userEvent.setup().click(screen.getByRole('button', { name: label }))
  expect(engineAction).toHaveBeenCalledExactlyOnceWith(target, 'start')
  router.dispose()
})

it('stops only the selected service after confirming its specific effect', async () => {
  const { router } = renderPage()
  vi.mocked(engineAction).mockClear()
  useUiStore.setState({ dialogs: [] })
  await userEvent.setup().click(screen.getByRole('button', { name: '停止Web 管理服务' }))
  const dialog = useUiStore.getState().dialogs[0]
  expect(dialog.kind).toBe('confirm')
  if (dialog.kind === 'confirm') {
    expect(dialog.opts.title).toBe('停止 Web 管理服务')
    expect(engineAction).not.toHaveBeenCalled()
    dialog.opts.onOk?.()
    expect(engineAction).toHaveBeenCalledExactlyOnceWith('web', 'stop')
  }
  useUiStore.setState({ dialogs: [] })
  router.dispose()
})
