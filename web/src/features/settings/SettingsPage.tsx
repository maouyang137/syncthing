import { useEffect, useRef, useState } from 'react'
import { Navigate, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { getData, useAppStore, useIsLive, useSettings } from '@/store/app'
import { saveServiceSettings } from '@/services/runtime'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { Button } from '@/components/ui/button'
import { AppDialog, ConfirmButtons, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { PageHeader } from '@/components/shared/PageHeader'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import type { Settings } from '@/lib/types'
import { commitSettings, isCat, type SettingsCat } from './actions'
import { GeneralPane } from './GeneralPane'
import { GuiPane } from './GuiPane'
import { ConnPane } from './ConnPane'
import { IgnoredPane } from './IgnoredPane'
import { DefaultsPane } from './DefaultsPane'
import { AdvancedPane } from './AdvancedPane'
import { UpgradePane } from './UpgradePane'
import type { PaneProps } from './parts'

const CATEGORIES: { id: SettingsCat; label: string }[] = [
  { id: 'general', label: '通用' }, { id: 'conn', label: '同步网络' },
  { id: 'defaults', label: '默认配置' }, { id: 'advanced', label: '高级' },
]
const ADVANCED_LINKS = [
  { id: 'gui', label: '界面与认证' }, { id: 'ignored-devices', label: '忽略的设备' }, { id: 'ignored-folders', label: '忽略的文件夹' },
]

export function SettingsPage() {
  const { cat } = useParams()
  const navigate = useNavigate()
  const active = isCat(cat) ? cat : 'general'
  const settings = useSettings()
  const live = useIsLive()
  const { canWrite } = useServiceAccess()
  const [draft, setDraft] = useState<Settings>(() => structuredClone(settings))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const baseRef = useRef(settings)
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && useAppStore.getState().loggedIn && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (settings === baseRef.current || dirty) return
    baseRef.current = settings
    setDraft(structuredClone(settings))
  }, [settings, dirty])
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: Event) => event.preventDefault()
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('before-instance-switch', beforeUnload)
    return () => { window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('before-instance-switch', beforeUnload) }
  }, [dirty])
  const patch: PaneProps['patch'] = (recipe) => {
    const next = structuredClone(draft)
    recipe(next)
    setDraft(next)
    setDirty(JSON.stringify(next) !== JSON.stringify(baseRef.current))
    setError('')
  }
  const discard = () => {
    baseRef.current = getData().settings
    setDraft(structuredClone(baseRef.current))
    setDirty(false)
    setError('')
  }
  const save = async () => {
    if (saving || !canWrite) return
    setSaving(true)
    setError('')
    try {
      const saved = live ? await saveServiceSettings(draft, active) : commitSettings(draft, active)
      if (!saved) {
        setError('设置未能保存，请检查连接与输入后重试')
        return
      }
      discard()
    } finally {
      setSaving(false)
    }
  }
  if (!isCat(cat)) return <Navigate to="/settings/general" replace />
  const editable = ['general', 'conn', 'advanced'].includes(active) || (!live && active === 'gui')
  const tab = ADVANCED_LINKS.some(({ id }) => id === active) ? 'advanced' : active
  return (
    <section className="section settings-page">
      <PageHeader title="实例设置" description="管理当前服务实例的 Syncthing 配置" />
      <div className="settings-tabs" role="tablist" aria-label="设置分类">
        {CATEGORIES.map(({ id, label }) => (
          <button type="button" role="tab" key={id} aria-selected={id === tab} onClick={() => navigate(`/settings/${id}`)}>{label}</button>
        ))}
      </div>
      <fieldset className="settings-content" disabled={!canWrite || saving}>
        {active === 'general' && <GeneralPane draft={draft} patch={patch} />}
        {active === 'conn' && <ConnPane draft={draft} patch={patch} />}
        {active === 'defaults' && <DefaultsPane />}
        {active === 'gui' && (live ? <NativeFeature title="服务界面地址和认证设置" /> : <GuiPane draft={draft} patch={patch} />)}
        {(active === 'ignored-devices' || active === 'ignored-folders') && (live ? <NativeFeature title="忽略条目管理" /> : <IgnoredPane cat={active} />)}
        {active === 'advanced' && (
          <>
            <UpgradePane draft={draft} patch={patch} />
            <div className="settings-extra-links">
              {ADVANCED_LINKS.map(({ id, label }) => (
                <Button key={id} variant="secondary" onClick={() => navigate(`/settings/${id}`)}>{label}</Button>
              ))}
            </div>
            {live ? <NativeFeature title="服务高级配置" /> : <AdvancedPane />}
          </>
        )}
      </fieldset>
      {editable && (
        <footer className="settings-save">
          <span role="status" className={dirty ? 'text-warn' : 'text-muted-foreground'}>
            <i className={`service-dot ${dirty ? 'is-dirty' : 'is-offline'}`} />{dirty ? '有未保存的更改' : '设置已保存'}
          </span>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <Button variant="secondary" disabled={!dirty || saving} onClick={discard}>放弃更改</Button>
          <Button loading={saving} disabled={!dirty || saving || !canWrite} onClick={() => { void save() }}>保存设置</Button>
        </footer>
      )}
      {blocker.state === 'blocked' && (
        <AppDialog title="有未保存的设置" onClose={blocker.reset}>
          <DialogBody>{saving ? '设置正在保存，请稍候。' : '离开当前页面会放弃未保存的更改。'}</DialogBody>
          <DialogFooter>
            <ConfirmButtons onCancel={blocker.reset} onOk={blocker.proceed} cancelText="继续编辑" okText="离开此页" okDisabled={saving} />
          </DialogFooter>
        </AppDialog>
      )}
    </section>
  )
}
