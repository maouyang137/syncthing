/* 远程设备页：设备列表（/devices）与设备二级视图（/device/:deviceId）共用一个组件 */
import { useEffect, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore, useDevice, useIsLive, useSystem } from '@/store/app'
import { pushDialog } from '@/store/ui'
import { FIRST_SYNC_BUTTON, dismissFirstSync, firstSyncState, type FirstSyncInfo } from '@/features/local/firstSync'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { DevicesList } from './DevicesList'
import { addDevice } from './actions'
import { DeviceInside } from './DeviceInside'

/** 列表滚动位置持续记录；从二级视图退出时把焦点还给打开它的那一行 */
let listTop = 0
let returnFocusId: string | null = null

const scroller = () => document.querySelector<HTMLElement>('main.main-area')

export function DevicesPage() {
  const { deviceId } = useParams()
  return <section className="section">{deviceId ? <DeviceEntry deviceId={deviceId} /> : <DevicesListView />}</section>
}

/* ---------------- 设备列表 ---------------- */

function DevicesListView() {
  const s = useSystem()
  const loading = useAppStore((st) => st.loading) === 'list'
  const guide = loading ? null : firstSyncState(s, true)
  const hasDevices = s.devices.length > 0

  // 回到列表：恢复离开前的滚动位置；从二级视图退出时焦点还给当初打开它的那一行
  useEffect(() => {
    const main = scroller()
    if (main) main.scrollTop = listTop
    const focusId = returnFocusId
    returnFocusId = null
    if (focusId && main) {
      const opener =
        main.querySelector<HTMLElement>(`[data-drow][data-id="${CSS.escape(focusId)}"] .device-identity`) ??
        main
      opener.focus({ preventScroll: true })
    }
    if (!main) return
    const onScroll = () => {
      listTop = main.scrollTop
    }
    main.addEventListener('scroll', onScroll)
    return () => main.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      {!hasDevices && <DevicesEmpty />}
      {guide && <DeviceFirstSyncPanel info={guide} />}
      {hasDevices && <DevicesList />}
    </>
  )
}

/** 一台远程设备都没有时的空状态 */
function DevicesEmpty() {
  const s = useSystem()
  const live = useIsLive()
  const { canWrite } = useServiceAccess()
  return (
    <section
      data-center-main
      aria-labelledby="device-empty-title"
      className="devices-empty flex min-h-[min(40vh,320px)] flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface px-4 py-8 text-center text-muted-foreground"
    >
      <span className="flex size-12 items-center justify-center rounded-lg bg-surface-3 text-foreground-2">
        <Icon name="devices" className="size-6" />
      </span>
      <h2 id="device-empty-title" className="text-foreground">
        {live ? '暂无对端设备' : '暂无远程设备'}
      </h2>
      <p className="max-w-[48ch] text-foreground-2">{live ? '用对方的设备 ID 添加同步伙伴；对方也需要添加当前实例。' : '用对方的设备 ID 添加；对方也需要添加本机。'}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button className={FIRST_SYNC_BUTTON} disabled={!canWrite} onClick={() => addDevice(!!s.firstSync && s.devices.length === 0)}>
          {/* 原型 .device-empty .btn .od-icon 固定 16px */}
          <Icon name="plus" className="size-4" />
          {live ? '添加对端设备' : '添加远程设备'}
        </Button>
        <Button variant="secondary" className={FIRST_SYNC_BUTTON} onClick={() => pushDialog({ kind: 'show-id' })}>
          {live ? '显示实例 ID' : '显示本机 ID'}
        </Button>
      </div>
    </section>
  )
}

/** 设备页顶部的首次同步引导：只显示当前要做的那一步（共享已配置 / 下一步） */
function DeviceFirstSyncPanel({ info }: { info: FirstSyncInfo }) {
  const shared = info.shared
  const folder = info.folder

  let title: string
  let note: ReactNode
  let aside: ReactNode
  if (info.mode === 'complete' && shared) {
    title = '共享已配置'
    note = `请在对方设备的「通知」中接受「${shared.label || shared.id}」的共享。`
    aside = (
      <Button variant="ghost" className={FIRST_SYNC_BUTTON} onClick={() => dismissFirstSync(true)}>
        完成
      </Button>
    )
  } else if (info.mode === 'resume') {
    title = '首次同步'
    note = ''
    aside = (
      <Button variant="secondary" className={FIRST_SYNC_BUTTON} onClick={() => dismissFirstSync(false)}>
        继续设置
      </Button>
    )
  } else {
    title = '下一步：共享文件夹'
    note = folder ? `为「${folder.label || folder.id}」选择共享设备。` : '选择本地文件夹，并勾选要共享的设备。'
    aside = (
      <Button
        className={FIRST_SYNC_BUTTON}
        onClick={() => pushDialog({ kind: 'folder-form', folderId: folder?.id ?? null, options: { firstSync: true } })}
      >
        {folder ? '共享已有文件夹' : '添加并共享文件夹'}
      </Button>
    )
  }

  return (
    <section
      aria-labelledby="device-first-sync-title"
      data-mode={info.mode}
      className="card grid min-w-0 grid-cols-1 gap-5 px-5 py-4 max-md:gap-4 max-md:p-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="grid min-w-0 gap-1 wrap-anywhere">
          <h2 id="device-first-sync-title" className="text-base">
            {title}
          </h2>
          {note && <p className="max-w-[56ch] leading-[1.55] text-foreground-2">{note}</p>}
        </div>
        {aside}
      </header>
    </section>
  )
}

/* ---------------- 设备二级视图 ---------------- */

function DeviceEntry({ deviceId }: { deviceId: string }) {
  const navigate = useNavigate()
  const device = useDevice(deviceId)

  // 设备被移除后回列表
  useEffect(() => {
    if (!device) navigate('/devices', { replace: true })
  }, [device, navigate])

  // 只在「返回列表」时记下要恢复焦点的行（去别的页面不算）
  useEffect(() => {
    const id = deviceId
    return () => {
      returnFocusId = window.location.hash === '#/devices' ? id : null
    }
  }, [deviceId])

  if (!device) return null
  return <DeviceInside device={device} />
}
