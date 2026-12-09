import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emptySystem } from '@/data/empty'
import { folderBase } from '@/data/demo'
import { useAppStore } from '@/store/app'
import { loadFolderIgnores, runServiceAction, useService } from '@/services/runtime'
import { FolderInsideView } from './FolderInsideView'

vi.mock('@/services/runtime', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/services/runtime')>(),
  loadFolderIgnores: vi.fn(),
  runServiceAction: vi.fn(),
}))

beforeEach(() => {
  const data = emptySystem()
  data.folders = [folderBase({ id: 'real', label: 'Real folder', path: '/real' })]
  useAppStore.setState({ mode: 'live', loggedIn: true, data })
  useService.setState({ status: 'connected', busy: false })
  vi.mocked(loadFolderIgnores).mockReset()
  vi.mocked(runServiceAction).mockReset()
})

afterEach(cleanup)

it('requires a successful read before editing ignores and allows retrying a failed read', async () => {
  const user = userEvent.setup()
  vi.mocked(loadFolderIgnores).mockRejectedValueOnce(new Error('Read failed')).mockResolvedValue('*.existing')
  render(<MemoryRouter><FolderInsideView folderId="real" /></MemoryRouter>)
  await user.click(screen.getByRole('tab', { name: '忽略规则' }))
  await screen.findByText('Read failed')
  expect((screen.getByRole('textbox', { name: '忽略规则' }) as HTMLTextAreaElement).disabled).toBe(true)
  expect((screen.getByRole('button', { name: '保存规则' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: '读取规则' }))
  await waitFor(() => expect((screen.getByRole('textbox', { name: '忽略规则' }) as HTMLTextAreaElement).value).toBe('*.existing'))
  expect((screen.getByRole('textbox', { name: '忽略规则' }) as HTMLTextAreaElement).disabled).toBe(false)
})

it('preserves a draft across tabs and failed saves, then updates state only after a successful retry', async () => {
  const user = userEvent.setup()
  vi.mocked(loadFolderIgnores).mockResolvedValue('*.existing')
  vi.mocked(runServiceAction).mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  render(<MemoryRouter><FolderInsideView folderId="real" /></MemoryRouter>)
  await user.click(screen.getByRole('tab', { name: '忽略规则' }))
  const input = screen.getByRole('textbox', { name: '忽略规则' }) as HTMLTextAreaElement
  await waitFor(() => expect(input.disabled).toBe(false))
  await user.clear(input)
  await user.type(input, '*.draft')
  await user.click(screen.getByRole('tab', { name: '概览' }))
  await user.click(screen.getByRole('tab', { name: '忽略规则' }))
  expect(vi.mocked(loadFolderIgnores)).toHaveBeenCalledTimes(1)
  expect((screen.getByRole('textbox', { name: '忽略规则' }) as HTMLTextAreaElement).value).toBe('*.draft')
  await user.click(screen.getByRole('button', { name: '保存规则' }))
  await screen.findByText('忽略规则未能保存，请检查连接后重试')
  expect(useAppStore.getState().data.folders[0].ignoreLines).not.toBe('*.draft')
  expect((screen.getByRole('button', { name: '保存规则' }) as HTMLButtonElement).disabled).toBe(false)
  await user.click(screen.getByRole('button', { name: '保存规则' }))
  await waitFor(() => expect(useAppStore.getState().data.folders[0].ignoreLines).toBe('*.draft'))
  expect((screen.getByRole('button', { name: '保存规则' }) as HTMLButtonElement).disabled).toBe(true)
})
