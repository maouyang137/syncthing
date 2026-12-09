import { normalizeUrl, type Connection } from './connection'
import { ManagementError, managementRequest } from './management'

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export class SyncthingApi {
  readonly connection: Connection
  constructor(connection: Connection) {
    this.connection = { url: normalizeUrl(connection.url), apiKey: connection.apiKey.trim(), managed: connection.managed, instanceId: connection.instanceId }
    if ((!this.connection.apiKey && !connection.managed) || /[\r\n]/.test(this.connection.apiKey)) throw new Error('请输入有效的 API Key')
  }

  async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    if (!/^\/rest\/[a-z]/.test(path) || path.includes('..') || path.includes('\\') || path.includes('#')) {
      throw new Error('无效的 Syncthing API 路径')
    }
    let status: number
    let text: string
    let usingDevProxy = false
    try {
      if (this.connection.managed) {
        const response = await managementRequest<{ status: number; body: string }>('/service/request', 'POST', { path, method, body, instanceId: this.connection.instanceId })
        status = response.status
        text = response.body
      } else {
        const target = import.meta.env.SYNCTHING_URL
        usingDevProxy = import.meta.env.DEV && !!target && normalizeUrl(target) === this.connection.url
        const base = usingDevProxy ? '/syncthing-api' : this.connection.url
        const response = await fetch(base + path, {
          method,
          headers: { 'X-API-Key': this.connection.apiKey, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(12000),
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
        })
        status = response.status
        text = await response.text()
      }
    } catch (error) {
      if (error instanceof ManagementError) throw new ApiError(error.message, error.status)
      throw new ApiError('无法连接 Syncthing。请检查服务地址、服务是否启动及 HTTPS 证书；浏览器开发预览请检查代理配置。')
    }
    if (usingDevProxy && status === 502) {
      throw new ApiError(`开发预览无法连接 Syncthing（502）。请先启动 Syncthing，再确认 ${this.connection.url} 能打开管理界面。`, status)
    }
    if (status < 200 || status >= 300) {
      const detail = (this.connection.apiKey ? text.replaceAll(this.connection.apiKey, '[REDACTED]') : text).slice(0, 240)
      throw new ApiError(status === 401 || status === 403
        ? '认证失败，请检查 API Key 是否正确'
        : `Syncthing 请求失败（${status}）${detail ? '：' + detail : ''}`, status)
    }
    if (!text.trim()) return undefined as T
    try { return JSON.parse(text) as T } catch { throw new ApiError('服务返回了无效的 JSON，请检查地址是否指向 Syncthing 管理服务') }
  }

  get<T>(path: string) { return this.request<T>(path) }
  post<T = void>(path: string, body?: unknown) { return this.request<T>(path, 'POST', body) }
  patch<T = void>(path: string, body: unknown) { return this.request<T>(path, 'PATCH', body) }
  delete(path: string) { return this.request<void>(path, 'DELETE') }
}

export const folderQuery = (id: string) => '?folder=' + encodeURIComponent(id)
