import { pushDialog } from '@/store/ui'
import { Link } from 'react-router-dom'
import { useAppStore, useIsLive } from '@/store/app'
import { nativeGuiUrl } from '@/services/runtime'
import { ExternalLink } from '@/components/shared/ExternalLink'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { SimpleSelect } from '@/components/shared/select'
import { SetCard, SetRow } from './parts'
import type { PaneProps } from './parts'
import type { Settings } from '@/lib/types'

export function GeneralPane({ draft, patch }: PaneProps) {
  const live = useIsLive()
  const reportVersion = useAppStore((state) => state.data.urVersionMax)
  const nativeSettings = nativeGuiUrl() || 'https://docs.syncthing.net/users/config.html'
  return (
    <>
      <SetCard title="当前实例">
        <SetRow label="设备名" htmlFor="set-device-name">
          <Input id="set-device-name" value={draft.deviceName} placeholder="留空使用主机名" onChange={(event) => patch((settings) => { settings.deviceName = event.target.value })} />
        </SetRow>
        <SetRow label="最小主盘空闲空间">
          <div className="disk-free-control">
            <Input type="number" min={0} aria-label="最小主盘空闲空间数值" value={draft.minHomeDiskFree.value} onChange={(event) => patch((settings) => { settings.minHomeDiskFree.value = Number(event.target.value) })} />
            <SimpleSelect
              label="最小主盘空闲空间单位"
              value={draft.minHomeDiskFree.unit}
              options={['%', 'kB', 'MB', 'GB', 'TB'].map((unit) => ({ value: unit, label: unit }))}
              onValueChange={(value) => patch((settings) => { settings.minHomeDiskFree.unit = value as Settings['minHomeDiskFree']['unit'] })}
            />
            <span>低于此值暂停拉取</span>
          </div>
        </SetRow>
      </SetCard>
      <SetCard title="隐私与访问">
        <SetRow label="匿名使用报告">
          <div className="usage-report-control">
            <Switch
              aria-label="匿名使用报告"
              checked={draft.urAccepted > 0}
              disabled={live && !reportVersion && draft.urAccepted <= 0}
              onCheckedChange={(value) => patch((settings) => { settings.urAccepted = value ? reportVersion ?? 3 : -2 })}
            />
            <span>{live && !reportVersion ? '启用方式请见原生界面' : '不包含文件名与设备 ID'}</span>
            {!live && <button type="button" className="text-link" onClick={() => pushDialog({ kind: 'report' })}>预览报告</button>}
          </div>
        </SetRow>
        <SetRow label={live ? '服务连接' : 'API 密钥'}>
          <div className="settings-key">
            {live ? <Link to="/instances" className="text-link">管理服务实例与地址</Link> : <><Input readOnly type="password" aria-label="API 密钥" value={draft.apiKey} /><ExternalLink href={nativeSettings} className="text-link">在原生界面中管理</ExternalLink></>}
          </div>
        </SetRow>
      </SetCard>
      <SetCard title="新建项目的默认值">
        <SetRow label="默认配置">
          <div className="settings-defaults">
            <Button variant="secondary" onClick={() => pushDialog({ kind: 'folder-form', folderId: null, options: { defaults: true } })}><Icon name="folder" />文件夹默认值</Button>
            <Button variant="secondary" onClick={() => pushDialog({ kind: 'device-form', deviceId: null, options: { defaults: true } })}><Icon name="phone" />设备默认值</Button>
            <span>仅影响之后新建的项目</span>
          </div>
        </SetRow>
        <ExternalLink href={nativeSettings} className="text-link settings-native-link"><Icon name="globe" />服务高级配置请在原生界面中修改</ExternalLink>
      </SetCard>
    </>
  )
}
