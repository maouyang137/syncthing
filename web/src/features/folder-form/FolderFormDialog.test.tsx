import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deviceBase, folderBase, SCENARIOS } from '@/data/demo'
import { MY_DEVICE_ID } from '@/lib/format'
import { FOLDER_TYPES, PULL_ORDERS } from '@/lib/labels'
import type { Folder, SystemInfo } from '@/lib/types'
import { getData, mutate, useAppStore } from '@/store/app'
import { FolderFormDialog } from './FolderFormDialog'

vi.mock('@/store/ui', () => ({
  closeAllDialogs: vi.fn(),
  closeDrawer: vi.fn(),
  confirm: vi.fn(),
  pushDialog: vi.fn(),
  toast: vi.fn(),
}))
vi.mock('@/features/folders/actions', () => ({ simulateFirstSync: vi.fn() }))
vi.mock('@/features/folders/sort', () => ({ revealFolderInList: vi.fn() }))

const remoteId = 'B'.repeat(56)
let data: SystemInfo

function input(id: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    throw new Error(`Missing input ${id}`)
  }
  return element
}

function change(id: string, value: string) {
  fireEvent.change(input(id), { target: { value } })
}

function advanced() {
  fireEvent.click(screen.getByRole('button', { name: /^高级/ }))
}

function version() {
  fireEvent.click(screen.getByRole('tab', { name: /文件版本控制/ }))
}

function savedDefaults(): Partial<Folder> {
  return {
    id: 'must-not-inherit',
    label: 'must-not-inherit',
    group: 'Default group',
    path: '/must-not-inherit',
    devices: [MY_DEVICE_ID, remoteId],
    encryptedFor: [remoteId],
    type: 'receiveonly',
    order: 'oldestFirst',
    watch: false,
    rescanInterval: 0,
    minDiskFree: { value: 0, unit: '%' },
    ignorePerms: true,
    owner: 'send',
    xattr: 'sync',
    xattrFilters: [{ allow: false, expr: 'private.*' }],
    xattrMaxSingle: 0,
    xattrMaxTotal: 0,
    blockPull: 0,
    versioning: { type: 'simple', cleanoutDays: 0, maxSize: 0, maxSizeUnit: 'MB', keep: 9, path: '.history', interval: 0 },
    ignoreLines: '*.tmp',
  }
}

beforeEach(() => {
  data = SCENARIOS.S0()
  data.folders = []
  data.devices = [deviceBase({ id: remoteId, name: 'Remote' })]
  data.folderDefaults = savedDefaults()
  useAppStore.setState({ mode: 'demo', data, scenario: 'S0', loading: null })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('folder defaults', () => {
  it('keeps an untouched embedded form quiet and gates later steps on valid folder identity', () => {
    const onClose = vi.fn()
    render(<FolderFormDialog folderId={null} options={{}} embedded onClose={onClose} />)
    expect(screen.queryByRole('alert')).toBeNull()
    const shareStep = screen.getByRole('tab', { name: /共享/ }) as HTMLButtonElement
    expect(shareStep.disabled).toBe(true)
    const next = screen.getByRole('button', { name: /下一步：选择共享设备/ }) as HTMLButtonElement
    expect(next.disabled).toBe(true)
    change('f-id', 'new-folder')
    change('f-path', '/new-folder')
    expect(next.disabled).toBe(false)
    fireEvent.click(next)
    expect(shareStep.getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: '上一步' }))
    expect(input('f-id').value).toBe('new-folder')
    expect(input('f-path').value).toBe('/new-folder')
    fireEvent.click(screen.getAllByRole('button', { name: '取消' })[0])
    expect(onClose).toHaveBeenCalledOnce()
    expect(getData().folders).toHaveLength(0)
  })

  it.each([false, true])('prefills saved configurable fields for defaults editor=%s without identity or sharing', (defaults) => {
    render(<FolderFormDialog folderId={null} options={{ defaults }} onClose={vi.fn()} />)
    expect(input('f-label').value).toBe('')
    expect(input('f-id').value).toBe('')
    expect(input('f-path').value).toBe('')
    expect(input('f-group').value).toBe('Default group')
    advanced()
    expect(screen.getByRole('combobox', { name: '文件夹类型' }).textContent).toContain(FOLDER_TYPES.receiveonly)
    expect(screen.getByRole('combobox', { name: '文件拉取顺序' }).textContent).toContain(PULL_ORDERS.oldestFirst)
    expect(screen.getByRole('checkbox', { name: /^启用/ }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('checkbox', { name: /^忽略权限/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /^发送所有权/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /^同步扩展属性/ }).getAttribute('aria-checked')).toBe('true')
    for (const id of ['f-rescan', 'f-disk', 'f-xattr-max-single', 'f-xattr-max-total', 'f-blockpull']) {
      expect(input(id).value).toBe('0')
    }
    expect(screen.getByRole('combobox', { name: '单位' }).textContent).toContain('%')
    expect((screen.getByRole('textbox', { name: '匹配表达式' }) as HTMLInputElement).value).toBe('private.*')
    version()
    expect(screen.getByRole('combobox', { name: '文件版本控制' }).textContent).toContain('简单')
    expect(input('f-v-keep').value).toBe('9')
    expect(input('f-v-clean').value).toBe('0')
    expect(input('f-v-size').value).toBe('0')
    expect(input('f-v-path').value).toBe('.history')
    expect(input('f-v-interval').value).toBe('0')
    expect(screen.getByRole('combobox', { name: '单位' }).textContent).toContain('MB')
    fireEvent.click(screen.getByRole('button', { name: /^忽略模式/ }))
    expect(input('f-ignore').value).toBe('*.tmp')
    if (!defaults) {
      fireEvent.click(screen.getByRole('tab', { name: /共享/ }))
      expect(screen.getByRole('checkbox', { name: '共享给 Remote' }).getAttribute('aria-checked')).toBe('false')
      expect((screen.getByLabelText('加密密码') as HTMLInputElement).value).toBe('')
      expect((screen.getByRole('button', { name: '下一步' }) as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('preserves existing folder values, including false, zero, blank strings and empty rules', () => {
    const existing = folderBase({
      id: 'existing', label: 'Existing folder', group: '', path: '/existing',
      watch: true, rescanInterval: 17, minDiskFree: { value: 2, unit: 'GB' },
      ignorePerms: false, owner: 'none', xattr: 'none', xattrFilters: [],
      versioning: { type: 'none' }, ignoreLines: '', devices: [MY_DEVICE_ID, remoteId],
    })
    data.folders.push(existing)
    render(<FolderFormDialog folderId={existing.id} options={{}} onClose={vi.fn()} />)
    expect(input('f-label').value).toBe(existing.label)
    expect(input('f-id').value).toBe(existing.id)
    expect(input('f-path').value).toBe(existing.path)
    expect(input('f-group').value).toBe('')
    advanced()
    expect(input('f-rescan').value).toBe('17')
    expect(input('f-disk').value).toBe('2')
    expect(screen.getByRole('combobox', { name: '文件夹类型' }).textContent).toContain(FOLDER_TYPES.sendreceive)
    expect(screen.getByRole('checkbox', { name: /^忽略权限/ }).getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByRole('textbox', { name: '匹配表达式' })).toBeNull()
    version()
    expect(screen.getByRole('combobox', { name: '文件版本控制' }).textContent).toContain('无')
    fireEvent.click(screen.getByRole('button', { name: /^忽略模式/ }))
    expect(input('f-ignore').value).toBe('')
    fireEvent.click(screen.getByRole('tab', { name: /共享/ }))
    expect(screen.getByRole('checkbox', { name: '共享给 Remote' }).getAttribute('aria-checked')).toBe('true')
  })

  it('keeps explicitly empty default xattr rules empty', () => {
    data.folderDefaults!.xattrFilters = []
    render(<FolderFormDialog folderId={null} options={{}} onClose={vi.fn()} />)
    advanced()
    expect(screen.queryByRole('textbox', { name: '匹配表达式' })).toBeNull()
  })

  it('uses built-in fallbacks for missing defaults and retains first-sync ID generation', () => {
    data.folderDefaults = undefined
    data.firstSync = { dismissed: false }
    data.folders = [folderBase({ id: 'sync-1' }), folderBase({ id: 'sync-3' })]
    const view = render(<FolderFormDialog folderId={null} options={{ firstSync: true }} onClose={vi.fn()} />)
    expect(input('f-id').value).toBe('sync-2')
    expect(input('f-label').value).toBe('')
    expect(input('f-path').value).toBe('')
    advanced()
    expect(input('f-rescan').value).toBe('3600')
    expect(input('f-disk').value).toBe('1')
    expect(screen.getByRole('checkbox', { name: /^启用/ }).getAttribute('aria-checked')).toBe('true')
    view.unmount()
    data.folderDefaults = savedDefaults()
    render(<FolderFormDialog folderId={null} options={{ firstSync: true }} onClose={vi.fn()} />)
    expect(input('f-id').value).toBe('sync-2')
    advanced()
    expect(input('f-rescan').value).toBe('0')
    fireEvent.click(screen.getByRole('tab', { name: /共享/ }))
    expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('round-trips configurable defaults and isolates unsaved and saved entity edits', () => {
    const onClose = vi.fn()
    let view = render(<FolderFormDialog folderId={null} options={{ defaults: true }} onClose={onClose} />)
    advanced()
    change('f-group', 'Saved group')
    change('f-rescan', '123')
    fireEvent.change(screen.getByRole('textbox', { name: '匹配表达式' }), { target: { value: 'saved.*' } })
    version()
    change('f-v-keep', '7')
    fireEvent.click(screen.getByRole('button', { name: /^忽略模式/ }))
    change('f-ignore', '*.saved')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    expect(onClose).toHaveBeenCalledOnce()
    const snapshot = structuredClone(getData().folderDefaults)
    expect(snapshot).toMatchObject({ group: 'Saved group', rescanInterval: 123, ignoreLines: '*.saved' })
    view.unmount()

    view = render(<FolderFormDialog folderId={null} options={{ defaults: true }} onClose={vi.fn()} />)
    advanced()
    expect(input('f-rescan').value).toBe('123')
    expect((screen.getByRole('textbox', { name: '匹配表达式' }) as HTMLInputElement).value).toBe('saved.*')
    fireEvent.change(screen.getByRole('textbox', { name: '匹配表达式' }), { target: { value: 'unsaved.*' } })
    change('f-disk', '8')
    version()
    change('f-v-keep', '99')
    expect(getData().folderDefaults).toEqual(snapshot)
    view.unmount()

    render(<FolderFormDialog folderId={null} options={{}} onClose={vi.fn()} />)
    change('f-id', 'new-folder')
    change('f-path', '/new-folder')
    advanced()
    expect(input('f-rescan').value).toBe('123')
    expect(input('f-disk').value).toBe('0')
    expect((screen.getByRole('textbox', { name: '匹配表达式' }) as HTMLInputElement).value).toBe('saved.*')
    version()
    expect(input('f-v-keep').value).toBe('7')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    const created = getData().folders[0]
    expect(created).toMatchObject({ id: 'new-folder', path: '/new-folder', group: 'Saved group', ignoreLines: '*.saved', devices: [MY_DEVICE_ID], encryptedFor: [] })
    expect(created.xattrFilters).not.toBe(getData().folderDefaults!.xattrFilters)
    expect(created.versioning).not.toBe(getData().folderDefaults!.versioning)
    expect(created.minDiskFree).not.toBe(getData().folderDefaults!.minDiskFree)
    mutate((st) => {
      st.data.folders[0].xattrFilters[0].expr = 'entity-only.*'
      st.data.folders[0].versioning.keep = 2
      st.data.folders[0].minDiskFree.value = 4
    })
    expect(getData().folderDefaults).toEqual(snapshot)
  })
})
