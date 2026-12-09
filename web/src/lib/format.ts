/* 格式化：字节、速率、运行时间、相对时间。文案与原型一致。 */

export const MY_DEVICE_ID = 'P56IOI7-MZJNU2Y-IQGDREY-DM2MGTI-MGL3BXN-PQ6W5BM-TBBZ4TJ-XZWICQ2'

/** 速率单位：二进制（KiB/s）或公制（Mbps），点击速率可切换 */
export type RateUnit = 'binary' | 'metric'

export function shortId(id?: string | null): string {
  return (id ?? '').split('-')[0] ?? ''
}

export function fmtBytes(b: number | null | undefined): string {
  if (b == null) return '—'
  const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let i = 0
  let v = b
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024
    i++
  }
  return (i === 0 ? v : v.toFixed(v >= 100 ? 0 : 1)) + ' ' + u[i]
}

export function fmtRateNum(kib: number | null | undefined, unit: RateUnit): string {
  if (kib == null) return '—'
  if (unit === 'metric') {
    const m = (kib * 1024 * 8) / 1e6
    return m >= 100 ? m.toFixed(0) : m.toFixed(1)
  }
  return kib >= 1024 ? (kib / 1024).toFixed(1) : kib.toFixed(kib >= 100 ? 0 : 1)
}

export function fmtRateUnit(kib: number, unit: RateUnit): string {
  return unit === 'metric' ? 'Mbps' : kib >= 1024 ? 'MiB/s' : 'KiB/s'
}

export function fmtRate(kib: number | null | undefined, unit: RateUnit): string {
  if (kib == null) return '—'
  return fmtRateNum(kib, unit) + ' ' + fmtRateUnit(kib, unit)
}

export function fmtUptime(s: number): string {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d} 天 ${h} 小时`
  if (h) return `${h} 小时 ${m} 分`
  return `${m} 分`
}

export function fmtCount(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'k'
  return String(n)
}

export function fmtTime(iso?: string | null): string {
  if (!iso) return '从未'
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.round(diff / 60000)
  if (m < 1) return '刚刚'
  if (m < 60) return m + ' 分钟前'
  const h = Math.round(m / 60)
  if (h < 24) return h + ' 小时前'
  const d = Math.round(h / 24)
  if (d < 30) return d + ' 天前'
  const mo = Math.round(d / 30)
  if (mo < 12) return mo + ' 个月前'
  return Math.round(mo / 12) + ' 年前'
}

/** 当前时间往前推若干小时的 ISO 时间 */
export function ago(hours: number): string {
  return new Date(Date.now() - hours * 3600e3).toISOString()
}

export function agoD(days: number): string {
  return ago(days * 24)
}
