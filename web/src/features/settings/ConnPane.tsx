/* 设置 · 连接：同步协议监听、速率限制、NAT / 发现 / 中继 */
import type { Settings } from '@/lib/types'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { SetCard, SetRow, UnitTag } from './parts'
import type { PaneProps } from './parts'

export function ConnPane({ draft, patch }: PaneProps) {
  return (
    <SetCard title="连接">
      <SetRow label="同步协议监听地址" htmlFor="set-sync-listen" help="多个用逗号分隔。">
        <Input
          id="set-sync-listen"
          value={draft.syncListen.join(', ')}
          className="font-mono text-[13px]"
          onChange={(e) =>
            patch((d) => {
              d.syncListen = e.target.value
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean)
            })
          }
        />
      </SetRow>
      <SetRow label="速率限制" help="0 为不限。">
        <div className="flex w-full flex-wrap items-stretch gap-2">
          <div className="flex min-w-0 flex-[1_1_15rem] items-stretch gap-2">
            <Input
              type="number"
              min={0}
              placeholder="0"
              aria-label="接收速率限制"
              className="min-w-0 flex-1"
              value={draft.limitDown || ''}
              onChange={(e) =>
                patch((d) => {
                  d.limitDown = +e.target.value || 0
                })
              }
            />
            <UnitTag>接收 KiB/s</UnitTag>
          </div>
          <div className="flex min-w-0 flex-[1_1_15rem] items-stretch gap-2">
            <Input
              type="number"
              min={0}
              placeholder="0"
              aria-label="发送速率限制"
              className="min-w-0 flex-1"
              value={draft.limitUp || ''}
              onChange={(e) =>
                patch((d) => {
                  d.limitUp = +e.target.value || 0
                })
              }
            />
            <UnitTag>发送 KiB/s</UnitTag>
          </div>
        </div>
      </SetRow>
      <SetRow label="局域网内也限速" help="默认只限制广域网流量。">
        <Switch
          checked={draft.limitLan}
          onCheckedChange={(v) =>
            patch((d: Settings) => {
              d.limitLan = v
            })
          }
        />
      </SetRow>
      <SetRow label="NAT 穿透" help="UPnP / NAT-PMP。">
        <Switch
          checked={draft.natEnabled}
          onCheckedChange={(v) =>
            patch((d) => {
              d.natEnabled = v
            })
          }
        />
      </SetRow>
      <SetRow label="本地发现" help="在局域网内广播。">
        <Switch
          checked={draft.localAnnounceEnabled}
          onCheckedChange={(v) =>
            patch((d) => {
              d.localAnnounceEnabled = v
            })
          }
        />
      </SetRow>
      <SetRow label="全局发现" help="向发现服务器注册。">
        <Switch
          checked={draft.globalAnnounceEnabled}
          onCheckedChange={(v) =>
            patch((d) => {
              d.globalAnnounceEnabled = v
            })
          }
        />
      </SetRow>
      <SetRow label="全局发现服务器" htmlFor="set-global-announce" help="default 为官方服务器。">
        <Input
          id="set-global-announce"
          value={draft.globalAnnounceServers.join(', ')}
          className="font-mono text-[13px]"
          onChange={(e) =>
            patch((d) => {
              d.globalAnnounceServers = e.target.value
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean)
            })
          }
        />
      </SetRow>
      <SetRow label="启用中继" help="直连失败时使用，速度较慢。">
        <Switch
          checked={draft.relaysEnabled}
          onCheckedChange={(v) =>
            patch((d) => {
              d.relaysEnabled = v
            })
          }
        />
      </SetRow>
    </SetCard>
  )
}
