import { invoke } from '@tauri-apps/api/core'
import { isTauri } from '@/lib/env'

export interface Connection {
  url: string
  apiKey: string
}

const ADDRESS_KEY = 'syncthing.connection.url'
const SESSION_KEY = 'syncthing.connection.session'
export const DEFAULT_URL = 'http://127.0.0.1:8384'

export function normalizeUrl(value: string): string {
  const url = new URL(value.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('服务地址应为 HTTP 或 HTTPS 地址，不能包含账号、查询参数或片段')
  }
  return url.href.replace(/\/+$/, '')
}

export function savedAddress(): string {
  return localStorage.getItem(ADDRESS_KEY) || import.meta.env.SYNCTHING_URL || DEFAULT_URL
}

export async function loadConnection(): Promise<Connection | null> {
  if (isTauri) return invoke<Connection | null>('load_connection')
  const saved = sessionStorage.getItem(SESSION_KEY)
  if (!saved) return null
  try {
    const parsed = JSON.parse(saved)
    if (typeof parsed.url !== 'string' || typeof parsed.apiKey !== 'string' || !parsed.apiKey) return null
    return { url: normalizeUrl(parsed.url), apiKey: parsed.apiKey }
  } catch {
    sessionStorage.removeItem(SESSION_KEY)
    return null
  }
}

export async function saveConnection(connection: Connection, remember: boolean): Promise<void> {
  if (isTauri) {
    await invoke('save_connection', { connection: remember ? connection : null })
  } else {
    // 浏览器的持久存储只记录地址，密钥仅在当前标签页会话中保留。
    if (remember) sessionStorage.setItem(SESSION_KEY, JSON.stringify(connection))
    else sessionStorage.removeItem(SESSION_KEY)
  }
  localStorage.setItem(ADDRESS_KEY, connection.url)
}

export async function forgetConnection(): Promise<void> {
  if (isTauri) await invoke('save_connection', { connection: null })
  sessionStorage.removeItem(SESSION_KEY)
}
