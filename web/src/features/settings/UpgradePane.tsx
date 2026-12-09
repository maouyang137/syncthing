import { SimpleSelect } from '@/components/shared/select'
import type { UpgradeChannel } from '@/lib/types'
import { SetCard, SetRow } from './parts'
import type { PaneProps } from './parts'

export function UpgradePane({ draft, patch }: PaneProps) {
  return <SetCard title="软件更新">
    <SetRow label="自动升级">
      <SimpleSelect label="自动升级" value={draft.autoUpgrade} options={[{ value: 'off', label: '不升级' }, { value: 'stable', label: '仅稳定版' }, { value: 'candidate', label: '稳定版和候选版' }]} onValueChange={(value) => patch((settings) => { settings.autoUpgrade = value as UpgradeChannel })} />
    </SetRow>
  </SetCard>
}
