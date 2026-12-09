/* 设置页：左侧分类导航 + 右侧面板；表单改动进草稿、150ms 防抖即时保存（对应原型 renderSettings） */
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { getData, useIsLive, useSettings } from '@/store/app'
import { saveServiceSettings } from '@/services/runtime'
import { NativeFeature } from '@/features/connection/NativeFeature'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { cn } from '@/lib/utils'
import type { Settings } from '@/lib/types'
import { commitSettings, isCat, SETTINGS_CATS, type SettingsCat } from './actions'
import { GeneralPane } from './GeneralPane'
import { GuiPane } from './GuiPane'
import { ConnPane } from './ConnPane'
import { IgnoredPane } from './IgnoredPane'
import { DefaultsPane } from './DefaultsPane'
import { AdvancedPane } from './AdvancedPane'
import type { PaneProps } from './parts'

export function SettingsPage() {
  const { cat } = useParams()
  const navigate = useNavigate()
  // cat 缺失或非法时回退到第一个分类
  const active: SettingsCat = isCat(cat) ? cat : SETTINGS_CATS[0].id

  const settings = useSettings()
  const live = useIsLive()
  const dirtyRef = useRef(false)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // 草稿：输入先进草稿，防抖后整体提交（原型的 settingsDraft + dirty()）
  const [draft, setDraft] = useState<Settings>(() => structuredClone(settings))
  const baseRef = useRef(settings)
  const draftRef = useRef(draft)
  const catRef = useRef<SettingsCat>(active)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    catRef.current = active
  })

  // 设置在外部被整体替换（切换场景）时，放弃未保存的草稿
  useEffect(() => {
    if (settings !== baseRef.current && !(live && dirtyRef.current)) {
      baseRef.current = settings
      const next = structuredClone(settings)
      draftRef.current = next
      setDraft(next)
    }
  }, [settings, live])

  useEffect(() => () => clearTimeout(saveTimer.current), [])

  const patch: PaneProps['patch'] = (fn) => {
    const next = structuredClone(draftRef.current)
    fn(next)
    draftRef.current = next
    setDraft(next)
    if (live) { dirtyRef.current = true; setDirty(true); return }
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      commitSettings(draftRef.current, catRef.current)
    }, 150)
  }

  const save = async () => {
    if (saving) return
    setSaving(true)
    setError('')
    const ok = await saveServiceSettings(draftRef.current, active)
    setSaving(false)
    if (!ok) { setError('设置未能完成保存，请检查连接状态后重试'); return }
    dirtyRef.current = false
    setDirty(false)
    const next = structuredClone(getData().settings)
    baseRef.current = getData().settings
    draftRef.current = next
    setDraft(next)
  }

  if (!isCat(cat)) {
    return <Navigate to={`/settings/${active}`} replace />
  }

  return (
    <section className="section">
      {/* 高度照原型 #view-settings：100vh − 顶栏 56 − 上 32 − 下 32 − 48，面板内部滚动 */}
      <div className="grid h-[calc(100dvh-168px)] min-h-[480px] grid-cols-[232px_minmax(0,1fr)] overflow-hidden rounded-lg border border-border bg-surface shadow-xs max-lg:h-auto max-lg:grid-cols-1">
        <aside className="flex min-h-0 flex-col gap-2 overflow-y-auto border-r border-border bg-surface-2 px-3 py-4 [scrollbar-width:none] max-lg:border-r-0 max-lg:border-b">
          <div className="flex items-center justify-between px-2 pb-3">
            <h1 className="text-xl leading-[1.25]">设置</h1>
          </div>
          <div
            role="tablist"
            aria-label="设置分类"
            className="flex flex-col gap-0.5 max-lg:flex-row max-lg:gap-1 max-lg:overflow-x-auto max-lg:border-b max-lg:pb-0.5"
          >
            {SETTINGS_CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === active}
                disabled={live && dirty && c.id !== active}
                onClick={() => navigate(`/settings/${c.id}`)}
                className={cn(
                  'flex h-8 flex-none items-center gap-2 rounded-sm border-0 bg-none px-3 text-left text-sm font-medium text-foreground-2 transition-colors outline-none',
                  'hover:bg-surface-3 hover:text-foreground',
                  'aria-selected:bg-accent aria-selected:text-accent-foreground',
                  'max-lg:whitespace-nowrap',
                )}
              >
                <span className="inline-flex items-center">
                  <Icon name={c.icon} className="size-4 text-muted-foreground" />
                </span>
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        </aside>
        <div
          role="tabpanel"
          className={cn(
            'flex min-h-0 flex-col overflow-y-auto p-6 pb-5 [scrollbar-width:none]',
            'max-lg:overflow-visible max-lg:px-5 max-lg:pt-6 max-lg:pb-0',
            active === 'advanced' ? 'gap-2' : 'gap-5',
          )}
        >
          {active === 'general' && <GeneralPane draft={draft} patch={patch} />}
          {active === 'gui' && (live ? <NativeFeature title="服务界面地址和认证设置" /> : <GuiPane draft={draft} patch={patch} />)}
          {active === 'conn' && <ConnPane draft={draft} patch={patch} />}
          {(active === 'ignored-devices' || active === 'ignored-folders') && (live ? <NativeFeature title="忽略条目管理" /> : <IgnoredPane cat={active} />)}
          {active === 'defaults' && <DefaultsPane />}
          {active === 'advanced' && (live ? <NativeFeature title="高级配置" /> : <AdvancedPane />)}
          {live && (active === 'general' || active === 'conn') && <div className="flex items-center justify-end gap-3">
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {dirty && <>
              <span className="mr-auto text-xs text-muted-foreground">请保存或放弃更改后切换分类。</span>
              <Button variant="secondary" disabled={saving} onClick={() => {
                const next = structuredClone(getData().settings)
                dirtyRef.current = false; setDirty(false); setError('')
                draftRef.current = next; setDraft(next)
              }}>放弃更改</Button>
            </>}
            <Button loading={saving} disabled={!dirty} onClick={() => { void save() }}>保存设置</Button>
          </div>}
        </div>
      </div>
    </section>
  )
}
