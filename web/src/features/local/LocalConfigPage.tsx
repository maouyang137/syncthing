import { useEffect, useState, type FormEvent } from 'react'
import { Link, useBlocker } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { addLocalInstance, refreshInstances, useInstances } from '@/services/instances'
import { engineAction, refreshEngine, saveLocalConfig, useEngine } from '@/services/engine'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/shared/layout'
import { AppDialog, ConfirmButtons, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { reloadWorkspace } from '@/services/workspace'
import { confirm, pushDialog, toast } from '@/store/ui'

export function LocalConfigPage() {
  const engine = useEngine()
  const { activeId, instances } = useInstances()
  const localInstance = instances.find((instance) => engine.url && instance.url === engine.url)
  const [draft, setDraft] = useState<{ deviceName: string; url: string } | null>(null)
  const [error, setError] = useState('')
  const [pendingAction, setPendingAction] = useState<'start' | 'stop' | 'restart' | 'save' | null>(null)
  const deviceName = draft?.deviceName ?? engine.deviceName ?? ''
  const url = draft?.url ?? engine.url
  const dirty = draft !== null
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => { void refreshEngine() }, [])
  useEffect(() => {
    if (!dirty) return
    const prevent = (event: Event) => event.preventDefault()
    window.addEventListener('beforeunload', prevent)
    window.addEventListener('before-instance-switch', prevent)
    return () => { window.removeEventListener('beforeunload', prevent); window.removeEventListener('before-instance-switch', prevent) }
  }, [dirty])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!dirty || engine.running || engine.busy) return
    setPendingAction('save')
    setError('')
    try {
      await saveLocalConfig(deviceName, url)
      await refreshInstances()
      setDraft(null)
      toast('本机服务配置已保存')
      if (localInstance?.id === activeId && url !== engine.url) {
        window.setTimeout(() => reloadWorkspace(localInstance.name, '/local-service'), 0)
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : '无法保存本机配置') }
    finally { setPendingAction(null) }
  }

  const stop = () => confirm({
    title: '停止本机同步服务',
    danger: true,
    body: <p>本机文件同步将暂停。其他服务实例上的同步任务不会受影响。</p>,
    okText: '停止服务',
    onOk: () => {
      setPendingAction('stop')
      void engineAction('stop').finally(() => setPendingAction(null))
    },
  })

  const addLocal = async () => {
    setPendingAction('save')
    try { await addLocalInstance() }
    catch (cause) { toast(cause instanceof Error ? cause.message : '无法添加本机服务', undefined, 'error') }
    finally { setPendingAction(null) }
  }

  const operate = async (action: 'start' | 'restart') => {
    setPendingAction(action)
    try {
      const succeeded = await engineAction(action)
      if (succeeded && action === 'restart') toast('本机服务已重启')
    } finally { setPendingAction(null) }
  }

  const isConnected = engine.running
  return <section className="section local-config-page">
    <nav aria-label="面包屑" className="breadcrumbs"><Link to="/instances">应用</Link><span>/</span><span>本机</span></nav>
    <PageHeader title="本机" description="配置这台电脑上的 Syncthing 服务，不随当前实例切换。" />
    <section className="local-service-status-card" aria-label="本机 Syncthing 服务">
      <span className="local-service-icon"><Icon name="monitor" /></span>
      <div className="local-service-title">
        <h2>{engine.deviceName || '本机 Syncthing'}</h2>
        <div className="local-service-status">
          <span className={`instance-status ${isConnected ? 'connected' : 'offline'}`}><i className="service-dot" />{!engine.ready ? '检查中' : isConnected ? '运行中' : '已停止'}</span>
          <Button variant="ghost" size="icon-sm" className="local-service-refresh" aria-label="刷新本机服务状态" title="刷新本机服务状态" disabled={!engine.ready || engine.busy} onClick={() => { void refreshEngine() }}><Icon name="refresh" /></Button>
          <span className="local-service-url">{engine.url || '管理地址尚未配置'}</span>
        </div>
      </div>
      <div className="local-service-controls">
        {isConnected
          ? <><Button variant="outline" loading={pendingAction === 'restart'} disabled={engine.busy} onClick={() => { void operate('restart') }}><Icon name="restart" />重启</Button><Button variant="danger-outline" loading={pendingAction === 'stop'} disabled={engine.busy} onClick={stop}><Icon name="power" />停止服务</Button></>
          : <Button loading={pendingAction === 'start'} disabled={!engine.ready || engine.busy || !engine.installed} onClick={() => { void operate('start') }}><Icon name="play" />启动服务</Button>}
      </div>
    </section>
    {engine.error && <p className="local-service-error" role="alert">{engine.error}</p>}
    {engine.ready && !engine.installed && <p className="local-service-error" role="alert">未找到 Syncthing 引擎。请使用完整客户端，或在项目中运行 npm run prepare:engine。</p>}
    <section className="local-instance-info" aria-labelledby="local-instance-info-title">
      <h2 id="local-instance-info-title">本机实例信息</h2>
      <form id="local-instance-config" className="local-service-form" onSubmit={(event) => { void save(event) }}>
        <fieldset disabled={!engine.ready || !engine.url || engine.running || engine.busy}>
          <Field label="设备名称" htmlFor="local-device-name"><Input id="local-device-name" placeholder="例如：工作电脑" value={deviceName} onChange={(event) => setDraft({ deviceName: event.target.value, url })} /></Field>
          <Field label="管理地址" htmlFor="local-gui-url" help="本机服务的 Web 管理地址。"><Input id="local-gui-url" type="url" required placeholder="http://127.0.0.1:8384" value={url} onChange={(event) => setDraft({ deviceName, url: event.target.value })} /></Field>
          <Field label="配置目录" htmlFor="local-data-directory" help="由应用固定管理，确保本机服务的启停和数据归属一致。"><Input id="local-data-directory" readOnly value={engine.dataDirectory} placeholder="由应用管理" /></Field>
        </fieldset>
        {(engine.version || engine.deviceId) && <div className="local-service-facts">
          {engine.version && <Field label="程序版本" htmlFor="local-engine-version"><Input id="local-engine-version" readOnly value={`Syncthing ${engine.version}`} /></Field>}
          {engine.deviceId && <Button variant="outline" type="button" onClick={() => pushDialog({ kind: 'show-id', target: engine.deviceId })}>显示设备 ID</Button>}
        </div>}
        {error && <p className="instance-form-error" role="alert">{error}</p>}
      </form>
    </section>
    <footer className="local-config-footer">
      <div className="local-instance-link">
          {localInstance ? <Link to="/instances">在服务实例中查看 <span aria-hidden="true">→</span></Link> : <><div><strong>本机服务尚未加入服务实例</strong><p>添加后可像管理其他服务一样切换和查看。</p></div><Button disabled={!isConnected || engine.busy} loading={pendingAction === 'save'} onClick={() => { void addLocal() }}>添加为服务实例</Button></>}
      </div>
      <div className="page-actions local-service-save">
        {dirty && <span>有未保存的更改</span>}
        {dirty && <>
          <Button variant="secondary" type="button" disabled={engine.busy} onClick={() => { setDraft(null); setError('') }}>放弃更改</Button>
          <Button type="submit" form="local-instance-config" disabled={!engine.url || engine.running || engine.busy} loading={pendingAction === 'save'}>保存更改</Button>
        </>}
      </div>
    </footer>
    {blocker.state === 'blocked' && <AppDialog title="有未保存的本机配置" onClose={blocker.reset}><DialogBody>离开此页会放弃未保存的设备名称与管理地址。</DialogBody><DialogFooter><ConfirmButtons onCancel={blocker.reset} onOk={blocker.proceed} cancelText="继续编辑" okText="离开此页" okDisabled={engine.busy} /></DialogFooter></AppDialog>}
  </section>
}
