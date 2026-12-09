export interface Connection {
  url: string
  apiKey: string
  managed?: boolean
  instanceId?: string
}

export function normalizeUrl(value: string): string {
  const url = new URL(value.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('服务地址应为 HTTP 或 HTTPS 地址，不能包含账号、查询参数或片段')
  }
  return url.href.replace(/\/+$/, '')
}
