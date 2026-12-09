import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deviceBase, folderBase, SCENARIOS } from '@/data/demo'
import { normalizeDeviceId } from '@/lib/hash'
import { COMPRESSION } from '@/lib/labels'
import type { Device, SystemInfo } from '@/lib/types'
import { getData, mutate, useAppStore } from '@/store/app'
import { DeviceFormDialog } from './DeviceFormDialog'

vi.mock('@/store/ui', () => ({
  closeAllDialogs: vi.fn(),
  closeDrawer: vi.fn(),
  confirm: vi.fn(),
  pushDialog: vi.fn(),
  toast: vi.fn(),
}))

const deviceId = normalizeDeviceId('C'.repeat(56))
let data: SystemInfo

function input(id: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLInputElement)) throw new Error(`Missing input ${id}`)
  return element
}

function change(id: string, value: string) {
  fireEvent.change(input(id), { target: { value } })
}

function advanced() {
  fireEvent.click(screen.getByRole('button', { name: /^高级/ }))
}

function savedDefaults(): Partial<Device> {
  return {
    id: deviceId,
    name: 'must-not-inherit',
    group: 'must-not-inherit',
    folders: ['existing-folder'],
    addresses: ['tcp://example.test:22000', 'dynamic'],
    compression: 'never',
    connections: 0,
    limitDown: 17,
    limitUp: 0,
    untrusted: true,
    introducer: true,
    autoAccept: true,
  }
}

beforeEach(() => {
  data = SCENARIOS.S0()
  data.devices = []
  data.folders = [folderBase({ id: 'existing-folder', label: 'Existing folder' })]
  data.deviceDefaults = savedDefaults()
  useAppStore.setState({ mode: 'demo', data, scenario: 'S0', loading: null })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('device defaults', () => {
  it.each([false, true])('prefills saved configurable fields for defaults editor=%s without identity or sharing', (defaults) => {
    render(<DeviceFormDialog deviceId={null} options={{ defaults }} onClose={vi.fn()} />)
    expect(input('d-id').value).toBe('')
    expect(input('d-name').value).toBe('')
    expect(input('d-group').value).toBe('')
    advanced()
    expect(input('d-addr').value).toBe('tcp://example.test:22000, dynamic')
    expect(screen.getByRole('combobox', { name: '压缩' }).textContent).toContain(COMPRESSION.never)
    expect(input('d-conn').value).toBe('0')
    expect(input('d-rx').value).toBe('17')
    expect(input('d-tx').value).toBe('0')
    expect(screen.getByRole('checkbox', { name: /^不受信任/ }).getAttribute('aria-checked')).toBe('true')
    if (!defaults) {
      expect((screen.getByRole('button', { name: '下一步' }) as HTMLButtonElement).disabled).toBe(true)
      change('d-id', deviceId)
      fireEvent.click(screen.getByRole('button', { name: '下一步' }))
      expect(screen.getByRole('checkbox', { name: /^作为中介/ }).getAttribute('aria-checked')).toBe('true')
      expect(screen.getByRole('checkbox', { name: /^自动接受/ }).getAttribute('aria-checked')).toBe('true')
      expect(screen.getByRole('checkbox', { name: '共享 Existing folder' }).getAttribute('aria-checked')).toBe('false')
      expect((screen.getByLabelText('加密密码') as HTMLInputElement).value).toBe('')
    }
  })

  it('preserves existing entity fields instead of inheriting defaults', () => {
    const existing = deviceBase({
      id: deviceId, name: 'Existing device', group: '', addresses: [], compression: 'always',
      connections: 3, limitDown: 0, limitUp: 4, untrusted: false,
      introducer: false, autoAccept: false, folders: ['existing-folder'],
    })
    data.devices.push(existing)
    render(<DeviceFormDialog deviceId={deviceId} options={{}} onClose={vi.fn()} />)
    expect(input('d-id').value).toBe(deviceId)
    expect(input('d-name').value).toBe('Existing device')
    expect(input('d-group').value).toBe('')
    advanced()
    expect(input('d-addr').value).toBe('')
    expect(screen.getByRole('combobox', { name: '压缩' }).textContent).toContain(COMPRESSION.always)
    expect(input('d-conn').value).toBe('3')
    expect(input('d-rx').value).toBe('0')
    expect(input('d-tx').value).toBe('4')
    expect(screen.getByRole('checkbox', { name: /^不受信任/ }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: '下一步' }))
    expect(screen.getByRole('checkbox', { name: /^作为中介/ }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('checkbox', { name: /^自动接受/ }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('checkbox', { name: '共享 Existing folder' }).getAttribute('aria-checked')).toBe('true')
  })

  it('retains built-in fallbacks for missing defaults and omitted optional fields', () => {
    data.deviceDefaults = { limitDown: 2 }
    render(<DeviceFormDialog deviceId={null} options={{}} onClose={vi.fn()} />)
    advanced()
    expect(input('d-addr').value).toBe('dynamic')
    expect(screen.getByRole('combobox', { name: '压缩' }).textContent).toContain(COMPRESSION.metadata)
    expect(input('d-conn').value).toBe('0')
    expect(input('d-rx').value).toBe('2')
    expect(input('d-tx').value).toBe('0')
    expect(screen.getByRole('checkbox', { name: /^不受信任/ }).getAttribute('aria-checked')).toBe('false')
  })

  it('round-trips defaults, including addresses, without leaking unsaved or new entity edits', () => {
    const onClose = vi.fn()
    let view = render(<DeviceFormDialog deviceId={null} options={{ defaults: true }} onClose={onClose} />)
    advanced()
    change('d-addr', ' tcp://saved.test:22000, dynamic, ')
    change('d-conn', '8')
    change('d-rx', '22')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    expect(onClose).toHaveBeenCalledOnce()
    const snapshot = structuredClone(getData().deviceDefaults)
    expect(snapshot).toMatchObject({ addresses: ['tcp://saved.test:22000', 'dynamic'], connections: 8, limitDown: 22 })
    view.unmount()

    view = render(<DeviceFormDialog deviceId={null} options={{ defaults: true }} onClose={vi.fn()} />)
    advanced()
    expect(input('d-addr').value).toBe('tcp://saved.test:22000, dynamic')
    expect(input('d-conn').value).toBe('8')
    change('d-addr', 'tcp://unsaved.test:22000')
    change('d-rx', '99')
    expect(getData().deviceDefaults).toEqual(snapshot)
    view.unmount()

    vi.useFakeTimers()
    render(<DeviceFormDialog deviceId={null} options={{}} onClose={vi.fn()} />)
    change('d-id', deviceId)
    change('d-name', 'New device')
    advanced()
    expect(input('d-addr').value).toBe('tcp://saved.test:22000, dynamic')
    expect(input('d-rx').value).toBe('22')
    change('d-rx', '44')
    fireEvent.click(screen.getByRole('button', { name: '下一步' }))
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    const created = getData().devices[0]
    expect(created).toMatchObject({ id: deviceId, name: 'New device', group: '', limitDown: 44, folders: [], introducer: true, autoAccept: true })
    expect(created.addresses).not.toBe(getData().deviceDefaults!.addresses)
    mutate((st) => { st.data.devices[0].addresses.push('tcp://entity-only.test:22000') })
    expect(getData().deviceDefaults).toEqual(snapshot)
  })

  it('keeps first-sync no-folder flow and validation while inheriting defaults', () => {
    data.folders = []
    data.firstSync = { dismissed: false }
    render(<DeviceFormDialog deviceId={null} options={{ firstSync: true }} onClose={vi.fn()} />)
    expect(input('d-id').value).toBe('')
    expect(screen.queryByRole('tab', { name: /共享/ })).toBeNull()
    expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(true)
    advanced()
    expect(input('d-rx').value).toBe('17')
    change('d-id', deviceId)
    expect((screen.getByRole('button', { name: '保存' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
