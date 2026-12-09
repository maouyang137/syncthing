/* FNV-1a 32 位散列：identicon、设备色调、文件清单的确定性种子都依赖它 */
export function hashCode(s: string): number {
  let h = 2166136261 | 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 设备 ID 是否合法：52 或 56 位大写字母数字（不含 0、1、O、L），可带短横线 */
export function isValidDeviceId(v: string): boolean {
  const c = v.replace(/-/g, '').toUpperCase()
  return /^[A-Z2-7]{52}$/.test(c) || /^[A-Z2-7]{56}$/.test(c)
}

/** 规范化设备 ID：每 7 位一组，用短横线分隔 */
export function normalizeDeviceId(v: string): string {
  const c = v.replace(/-/g, '').toUpperCase()
  return c.replace(/(.{7})/g, '$1-').replace(/-$/, '')
}
