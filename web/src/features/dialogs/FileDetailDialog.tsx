/* ---------------------------------------------------------------------------
 * 文件详情：路径、大小、修改时间、最后修改者、共享状态与共享给。
 * 对应原型的 openFileDetail：就是确认框的壳（图标 + 左侧说明列表，「取消」+「关闭」）。
 * -------------------------------------------------------------------------- */
import { deviceName, useFolder } from '@/store/app'
import { MY_DEVICE_ID, fmtBytes, fmtTime } from '@/lib/format'
import { Dl } from '@/components/shared/primitives'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'

export function FileDetailDialog({ folderId, path, onClose }: { folderId: string; path: string; onClose: () => void }) {
  const f = useFolder(folderId)
  const x = f?.files?.find((e) => e.path === path)
  if (!x) return null
  const missing = (x.missingOn ?? []).filter((id) => id && id !== MY_DEVICE_ID)
  return (
    <ConfirmDialog
      onClose={onClose}
      opts={{
        title: x.path.split('/').pop(),
        okText: '关闭',
        onOk: onClose,
        body: (
          <Dl
            className="m-0"
            labelWidth={120}
            items={[
              ['路径', <span key="path" className="mono">{x.path}</span>],
              ['大小', fmtBytes(x.size)],
              ['修改时间', fmtTime(x.at)],
              ['最后修改者', x.by],
              [
                '共享状态',
                missing.length ? (
                  <span key="miss" className="text-warn">
                    {deviceName(missing[0])}还没有
                  </span>
                ) : (
                  '所有设备都有'
                ),
              ],
              ['共享给', x.devices.map(deviceName).join('、') || '—'],
            ]}
          />
        ),
      }}
    />
  )
}
