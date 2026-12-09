/* 匿名使用报告预览：当前格式与旧格式对比，标出差异行 */
import { useState } from 'react'
import { copyText } from '@/lib/clipboard'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { SimpleSelect } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** 2 = 当前格式（v3），1 = 旧格式（v2） */
type ReportVersion = '2' | '1'

function reportJson(v: ReportVersion): string {
  const cur = v === '2'
  return JSON.stringify(
    {
      uniqueID: cur ? 'a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d' : '9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a',
      version: cur ? 'v2.1.0' : 'v2.0.2',
      longVersion: cur
        ? 'syncthing v2.1.0 "Hafnium Hornet" (go1.23 linux-amd64)'
        : 'syncthing v2.0.2 "Hafnium Hornet" (go1.22 linux-amd64)',
      os: 'linux',
      arch: 'amd64',
      numFolders: cur ? 5 : 4,
      numDevices: cur ? 4 : 3,
      numConnections: 2,
      totFiles: cur ? 48213 : 41200,
      totMiB: 318600,
      memoryUsageMiB: cur ? 96 : 112,
      sha256Perf: 0,
      rescanIntervals: [3600],
      usageReportingSeen: cur ? 3 : 0,
      useRelaying: false,
      useRateLimit: false,
      upgradeAllowedAuto: true,
      urVersion: cur ? 3 : 2,
    },
    null,
    2,
  )
}

function valueOf(text: string, key: string): string | undefined {
  const match = new RegExp('"' + key + '":\\s*([^,\\n]+)').exec(text)
  return match?.[1]?.trim()
}

/** 按行拆开，标出与另一份报告同名字段取值不同的行 */
function diffLines(text: string, other: string): { line: string; changed: boolean }[] {
  return text.split('\n').map((line) => {
    const key = (/^\s*"([^"]+)"/.exec(line) ?? [])[1]
    if (!key) return { line, changed: false }
    const a = valueOf(other, key)
    const b = valueOf(text, key)
    return { line, changed: !!a && !!b && a !== b }
  })
}

const PRE =
  'm-0 max-h-80 overflow-auto rounded-md border border-border bg-surface-2 px-4 py-3 font-mono text-xs leading-[1.6] whitespace-pre-wrap wrap-anywhere'

function ReportPre({ text, other, mark }: { text: string; other: string; mark: boolean }) {
  const rows = diffLines(text, other)
  return (
    <pre className={PRE}>
      {rows.map((row, i) => (
        <span key={i} className={cn(mark && row.changed && 'bg-ok-soft text-ok')}>
          {row.line}
          {i < rows.length - 1 ? '\n' : ''}
        </span>
      ))}
    </pre>
  )
}

export function ReportPreviewDialog({ onClose }: { onClose: () => void }) {
  const [ver, setVer] = useState<ReportVersion>('2')
  const [compare, setCompare] = useState(false)

  return (
    <AppDialog title="匿名使用报告预览" size="lg" onClose={onClose}>
      <DialogBody>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted-foreground">版本</span>
          <SimpleSelect
            value={ver}
            onValueChange={setVer}
            label="报告版本"
            triggerClassName="w-auto min-w-40"
            options={[
              { value: '2', label: '当前格式（v3）' },
              { value: '1', label: '旧格式（v2）' },
            ]}
          />
          <div className="flex items-center gap-3">
            <Checkbox
              id="report-compare"
              checked={compare}
              onCheckedChange={(v) => setCompare(v === true)}
            />
            <Label htmlFor="report-compare" className="text-sm font-normal">
              与旧格式对比差异
            </Label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
          <div className="min-w-0">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">将要发送的内容</div>
            <ReportPre text={reportJson(ver)} other={reportJson(ver === '2' ? '1' : '2')} mark={compare} />
          </div>
          {compare && (
            <div className="min-w-0">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">旧格式</div>
              <ReportPre text={reportJson(ver === '2' ? '1' : '2')} other={reportJson(ver)} mark />
            </div>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          关闭
        </Button>
        <Button onClick={() => copyText(reportJson(ver), '已复制报告内容')}>复制</Button>
      </DialogFooter>
    </AppDialog>
  )
}
