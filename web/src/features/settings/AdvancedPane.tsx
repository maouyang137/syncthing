/* 设置 · 高级配置：警告条 + 分组折叠的键值编辑，改动 150ms 防抖保存（原型 renderAdvancedPane） */
import { useEffect, type ReactNode } from 'react'
import { getData, mutate, useSystem } from '@/store/app'
import { buildAdv, setAdvValue } from './actions'
import { Input } from '@/components/ui/input'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Icon } from '@/components/shared/icons'
import { ExternalLink } from '@/components/shared/ExternalLink'

const ADV_DOC = 'https://docs.syncthing.net/users/config.html'

/** 分组折叠（原型 details.acc）。flex-none：面板高度固定，折叠区不能被压缩 */
function Acc({
  title,
  count,
  defaultOpen,
  children,
}: {
  title: string
  count: number
  defaultOpen?: boolean
  children: ReactNode
}) {
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className="flex-none overflow-hidden rounded-md border border-border bg-surface"
    >
      <CollapsibleTrigger className="group flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold outline-none">
        <Icon
          name="chev"
          strokeWidth={2}
          className="size-4 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90"
        />
        {title}
        <span className="ml-auto text-xs font-normal text-muted-foreground">{count} 项</span>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-2 border-t border-border-soft px-4 pt-3 pb-4">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

export function AdvancedPane() {
  const adv = useSystem().adv

  // 首次进入时生成高级配置（原型 renderAdvancedPane 的 if (!s.adv) s.adv = buildAdv()）
  useEffect(() => {
    if (!getData().adv) {
      mutate((st) => {
        st.data.adv = buildAdv(st.data)
      })
    }
  }, [])

  if (!adv) return null

  return (
    <>
      <div
        role="alert"
        className="mb-7 flex flex-none gap-3 rounded-md border border-destructive bg-destructive-soft px-5 py-4 text-destructive"
      >
        <Icon name="alert" className="mt-0.5 size-5 shrink-0" />
        <div>
          <b className="mb-0.5 block">警告：错误的值可能导致同步停止、数据丢失或无法启动。</b>
          <span className="text-[13px] text-foreground-2">
            除非你清楚这个选项的含义，否则请回到其它分类修改。每个键都附有官方文档链接。
          </span>
        </div>
      </div>
      {adv.groups.map((g) => (
        <Acc key={g.id} title={g.title} count={g.kv.length} defaultOpen={g.id === 'gui' || g.id === 'options'}>
          {g.kv.map((item) => (
            <div
              key={item.k}
              className="grid grid-cols-[240px_minmax(0,1fr)_auto] items-center gap-4 min-h-9 max-md:grid-cols-1 max-md:gap-1"
            >
              <span className="font-mono text-xs wrap-anywhere text-foreground-2">{item.k}</span>
              <Input
                value={item.v}
                aria-label={item.k}
                className="h-8 font-mono text-xs"
                onChange={(e) => setAdvValue(g.id, item.k, e.target.value)}
              />
              <ExternalLink href={`${ADV_DOC}#${item.k}`} className="max-md:justify-self-start">
                文档
              </ExternalLink>
            </div>
          ))}
        </Acc>
      ))}
    </>
  )
}
