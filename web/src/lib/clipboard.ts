import { toast } from '@/store/ui'

/** 复制到剪贴板并提示；剪贴板 API 不可用时退回 execCommand */
export async function copyText(text: string, message?: string): Promise<void> {
  const done = () => toast(message ?? '已复制到剪贴板')
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      done()
      return
    }
  } catch {
    // 继续尝试退回方案
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  try {
    document.execCommand('copy')
  } catch {
    // 忽略：某些环境禁用了 execCommand
  }
  ta.remove()
  done()
}
