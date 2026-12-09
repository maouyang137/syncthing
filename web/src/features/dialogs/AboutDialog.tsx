/* 关于 Syncthing：关于 / 作者 / 包含的软件 / 内部路径 */
import { useState } from 'react'
import { useIsLive, useSystem } from '@/store/app'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { HELP_LINKS } from '@/lib/links'
import { AppDialog, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { ExternalLink } from '@/components/shared/ExternalLink'
import { Dl } from '@/components/shared/primitives'
import { Table, Td, Th } from '@/components/shared/layout'
import { PillTabs } from '@/components/shared/tabs'
import { Button } from '@/components/ui/button'

type AboutTab = 'about' | 'authors' | 'credits' | 'paths'

const TABS: { value: AboutTab; label: string }[] = [
  { value: 'about', label: '关于' },
  { value: 'authors', label: '作者' },
  { value: 'credits', label: '包含的软件' },
  { value: 'paths', label: '内部路径' },
]

const CREDITS: [string, string][] = [
  ['Go 标准库', 'BSD-3-Clause'],
  ['bolt / bbolt', 'MIT'],
  ['badger', 'Apache-2.0'],
  ['quic-go', 'MIT'],
  ['AngularJS（旧界面）', 'MIT'],
  ['Bootstrap Icons', 'MIT'],
  ['golang.org/x/crypto', 'BSD-3-Clause'],
  ['olm', 'Apache-2.0'],
  ['ulog', 'MIT'],
  ['The Go Programming Language', 'BSD-3-Clause'],
]

const Mono = ({ children }: { children: string }) => <span className="mono">{children}</span>

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const live = useIsLive()
  const s = useSystem()
  const [tab, setTab] = useState<AboutTab>('about')

  return (
    <AppDialog title="关于 Syncthing" size="lg" onClose={onClose}>
      <DialogBody className="gap-5">
        <PillTabs value={tab} onChange={setTab} tabs={TABS} label="关于" className="mb-4" />
        {tab === 'about' && (
          <Dl
            className="m-0 gap-y-2"
            labelWidth={140}
            items={[
              ['版本', s.version],
              ['代号', s.codename],
              ['构建日期', s.buildDate],
              ['版权', 'Copyright © 2014–2026 The Syncthing Authors'],
              [
                '许可',
                <>
                  MPL-2.0 · <ExternalLink href={HELP_LINKS.license}>查看许可全文</ExternalLink>
                </>,
              ],
              ...(!live ? [['运行环境', 'go1.23 linux/amd64'], ['配置数据库版本', '42']] as [string, string][] : []),
            ]}
          />
        )}
        {tab === 'authors' && (
          <div className="flex flex-col gap-3 text-[13px]">
            <p className="text-muted-foreground">Jakob Borg 发起，Syncthing Authors 维护。</p>
            <p>
              完整贡献者名单见 <ExternalLink href={HELP_LINKS.source}>GitHub</ExternalLink>。
            </p>
          </div>
        )}
        {tab === 'credits' && (
          <Table>
            <thead>
              <tr>
                <Th>软件</Th>
                <Th>许可</Th>
              </tr>
            </thead>
            <tbody>
              {CREDITS.map(([name, license]) => (
                <tr key={name}>
                  <Td>{name}</Td>
                  <Td className="text-muted-foreground">{license}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {tab === 'paths' && (live ? <NativeFeature title="服务内部路径" /> : (
          <Dl
            className="m-0 gap-y-2"
            labelWidth={140}
            items={[
              ['配置文件', <Mono key="cfg">/home/user/.local/state/syncthing/config.xml</Mono>],
              ['数据库', <Mono key="db">/home/user/.local/state/syncthing/index-v2.1.0.20260105</Mono>],
              ['日志文件', <Mono key="log">/home/user/.local/state/syncthing/syncthing.log</Mono>],
              ['证书', <Mono key="cert">/home/user/.config/syncthing/cert.pem</Mono>],
              ['设备标识', <Mono key="key">/home/user/.config/syncthing/key.pem</Mono>],
              ['默认文件夹', <Mono key="def">/home/user/Sync</Mono>],
              ['支持捆绑包', <Mono key="bundle">/tmp/syncthing-support-bundle.tar.gz</Mono>],
            ]}
          />
        ))}
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          关闭
        </Button>
        <Button variant="secondary" asChild>
          <ExternalLink href={HELP_LINKS.changelog}>更新日志</ExternalLink>
        </Button>
        <Button asChild>
          <ExternalLink href={HELP_LINKS.home}>主页</ExternalLink>
        </Button>
      </DialogFooter>
    </AppDialog>
  )
}
