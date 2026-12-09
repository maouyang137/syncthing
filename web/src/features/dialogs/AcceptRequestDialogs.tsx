/* 接受待处理请求：添加设备、添加文件夹 */
import { useRef, useState } from 'react'
import { deviceName, mutate, useSystem, type AppState } from '@/store/app'
import { deviceBase, folderBase } from '@/data/demo'
import { toast } from '@/store/ui'
import { MY_DEVICE_ID } from '@/lib/format'
import { isTauri, pickDirectory } from '@/lib/env'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { Notice } from '@/components/shared/primitives'
import { Field } from '@/components/shared/layout'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { simulateFirstSync } from '@/features/folders/actions'
import { revealFolderInList } from '@/features/folders/sort'

function removeRequest(st: AppState, id: string) {
  st.data.requests = st.data.requests.filter((x) => x.id !== id)
}

export function AcceptDeviceDialog({
  requestId,
  onClose,
}: {
  requestId: string
  onClose: () => void
}) {
  const r = useSystem().requests.find((x) => x.id === requestId)
  const [name, setName] = useState(r?.name ?? '')
  const inputRef = useRef<HTMLInputElement>(null)
  if (!r) return null
  return (
    <AppDialog title="添加设备" size="sm" onClose={onClose} initialFocusRef={inputRef}>
      <DialogBody>
        <Notice>
          <Icon name="devices" />
          <span>
            <b>{r.name || '未命名设备'}</b> 想要连接。
            <br />
            <span className="font-mono text-xs">{r.deviceId}</span>
            {r.address && (
              <>
                <br />
                {r.address}
              </>
            )}
          </span>
        </Notice>
        <Field label="设备名" htmlFor="req-dev-name">
          <Input
            ref={inputRef}
            id="req-dev-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          取消
        </Button>
        <Button
          onClick={() => {
            const finalName = name.trim() || r.name || r.deviceId.split('-')[0]
            onClose()
            mutate((st) => {
              removeRequest(st, r.id)
              st.data.devices.push(
                deviceBase({
                  id: r.deviceId,
                  name: finalName,
                  state: 'connectedSynced',
                  connType: 'tcp-lan',
                  address: r.address || '',
                  seen: new Date().toISOString(),
                  folders: [],
                  group: '家人',
                }),
              )
            })
            toast(`已添加「${finalName}」`)
          }}
        >
          保存
        </Button>
      </DialogFooter>
    </AppDialog>
  )
}

export function AcceptFolderDialog({
  requestId,
  onClose,
}: {
  requestId: string
  onClose: () => void
}) {
  const r = useSystem().requests.find((x) => x.id === requestId)
  const [label, setLabel] = useState(r?.folderLabel ?? '')
  const [path, setPath] = useState(r ? '~/Syncthing/' + (r.folderLabel || r.folderId) : '')
  const pathRef = useRef<HTMLInputElement>(null)
  if (!r || !r.folderId) return null
  const invalid = !path.trim()
  const other = r.deviceName || deviceName(r.deviceId)
  return (
    <AppDialog title="添加文件夹" size="sm" onClose={onClose} initialFocusRef={pathRef}>
      <DialogBody>
        <Notice>
          <Icon name="folder" />
          <span>
            <b>{other}</b> 想要共享文件夹 <b>{r.folderLabel || r.folderId}</b>。
            <br />
            <span className="font-mono text-xs">{r.folderId}</span>
          </span>
        </Notice>
        <Field label="文件夹标签" htmlFor="req-f-label" help="只在本机显示的名字。">
          <Input id="req-f-label" value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Field
          label={
            <>
              文件夹路径 <span className="text-destructive">*</span>
            </>
          }
          htmlFor="req-f-path"
          error={invalid ? '文件夹路径不能为空' : undefined}
          help="本机上存放该文件夹的目录。"
        >
          <div className="flex gap-2">
            <Input
              ref={pathRef}
              id="req-f-path"
              className="font-mono text-[13px]"
              aria-invalid={invalid || undefined}
              value={path}
              onChange={(e) => setPath(e.target.value)}
            />
            {isTauri && (
              <Button
                variant="secondary"
                onClick={async () => {
                  const picked = await pickDirectory('选择文件夹路径')
                  if (picked) setPath(picked)
                }}
              >
                选择…
              </Button>
            )}
          </div>
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          取消
        </Button>
        <Button
          disabled={invalid}
          onClick={() => {
            const p = path.trim()
            if (!p) return
            const folderId = r.folderId!
            const finalLabel = label.trim() || r.folderLabel || folderId
            onClose()
            mutate((st) => {
              removeRequest(st, r.id)
              st.data.folders.push(
                folderBase({
                  id: folderId,
                  label: finalLabel,
                  path: p,
                  devices: [MY_DEVICE_ID, r.deviceId],
                  state: 'starting',
                  progress: 0,
                  lastScan: new Date().toISOString(),
                  group: '家人',
                }),
              )
              const d = st.data.devices.find((x) => x.id === r.deviceId)
              if (d && !d.folders.includes(folderId)) d.folders.push(folderId)
            })
            simulateFirstSync(folderId)
            revealFolderInList(folderId)
            toast('已添加文件夹，开始同步')
          }}
        >
          保存
        </Button>
      </DialogFooter>
    </AppDialog>
  )
}
