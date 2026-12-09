import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

beforeEach(() => {
  vi.resetModules()
  vi.mocked(invoke).mockReset()
  Reflect.deleteProperty(window, '__TAURI_INTERNALS__')
})

afterEach(() => {
  Reflect.deleteProperty(window, '__TAURI_INTERNALS__')
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('text export environment adapter', () => {
  it('requests a browser Blob download with the honest JSON filename and releases its URL', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:demo-export')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = revokeObjectURL
    })
    vi.useFakeTimers()
    let clicked: { filename: string; url: string } | undefined
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked = { filename: this.download, url: this.href }
    })
    const { saveTextExport } = await import('./env')

    await expect(saveTextExport('supportBundle', '{"demo":true}\n')).resolves.toBe(true)

    expect(clicked).toEqual({ filename: 'support-bundle.json', url: 'blob:demo-export' })
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob)
    expect(createObjectURL.mock.calls[0][0].type).toBe('application/json;charset=utf-8')
    expect(document.querySelector('a[download]')).toBeNull()
    expect(revokeObjectURL).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:demo-export')
    expect(invoke).not.toHaveBeenCalled()
  })

  it('propagates browser download failures instead of reporting completion', async () => {
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => { throw new Error('Download unavailable') })
    })
    const { saveTextExport } = await import('./env')
    await expect(saveTextExport('logs', 'stored log text')).rejects.toThrow('Download unavailable')
  })

  it.each([false, true])('preserves the native save result (%s), including cancellation', async (saved) => {
    Object.defineProperty(window, '__TAURI_INTERNALS__', { value: {}, configurable: true })
    vi.mocked(invoke).mockResolvedValue(saved)
    const { saveTextExport } = await import('./env')

    await expect(saveTextExport('logs', 'stored log text')).resolves.toBe(saved)
    expect(invoke).toHaveBeenCalledWith('save_text_export', { kind: 'logs', content: 'stored log text' })
  })

  it('propagates native save failures so the UI can display an error', async () => {
    Object.defineProperty(window, '__TAURI_INTERNALS__', { value: {}, configurable: true })
    vi.mocked(invoke).mockRejectedValue(new Error('Selected location is not writable'))
    const { saveTextExport } = await import('./env')
    await expect(saveTextExport('supportBundle', '{"demo":true}')).rejects.toThrow('not writable')
  })
})
