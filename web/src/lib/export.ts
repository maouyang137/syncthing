/* Exports contain only the current demo snapshot, never filesystem data. */
import type { LogEntry, SystemInfo } from './types'

export const MAX_EXPORT_LOGS = 500
export const EXPORT_FILES = {
  logs: { filename: 'syncthing.log', mimeType: 'text/plain;charset=utf-8' },
  supportBundle: { filename: 'support-bundle.json', mimeType: 'application/json;charset=utf-8' },
} as const
export type TextExportKind = keyof typeof EXPORT_FILES

const REDACTED = '[REDACTED]'
const CREDENTIAL_ASSIGNMENT = /([\w.-]*(?:password|passwd|passphrase|api[-_]?key|secret|token|authorization)[\w.-]*["']?\s*[:=]\s*)("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[REDACTED\]|(?:Bearer|Basic)\s+[^\s,;]+|[^\s,;&}\]]+)/gi

function redactCredentialText(text: string): string {
  return text.replace(CREDENTIAL_ASSIGNMENT, (_match, prefix: string, value: string) => {
    const quote = value.startsWith('"') ? '"' : value.startsWith("'") ? "'" : ''
    return `${prefix}${quote}${REDACTED}${quote}`
  })
}

function isCredentialKey(key: string): boolean {
  return /password|passwd|passphrase|apikey|secret|token|authorization/i.test(key.replace(/[^a-z0-9]/gi, ''))
}

function hasCredentialName(value: Record<string, unknown>): boolean {
  return ['k', 'key', 'name'].some((key) => typeof value[key] === 'string' && isCredentialKey(value[key]))
}

/** Copy a JSON-like snapshot, redacting credential fields and their occurrences in other strings. */
export function redactForExport(value: unknown, credentialSource: unknown = value): unknown {
  const credentials = new Set<string>()
  const collect = (entry: unknown, sensitive = false): void => {
    if (typeof entry === 'string') {
      if (sensitive && entry) credentials.add(entry)
    } else if (Array.isArray(entry)) {
      entry.forEach((item) => collect(item, sensitive))
    } else if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>
      const named = hasCredentialName(record)
      for (const [key, item] of Object.entries(record)) {
        collect(item, sensitive || isCredentialKey(key) || (named && (key === 'v' || key === 'value')))
      }
    }
  }
  collect(credentialSource)
  const secrets = [...credentials].sort((a, b) => b.length - a.length)
  const secretPattern = secrets.length
    ? new RegExp(secrets.map((secret) => secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
    : null
  const redact = (entry: unknown): unknown => {
    if (typeof entry === 'string') {
      // Preserve credential labels until their values are masked, even when a
      // saved secret is itself a label such as "password" or "token".
      const text = redactCredentialText(entry)
      return secretPattern ? text.replace(secretPattern, REDACTED) : text
    }
    if (Array.isArray(entry)) return entry.map(redact)
    if (!entry || typeof entry !== 'object') return entry
    const record = entry as Record<string, unknown>
    const named = hasCredentialName(record)
    return Object.fromEntries(Object.entries(record).map(([key, item]) => [
      key,
      isCredentialKey(key) || (named && (key === 'v' || key === 'value')) ? REDACTED : redact(item),
    ]))
  }
  return redact(value)
}

// Defaults are stored snapshots too. Exclude inventories/content even if a
// future default snapshot happens to carry these runtime-only fields.
const FILE_DATA_KEYS = new Set([
  'content', 'contents', 'filecontent', 'filecontents', 'filedata', 'files',
  'history', 'needed', 'faileditems', 'localadditions', 'unexpecteditems',
])

function withoutFileData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutFileData)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !FILE_DATA_KEYS.has(key.replace(/[^a-z0-9]/gi, '').toLowerCase()))
    .map(([key, item]) => [key, withoutFileData(item)]))
}

/** Plain text from the current demo logs, capped independently of the UI filter. */
export function formatLogExport(logs: readonly LogEntry[], credentialSource: unknown = logs): string {
  const live = !!credentialSource && typeof credentialSource === 'object' && 'source' in credentialSource && credentialSource.source === 'syncthing-rest'
  const recent = logs.slice(-MAX_EXPORT_LOGS)
  const lines = recent.map(({ at, lv, m }) => `${at} [${lv}] ${m}`).join('\n')
  return [
    live ? '# Syncthing log export' : '# Syncthing demo log export',
    live ? '# Source: Syncthing REST API /rest/system/log' : '# Source: in-memory-demo-store; not filesystem logs',
    `# Entries: ${recent.length} (latest ${MAX_EXPORT_LOGS} maximum)`,
    ...(recent.length ? [redactForExport(lines, credentialSource) as string] : []),
    '',
  ].join('\n')
}

/** A JSON document, not an archive: only explicitly selected demo state is included. */
export function createSupportBundle(data: SystemInfo, scenario: string, generatedAt = new Date()): string {
  const snapshot = {
    configuration: withoutFileData({
      settings: data.settings,
      folderDefaults: data.folderDefaults,
      deviceDefaults: data.deviceDefaults,
      advanced: data.adv,
    }),
    system: {
      id: data.id,
      name: data.name,
      version: data.version,
      codename: data.codename,
      buildDate: data.buildDate,
      uptime: data.uptime,
      localFiles: data.localFiles,
      localDirs: data.localDirs,
      localBytes: data.localBytes,
      downRate: data.downRate,
      upRate: data.upRate,
    },
    devices: data.devices.map((device) => ({
      id: device.id,
      name: device.name,
      kind: device.kind,
      state: device.state,
      paused: device.paused,
      version: device.version,
      connType: device.connType,
      completion: device.completion,
      progress: device.progress,
      folders: device.folders,
    })),
    folders: data.folders.map((folder) => ({
      id: folder.id,
      label: folder.label,
      path: folder.path,
      type: folder.type,
      state: folder.state,
      paused: folder.paused,
      progress: folder.progress,
      devices: folder.devices,
      global: folder.global,
      local: folder.local,
      need: folder.need,
      failed: folder.failed,
      lastScan: folder.lastScan,
    })),
    logs: data.logs.slice(-MAX_EXPORT_LOGS).map(({ at, lv, m }) => ({ at, lv, m })),
  }
  return JSON.stringify({
    format: data.source ? 'syncthing-support-snapshot' : 'syncthing-demo-support-bundle',
    schemaVersion: 1,
    demo: !data.source,
    source: data.source || 'in-memory-demo-store',
    scenario,
    generatedAt: generatedAt.toISOString(),
    collection: { filesystemLogs: false, systemInformation: false, fileContents: false, maxLogEntries: MAX_EXPORT_LOGS },
    ...redactForExport(snapshot, data) as Record<string, unknown>,
  }, null, 2) + '\n'
}
