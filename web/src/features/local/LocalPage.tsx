/* 本机页：本机设备卡 + 文件夹列表；进入某个文件夹后，同一页里换成二级视图 */
import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAppStore, useFolder, useSystem } from '@/store/app'
import { closeDrawer, getUi, setUi } from '@/store/ui'
import { FolderList } from '@/features/local/FolderList'
import { FirstSyncPanel } from '@/features/local/FirstSyncPanel'
import { firstSyncState } from '@/features/local/firstSync'
import { SelfDeviceCard } from '@/features/local/SelfDeviceCard'
import { FolderInsideView } from '@/features/folder-inside/FolderInsideView'

/** 离开二级视图时的列表滚动位置与打开它的那一行，回到列表后恢复 */
let listReturn: { top: number; id: string } | null = null

const scroller = () => document.querySelector<HTMLElement>('main.main-area')

export function LocalPage() {
  const { folderId } = useParams()
  return <section className="section">{folderId ? <LocalInside folderId={folderId} /> : <LocalList />}</section>
}

function LocalList() {
  const s = useSystem()
  const loading = useAppStore((st) => st.loading) === 'list'
  const guide = loading ? null : firstSyncState(s)
  const hideOverview = guide?.hideOverview ?? false
  const mode = guide?.mode
  const prevMode = useRef(mode)

  // 回到列表：恢复离开前的滚动位置，焦点还给当初打开它的那一行
  useEffect(() => {
    const back = listReturn
    listReturn = null
    if (!back) return
    const main = scroller()
    if (!main) return
    main.scrollTop = back.top
    const opener = document.querySelector<HTMLElement>(
      `#folder-results [data-id="${back.id}"], #devcard [data-act="open-folder"][data-id="${back.id}"]`,
    )
    ;(opener ?? main).focus({ preventScroll: true })
  }, [])

  // 引导切换到下一步后，焦点跟着落到新的主动作上
  useEffect(() => {
    if (prevMode.current === mode) return
    prevMode.current = mode
    ;(document.querySelector<HTMLElement>('[data-first-sync-primary]') ?? scroller())?.focus({ preventScroll: true })
  }, [mode])

  return (
    <>
      {guide && <FirstSyncPanel info={guide} />}
      {!hideOverview && (
        <div id="devcard">
          <SelfDeviceCard />
        </div>
      )}
      {!hideOverview && <FolderList />}
    </>
  )
}

function LocalInside({ folderId }: { folderId: string }) {
  const navigate = useNavigate()
  const folder = useFolder(folderId)

  // 文件夹被移除后回列表
  useEffect(() => {
    if (!folder) navigate('/', { replace: true })
  }, [folder, navigate])

  // 只在「返回列表」时记住滚动位置（去别的页面不算）
  useEffect(() => {
    return () => {
      closeDrawer()
      if (getUi().notificationsOpen) setUi({ notificationsOpen: false })
      if (window.location.hash !== '#/') return
      listReturn = { top: scroller()?.scrollTop ?? 0, id: folderId }
    }
  }, [folderId])

  if (!folder) return null
  return <FolderInsideView folderId={folderId} />
}
