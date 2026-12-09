/* 设置 · 默认配置：文件夹 / 设备默认值的编辑入口，忽略模式跳转高级配置 */
import { useNavigate } from 'react-router-dom'
import { pushDialog } from '@/store/ui'
import { Button } from '@/components/ui/button'
import { SetCard, SetRow } from './parts'
import { useIsLive } from '@/store/app'
import { nativeGuiUrl } from '@/services/runtime'
import { openExternal } from '@/lib/env'

export function DefaultsPane() {
  const navigate = useNavigate()
  const live = useIsLive()
  return (
    <SetCard title="默认配置">
      <SetRow label="文件夹默认值" help="新建文件夹时的预填值。">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => pushDialog({ kind: 'folder-form', folderId: null, options: { defaults: true } })}
        >
          编辑
        </Button>
      </SetRow>
      <SetRow label="设备默认值" help="新建远程设备时的预填值。">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => pushDialog({ kind: 'device-form', deviceId: null, options: { defaults: true } })}
        >
          编辑
        </Button>
      </SetRow>
      <SetRow label="忽略模式默认值" help="在「高级配置 → 默认值」里编辑。">
        <Button variant="secondary" size="sm" onClick={() => { if (live) void openExternal(nativeGuiUrl()); else navigate('/settings/advanced') }}>
          前往高级配置
        </Button>
      </SetRow>
    </SetCard>
  )
}
