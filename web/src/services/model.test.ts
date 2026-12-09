import { describe, expect, it } from 'vitest'
import { mapDevice, mapFolder, type FolderConfig } from './model'
import { createSupportBundle, formatLogExport } from '@/lib/export'
import { emptySystem } from '@/data/empty'

const config: FolderConfig = { id: 'real-folder', label: 'Work', path: 'E:/sync', type: 'sendreceive', devices: [{ deviceID: 'actual-self' }, { deviceID: 'remote', encryptionPassword: 'folder-credential' }] }

describe('real Syncthing model', () => {
  it('never manufactures a synced state when folder status is unavailable', () => {
    expect(mapFolder(config).state).toBe('unknown')
    expect(mapFolder(config, { error: 'missing folder' })).toMatchObject({ state: 'error', progress: 0, error: 'missing folder', files: undefined, history: [], lastScan: '' })
    expect(mapFolder({ ...config, paused: true }, { state: 'idle' }).state).toBe('paused')
    expect(mapFolder(config, { state: 'idle', needTotalItems: 1, needBytes: 0 }).state).toBe('outofsync')
    expect(mapFolder(config, { state: 'idle', errors: 1 }).state).toBe('faileditems')
    expect(mapFolder(config, { state: 'idle' }).state).toBe('synced')
    expect(mapFolder(config, { state: 'scanning' }).progressKnown).toBe(false)
  })

  it('maps byte progress and receive-only changes without using demo files or history', () => {
    expect(mapFolder(config, { state: 'syncing', globalBytes: 100, needBytes: 20 })).toMatchObject({ progress: 80, state: 'syncing', encryptionPasswords: { remote: 'folder-credential' } })
    expect(mapFolder({ ...config, type: 'receiveonly' }, { state: 'idle', receiveOnlyTotalItems: 2 }).state).toBe('localadditions')
    expect(mapFolder({ ...config, type: 'receiveencrypted' }, { state: 'idle', receiveOnlyTotalItems: 2 })).toMatchObject({ state: 'unexpecteditems', unexpected: { items: 2 } })
  })

  it('does not turn configured remote devices into connected devices', () => {
    expect(mapDevice({ deviceID: 'remote', name: 'Remote' }, [mapFolder(config)])).toMatchObject({ state: 'disconnected', address: '', version: '', folders: ['real-folder'] })
  })

  it('exports live data with honest source labels while redacting both API and folder secrets', () => {
    const data = emptySystem()
    data.source = 'syncthing-rest'
    data.settings.apiKey = 'api-credential'
    data.folders = [mapFolder(config)]
    data.logs = [{ at: new Date().toISOString(), lv: '信息', m: 'api-credential folder-credential' }]
    const bundle = createSupportBundle(data, 'LIVE')
    expect(JSON.parse(bundle)).toMatchObject({ demo: false, source: 'syncthing-rest' })
    expect(bundle).not.toContain('api-credential')
    expect(bundle).not.toContain('folder-credential')
    expect(formatLogExport(data.logs, data)).toContain('Source: Syncthing REST API')
    expect(formatLogExport(data.logs, data)).not.toContain('demo')
  })
})
