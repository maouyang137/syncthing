import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeUrl, saveConnection, loadConnection, forgetConnection } from './connection'
import { SyncthingApi } from './api'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); localStorage.clear(); sessionStorage.clear() })

describe('Syncthing connection', () => {
  it('validates addresses and preserves reverse proxy paths', () => {
    expect(normalizeUrl(' https://localhost:8384/syncthing/ ')).toBe('https://localhost:8384/syncthing')
    for (const address of ['file:///tmp/x', 'http://user:{{PASSWORD_c4sdlexp}}@host', 'https://host/?key=x', 'http://host/#x']) {
      expect(() => normalizeUrl(address)).toThrow()
    }
  })

  it('never writes the browser API key to localStorage, restores the tab session and clears it on disconnect', async () => {
    const connection = { url: 'https://host:8384', apiKey: 'tab-only-credential' }
    await saveConnection(connection, true)
    expect(JSON.stringify(localStorage)).not.toContain(connection.apiKey)
    expect(await loadConnection()).toEqual(connection)
    await forgetConnection()
    expect(await loadConnection()).toBeNull()
    sessionStorage.setItem('syncthing.connection.session', 'broken json')
    expect(await loadConnection()).toBeNull()
    await saveConnection(connection, false)
    expect(await loadConnection()).toBeNull()
  })
})

describe('Syncthing HTTP client', () => {
  it('explains a 502 from the development proxy without mistaking it for failed authentication', async () => {
    const url = 'http://127.0.0.1:8384'
    vi.stubEnv('DEV', true)
    vi.stubEnv('SYNCTHING_URL', url)
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
    vi.stubGlobal('fetch', fetcher)
    const api = new SyncthingApi({ url, apiKey: 'wrong-acceptance-key' })

    await expect(api.get('/rest/system/status')).rejects.toMatchObject({
      status: 502, message: expect.stringContaining(`请先启动 Syncthing，再确认 ${url} 能打开管理界面`),
    })
    expect(fetcher).toHaveBeenCalledWith('/syncthing-api/rest/system/status', expect.anything())
    await expect(api.get('/rest/system/status')).rejects.toMatchObject({ status: 403, message: '认证失败，请检查 API Key 是否正确' })
  })

  it('encodes JSON bodies, authenticates, handles empty responses and refuses redirects', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('', { status: 200 }))
    vi.stubGlobal('fetch', fetcher)
    const api = new SyncthingApi({ url: 'https://host:8384/proxy/', apiKey: 'credential' })
    await api.patch('/rest/config/folders/test', { paused: true })
    expect(fetcher).toHaveBeenCalledWith('https://host:8384/proxy/rest/config/folders/test', expect.objectContaining({
      method: 'PATCH', body: '{"paused":true}', redirect: 'error', credentials: 'omit',
      headers: { 'X-API-Key': 'credential', 'Content-Type': 'application/json' },
    }))
  })

  it('reports authentication, HTTP, invalid JSON and connection errors without leaking credentials', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const api = new SyncthingApi({ url: 'https://host:8384', apiKey: 'private-credential' })
    fetcher.mockResolvedValueOnce(new Response('private-credential', { status: 403 }))
    await expect(api.get('/rest/system/status')).rejects.toMatchObject({ status: 403, message: '认证失败，请检查 API Key 是否正确' })
    fetcher.mockResolvedValueOnce(new Response('bad private-credential', { status: 500 }))
    await expect(api.get('/rest/system/status')).rejects.toThrow('bad [REDACTED]')
    fetcher.mockResolvedValueOnce(new Response('<html>'))
    await expect(api.get('/rest/system/status')).rejects.toThrow('无效的 JSON')
    fetcher.mockRejectedValueOnce(new Error('offline'))
    await expect(api.get('/rest/system/status')).rejects.toMatchObject({ status: 0 })
    await expect(api.get('/rest/../../file')).rejects.toThrow('无效')
  })
})
