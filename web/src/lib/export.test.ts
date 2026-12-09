import { describe, expect, it } from 'vitest'
import { SCENARIOS, defaultSettings, seedFolderFiles } from '@/data/demo'
import type { LogEntry } from './types'
import { createSupportBundle, formatLogExport, redactForExport } from './export'

describe('support demo JSON export', () => {
  it('labels the stored demo snapshot honestly and excludes file data while redacting configuration and logs', () => {
    const data = SCENARIOS.S1()
    data.settings = { ...defaultSettings(), apiKey: 'bundle-api-credential', guiPassword: 'bundle-password-credential' }
    data.folderDefaults = { label: 'Default folder', files: [] }
    data.deviceDefaults = { name: 'Default device' }
    seedFolderFiles(data)
    data.logs = [{ at: '2026-01-02T03:04:05.000Z', lv: '信息', m: 'API credential: bundle-api-credential' }]
    const before = JSON.stringify(data)

    const json = createSupportBundle(data, 'S1', new Date('2026-01-02T03:05:00.000Z'))
    const exported = JSON.parse(json)

    expect(exported).toMatchObject({
      format: 'syncthing-demo-support-bundle',
      demo: true,
      source: 'in-memory-demo-store',
      scenario: 'S1',
      generatedAt: '2026-01-02T03:05:00.000Z',
      collection: { filesystemLogs: false, systemInformation: false, fileContents: false, maxLogEntries: 500 },
      configuration: {
        settings: { apiKey: '[REDACTED]', guiPassword: '[REDACTED]' },
        folderDefaults: { label: 'Default folder' },
        deviceDefaults: { name: 'Default device' },
      },
      logs: [{ at: '2026-01-02T03:04:05.000Z', lv: '信息', m: 'API credential: [REDACTED]' }],
    })
    expect(exported.system.id).toBe(data.id)
    expect(exported.folders[0].id).toBe(data.folders[0].id)
    expect(exported.folders[0]).not.toHaveProperty('files')
    expect(exported.folders[0]).not.toHaveProperty('history')
    expect(exported.configuration.folderDefaults).not.toHaveProperty('files')
    expect(json).not.toContain('bundle-api-credential')
    expect(json).not.toContain('bundle-password-credential')
    expect(JSON.stringify(data)).toBe(before)
  })
})

describe('demo log text export', () => {
  it('keeps only the most recent 500 entries in both export formats', () => {
    const data = SCENARIOS.S1()
    data.settings = defaultSettings()
    data.logs = Array.from({ length: 502 }, (_, index) => ({ at: '2026-01-02T03:04:05.000Z', lv: '信息', m: `stored entry ${index}` }))

    const bundle = JSON.parse(createSupportBundle(data, 'S1'))
    const log = formatLogExport(data.logs, data)

    expect(bundle.logs).toHaveLength(500)
    expect(bundle.logs[0].m).toBe('stored entry 2')
    expect(bundle.logs[499].m).toBe('stored entry 501')
    expect(log).toContain('# Entries: 500 (latest 500 maximum)')
    expect(log).not.toContain('[信息] stored entry 0\n')
    expect(log).not.toContain('[信息] stored entry 1\n')
    expect(log).toContain('[信息] stored entry 2\n')
    expect(log.endsWith('[信息] stored entry 501\n')).toBe(true)
  })

  it('exports the actual stored text with source labeling and credentials removed', () => {
    const logs: LogEntry[] = [{ at: '2026-01-02T03:04:05.000Z', lv: '信息', m: 'apiKey=log-api-credential; a message' }]
    expect(formatLogExport(logs, { settings: { apiKey: 'log-api-credential' } })).toBe(
      '# Syncthing demo log export\n' +
      '# Source: in-memory-demo-store; not filesystem logs\n' +
      '# Entries: 1 (latest 500 maximum)\n' +
      '2026-01-02T03:04:05.000Z [信息] apiKey=[REDACTED]; a message\n',
    )
  })
})

describe('export redaction', () => {
  it.each(['password', 'token'])('redacts labeled credentials before a saved password equal to "%s" can erase the label', (savedPassword) => {
    const snapshot = {
      settings: { guiPassword: savedPassword },
      logs: [`${savedPassword}=external-credential`, `Known credential: ${savedPassword}`],
    }

    expect(redactForExport(snapshot)).toEqual({
      settings: { guiPassword: '[REDACTED]' },
      logs: ['[REDACTED]=[REDACTED]', 'Known credential: [REDACTED]'],
    })
  })

  it('redacts credentials recursively, including defaults and advanced key/value settings, without changing the snapshot', () => {
    const snapshot = {
      settings: { apiKey: 'demo-api-credential', guiPassword: 'demo-gui-credential', deviceName: 'My device' },
      folderDefaults: { encryptionPasswords: { remote: 'demo-folder-credential' } },
      deviceDefaults: { nested: [{ api_key: 'demo-nested-credential', compression: 'always' }] },
      advanced: { groups: [{ kv: [{ k: 'password', v: 'demo-advanced-credential' }, { k: 'address', v: '127.0.0.1' }] }] },
      logs: ['Credentials: demo-api-credential / demo-gui-credential / demo-folder-credential / demo-nested-credential / demo-advanced-credential'],
    }
    const before = JSON.stringify(snapshot)

    expect(redactForExport(snapshot)).toEqual({
      settings: { apiKey: '[REDACTED]', guiPassword: '[REDACTED]', deviceName: 'My device' },
      folderDefaults: { encryptionPasswords: '[REDACTED]' },
      deviceDefaults: { nested: [{ api_key: '[REDACTED]', compression: 'always' }] },
      advanced: { groups: [{ kv: [{ k: 'password', v: '[REDACTED]' }, { k: 'address', v: '127.0.0.1' }] }] },
      logs: ['Credentials: [REDACTED] / [REDACTED] / [REDACTED] / [REDACTED] / [REDACTED]'],
    })
    expect(JSON.stringify(snapshot)).toBe(before)
  })

  it('redacts labeled credentials in log text even when they are not present in settings', () => {
    expect(redactForExport([
      'password="two word credential" api_key=standalone-key; connected',
      'X-API-Key: header-key',
      '{"nested":{"guiPassword":"json-credential","enabled":true}}',
    ])).toEqual([
      'password="[REDACTED]" api_key=[REDACTED]; connected',
      'X-API-Key: [REDACTED]',
      '{"nested":{"guiPassword":"[REDACTED]","enabled":true}}',
    ])
  })
})
