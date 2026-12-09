/* 支持捆绑包：导出当前演示快照，不收集真实系统数据。 */
import { useState } from 'react'
import { isTauri, saveTextExport } from '@/lib/env'
import { createSupportBundle } from '@/lib/export'
import { useAppStore, useIsLive } from '@/store/app'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { toast } from '@/store/ui'

const CONTENTS = [
  '当前演示设置与默认配置（API 密钥和密码已打码）',
  '内存中最近最多 500 条演示日志',
  '演示设备与文件夹状态摘要',
  '已存储的演示版本、运行时间与统计值',
]

export function SupportBundleDialog({ onClose }: { onClose: () => void }) {
  const live = useIsLive()
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const download = async () => {
    if (exporting) return
    setExporting(true)
    setError(null)
    try {
      const { data, scenario } = useAppStore.getState()
      const saved = await saveTextExport('supportBundle', createSupportBundle(data, live ? 'LIVE' : scenario))
      if (!saved) return
      toast(isTauri ? '已保存 support-bundle.json' : '已开始下载 support-bundle.json')
      onClose()
    } catch {
      setError('导出失败。请重试，或检查保存位置是否可写。')
    } finally {
      setExporting(false)
    }
  }

  return (
    <AppDialog title="支持捆绑包" size="sm" onClose={onClose}>
      <DialogBody className="gap-0">
        <div className="flex gap-3">
          <Icon name="info" className="mt-0.5 size-[22px] flex-none text-warn" />
          <div className="flex flex-col gap-2 text-foreground-2">
            <p>{live ? '导出当前服务状态的脱敏 JSON 快照。' : '仅导出当前演示数据的 JSON 快照，不是诊断归档。'}</p>
            <ul className="m-0 flex list-disc flex-col gap-0.5 pl-[1.2em]">
              {(live ? ['已读取的设置与默认配置（密钥及密码打码）', 'REST API 返回的最近最多 500 条日志', '真实设备与文件夹状态摘要', '服务版本、运行时间与统计值'] : CONTENTS).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">不读取真实日志文件、文件系统或操作系统信息，不含文件内容。分享前请检查设备名与路径等信息。</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          关闭
        </Button>
        <Button disabled={exporting} aria-busy={exporting} onClick={() => { void download() }}>
          {exporting ? '正在导出…' : '下载支持捆绑包'}
        </Button>
      </DialogFooter>
    </AppDialog>
  )
}
