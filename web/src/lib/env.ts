/* 运行环境适配：浏览器（开发预览）与 Tauri 桌面窗口的行为差异都收在这里 */
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { openUrl } from '@tauri-apps/plugin-opener'
import { EXPORT_FILES, type TextExportKind } from './export'

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/** 用系统默认浏览器打开外部链接；浏览器预览时用新标签页 */
export async function openExternal(url: string): Promise<void> {
  if (isTauri) {
    await openUrl(url)
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

/** 选择文件夹路径。Tauri 下是原生目录对话框；浏览器预览没有原生对话框，返回 null */
export async function pickDirectory(title: string): Promise<string | null> {
  if (!isTauri) return null
  const picked = await open({ directory: true, multiple: false, title })
  return typeof picked === 'string' ? picked : null
}

/** Native false means cancellation; browser true means a Blob download was requested, not confirmed saved. */
export async function saveTextExport(kind: TextExportKind, content: string): Promise<boolean> {
  if (isTauri) {
    // Rust owns both the dialog and write: no arbitrary path can be passed over IPC.
    return invoke<boolean>('save_text_export', { kind, content })
  }
  const { filename, mimeType } = EXPORT_FILES[kind]
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = filename
    link.hidden = true
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    // Do not revoke before the browser has consumed the click's download URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return true
}
