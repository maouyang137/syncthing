/* ---------------------------------------------------------------------------
 * 帮助页：介绍卡片（本设备 / 版本 / 运行时间 / 设备数）与六个官方链接卡片。
 * 数据来自 useSystem()，链接走 ExternalLink（Tauri 下用系统浏览器打开）。
 * -------------------------------------------------------------------------- */

import { useSystem } from '@/store/app'
import { fmtUptime, shortId } from '@/lib/format'
import { HELP_LINKS, type HelpLinkKind } from '@/lib/links'
import { ExternalLink } from '@/components/shared/ExternalLink'
import { Field } from '@/components/shared/layout'

/* 链接卡片：标签与显示文字逐字取自原型 */
const LINK_CARDS: { kind: HelpLinkKind; label: string; text: string }[] = [
  { kind: 'home', label: '主页', text: 'syncthing.net' },
  { kind: 'docs', label: '文档', text: 'docs.syncthing.net' },
  { kind: 'forum', label: '支持论坛', text: 'forum.syncthing.net' },
  { kind: 'bugs', label: '缺陷', text: 'github.com/syncthing/syncthing/issues' },
  { kind: 'source', label: '源代码', text: 'github.com/syncthing/syncthing' },
  { kind: 'changelog', label: '更新日志', text: 'GitHub Releases' },
]

export function HelpPage() {
  const s = useSystem()
  const online = s.devices.filter((d) => d.state.startsWith('connected') && !d.paused).length

  return (
    <section className="section">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="leading-[1.2]">帮助</h1>
        </div>
      </div>

      <div className="card card-pad p-6">
        <h3>介绍</h3>
        <p className="mt-2 text-muted-foreground">
          点对点同步文件，不经过云盘。每台机器是一个「设备」，同步单位是「文件夹」。
          {s.source ? `当前服务的管理界面监听 ${s.settings.guiAddress}。` : '管理界面只监听 127.0.0.1:8384。'}
        </p>
        <dl className="m-0 mt-4 grid grid-cols-[140px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-muted-foreground">本设备</dt>
          <dd className="m-0 min-w-0">
            {s.name} · <span className="mono">{shortId(s.id)}</span>
          </dd>
          <dt className="text-muted-foreground">版本</dt>
          <dd className="m-0">
            {s.version} · {s.codename}
          </dd>
          <dt className="text-muted-foreground">运行时间</dt>
          <dd className="m-0">{fmtUptime(s.uptime)}</dd>
          <dt className="text-muted-foreground">设备</dt>
          <dd className="m-0">
            {s.devices.length} 台远程设备，{online} 台在线
          </dd>
        </dl>
      </div>

      <div className="card card-pad grid grid-cols-2 gap-5 p-6 max-md:grid-cols-1">
        {LINK_CARDS.map(({ kind, label, text }) => (
          <Field key={kind} label={label}>
            <ExternalLink href={HELP_LINKS[kind]}>{text}</ExternalLink>
          </Field>
        ))}
      </div>
    </section>
  )
}
