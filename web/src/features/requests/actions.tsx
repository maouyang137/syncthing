/* 待处理请求：设备想连接、设备想共享文件夹 */
import { deviceName, getData, isLive, mutate } from '@/store/app'
import { unavailable } from '@/services/runtime'
import { confirm, pushDialog, toast } from '@/store/ui'
import type { PendingRequest } from '@/lib/types'

function removeRequest(id: string, after?: () => void) {
  mutate((st) => {
    st.data.requests = st.data.requests.filter((x) => x.id !== id)
  })
  after?.()
}

/** 打开「添加设备」确认框 */
export function acceptDeviceRequest(r: PendingRequest) {
  pushDialog({ kind: 'accept-device', requestId: r.id })
}

/** 打开「添加文件夹」确认框（选本地路径） */
export function acceptFolderRequest(r: PendingRequest) {
  pushDialog({ kind: 'accept-folder', requestId: r.id })
}

/** 本机已有相同 ID 的文件夹：直接共享给它 */
export function shareExistingFolder(r: PendingRequest) {
  if (isLive()) { unavailable('接受共享请求'); return }
  const existing = getData().folders.find((x) => x.id === r.folderId)
  confirm({
    title: '共享已有文件夹',
    body: (
      <p>
        本机已有文件夹 ID 为 <span className="mono">{r.folderId}</span> 的文件夹「{existing?.label || r.folderId}」。
      </p>
    ),
    list: [`将把这个文件夹共享给 ${r.deviceName || deviceName(r.deviceId)}`, '两边的文件会开始合并同步'],
    okText: '共享',
    onOk: () => {
      removeRequest(r.id)
      mutate((st) => {
        const f = st.data.folders.find((x) => x.id === r.folderId)
        if (f && !f.devices.includes(r.deviceId)) {
          f.devices.push(r.deviceId)
          f.state = 'preparing'
        }
      })
      setTimeout(() => {
        mutate((st) => {
          const f = st.data.folders.find((x) => x.id === r.folderId)
          if (f && f.state === 'preparing') f.state = 'synced'
        })
      }, 1800)
      toast('已共享给' + (r.deviceName || deviceName(r.deviceId)))
    },
  })
}

export function ignoreRequest(r: PendingRequest) {
  if (isLive()) { unavailable('忽略请求'); return }
  const isDevice = r.kind === 'device'
  confirm({
    title: '永久忽略',
    danger: true,
    body: <p>永久忽略后，{isDevice ? '这台设备' : '这个共享请求'}不再出现在这里。</p>,
    list: [`可在「设置 → 忽略的${isDevice ? '设备' : '文件夹'}」取消`],
    okText: '永久忽略',
    onOk: () => {
      removeRequest(r.id)
      mutate((st) => {
        const at = new Date().toISOString()
        if (isDevice) {
          st.data.ignored.devices.push({
            at,
            id: r.deviceId,
            name: r.name || r.deviceId.split('-')[0],
            source: '待处理请求',
          })
        } else if (r.folderId) {
          st.data.ignored.folders.push({
            at,
            id: r.folderId,
            label: r.folderLabel,
            from: r.deviceId,
            source: '待处理请求',
          })
        }
      })
      toast('已永久忽略，可在设置中取消')
    },
  })
}

export function dismissRequest(r: PendingRequest) {
  if (isLive()) { unavailable('暂不处理请求'); return }
  removeRequest(r.id, () => toast('已暂不处理，稍后会再次提醒'))
}
