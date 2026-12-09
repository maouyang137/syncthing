/* 设置 · 通用：设备名、最小主盘空闲空间、使用报告、自动升级、API 密钥、默认配置入口 */
import { confirm, pushDialog, toast } from '@/store/ui'
import { useIsLive } from '@/store/app'
import type { Settings, UpgradeChannel, UsageReportChoice } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SimpleSelect, UNIT_TRIGGER } from '@/components/shared/select'
import { TextButton } from '@/components/shared/primitives'
import { SegPills, SetCard, SetRow } from './parts'
import type { PaneProps } from './parts'

// 原型的单位选项含 %（设置类型标的是 SizeUnit，写入时收窄）
const FREE_UNITS = ['%', 'kB', 'MB', 'GB', 'TB']

export function GeneralPane({ draft, patch }: PaneProps) {
  const live = useIsLive()
  return (
    <SetCard title="通用">
      <SetRow label="设备名" htmlFor="set-device-name" help="留空使用主机名。">
        <Input
          id="set-device-name"
          value={draft.deviceName}
          onChange={(e) =>
            patch((d: Settings) => {
              d.deviceName = e.target.value
            })
          }
        />
      </SetRow>
      <SetRow label="最小主盘空闲空间" help="低于此值暂停拉取。">
        <div className="flex items-stretch gap-2">
          <Input
            type="number"
            min={0}
            aria-label="数值"
            className="w-auto flex-none"
            value={draft.minHomeDiskFree.value}
            onChange={(e) =>
              patch((d) => {
                d.minHomeDiskFree.value = +e.target.value
              })
            }
          />
          <SimpleSelect
            value={draft.minHomeDiskFree.unit}
            label="单位"
            options={FREE_UNITS.map((x) => ({ value: x, label: x }))}
            onValueChange={(v) =>
              patch((d) => {
                d.minHomeDiskFree.unit = v as Settings['minHomeDiskFree']['unit']
              })
            }
            triggerClassName={UNIT_TRIGGER}
          />
        </div>
      </SetRow>
      <SetRow
        label="匿名使用报告"
        help={
          <>
            不含文件名、文件夹 ID、设备 ID。
            {!live && <TextButton className="ml-1.5 text-xs" onClick={() => pushDialog({ kind: 'report' })}>
              预览使用报告
            </TextButton>}
          </>
        }
      >
        <SegPills
          label="ur"
          options={[
            { value: '0', label: '版本' },
            { value: '-1', label: '未决定' },
            { value: '-2', label: '禁用' },
          ]}
          value={String(draft.urAccepted)}
          onChange={(v) =>
            patch((d) => {
              d.urAccepted = Number(v) as UsageReportChoice
            })
          }
        />
      </SetRow>
      <SetRow label="自动升级">
        <SegPills
          label="au"
          options={[
            { value: 'off', label: '不升级' },
            { value: 'stable', label: '仅稳定版' },
            { value: 'candidate', label: '稳定版和候选版', title: '可能不稳定' },
          ]}
          value={draft.autoUpgrade}
          onChange={(v) =>
            patch((d) => {
              d.autoUpgrade = v as UpgradeChannel
            })
          }
        />
      </SetRow>
      <SetRow label="API 密钥" rightClassName="justify-start">
        <div className="flex w-full items-stretch gap-2 max-lg:flex-wrap">
          <Input
            readOnly
            type={live ? 'password' : 'text'}
            aria-label="API 密钥"
            value={draft.apiKey}
            className="min-w-0 flex-1 font-mono text-[13px]"
          />
          <Button
            variant="secondary"
            disabled={live}
            title={live ? '请在原生管理界面中轮换密钥，再重新连接' : undefined}
            onClick={() =>
              confirm({
                title: '重新生成 API 密钥',
                danger: true,
                body: <p>旧密钥立即失效。</p>,
                okText: '重新生成',
                onOk: () => {
                  patch((d) => {
                    d.apiKey = 'k' + Math.random().toString(36).slice(2, 34)
                  })
                  toast('已生成新的 API 密钥')
                },
              })
            }
          >
            重新生成
          </Button>
        </div>
      </SetRow>
      <SetRow label="默认配置" help="新建时的预填值。" rightClassName="gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => pushDialog({ kind: 'folder-form', folderId: null, options: { defaults: true } })}
        >
          文件夹默认值
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => pushDialog({ kind: 'device-form', deviceId: null, options: { defaults: true } })}
        >
          设备默认值
        </Button>
      </SetRow>
    </SetCard>
  )
}
