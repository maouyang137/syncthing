import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useBlocker } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { addLocalInstance, refreshInstances, useInstances } from '@/services/instances'
import { engineAction, refreshEngine, saveLocalConfig, useEngine, type EngineAction, type EngineService } from '@/services/engine'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/shared/layout'
import { AppDialog, ConfirmButtons, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { reloadWorkspace } from '@/services/workspace'
import { confirm, pushDialog, toast } from '@/store/ui'

function validatePort(value: string, otherPort: string) {
  if (!/^\d+$/.test(value.trim()) || Number(value) < 1 || Number(value) > 65535) return '请输入 1–65535 之间的整数'
  if (Number(value) === Number(otherPort)) return 'Web 管理端口和同步端口不能相同'
  return ''
}

export function LocalConfigPage() {
  const engine = useEngine()
  const { activeId, instances } = useInstances()
  const localInstance = instances.find((instance) => engine.url && instance.url === engine.url)
  const [draft, setDraft] = useState<string | null>(null)
  const [portDraft, setPortDraft] = useState<{ service: EngineService; value: string } | null>(null)
  const [portError, setPortError] = useState('')
  const [portReceipt, setPortReceipt] = useState('')
  const portInput = useRef<HTMLInputElement>(null)
  const portSaving = useRef(false)
  const [error, setError] = useState('')
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const deviceName = draft ?? engine.deviceName ?? ''
  const webAddress = engine.url ? new URL(engine.url) : null
  const guiPort = webAddress ? webAddress.port || (webAddress.protocol === 'https:' ? '443' : '80') : ''
  const syncPort = String(engine.syncPort ?? '')
  const editingService = portDraft?.service
  const dirty = draft !== null || portDraft !== null
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => {
    void refreshEngine()
    const timer = window.setInterval(() => { void refreshEngine() }, 5000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!dirty) return
    const prevent = (event: Event) => event.preventDefault()
    window.addEventListener('beforeunload', prevent)
    window.addEventListener('before-instance-switch', prevent)
    return () => { window.removeEventListener('beforeunload', prevent); window.removeEventListener('before-instance-switch', prevent) }
  }, [dirty])
  useEffect(() => {
    if (!editingService) return
    portInput.current?.focus()
    portInput.current?.select()
  }, [editingService])

  const finishPortEdit = (service: EngineService, restoreFocus = true) => {
    setPortDraft(null)
    setPortError('')
    if (restoreFocus) window.requestAnimationFrame(() => document.getElementById(`local-${service}-port-trigger`)?.focus())
  }

  const savePort = async (restoreFocus = true) => {
    if (!portDraft || portSaving.current || engine.busy || pendingAction) return
    if (engine.running) { setPortError('请先停止两项服务，再修改端口'); return }
    const { service, value } = portDraft
    const validation = validatePort(value, service === 'web' ? syncPort : guiPort)
    if (validation) { setPortError(validation); portInput.current?.focus(); return }
    const port = Number(value)
    if (port === Number(service === 'web' ? guiPort : syncPort)) { finishPortEdit(service, restoreFocus); return }
    const label = service === 'web' ? 'Web 管理端口' : '同步端口'
    portSaving.current = true
    setPendingAction(`port-${service}`)
    setPortError('')
    try {
      await saveLocalConfig(engine.deviceName ?? '', service === 'web' ? port : Number(guiPort), service === 'sync' ? port : Number(syncPort))
      await refreshInstances()
      finishPortEdit(service, restoreFocus)
      setPortReceipt(`${label}已保存为 ${port}`)
      toast(`${label}已保存`)
      if (service === 'web' && localInstance?.id === activeId) {
        window.setTimeout(() => reloadWorkspace(localInstance.name, '/local-service'), 0)
      }
    } catch (cause) { setPortError(cause instanceof Error ? cause.message : '端口未保存，请重试') }
    finally { portSaving.current = false; setPendingAction(null) }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (draft === null || engine.running || engine.busy) return
    setPendingAction('save')
    setError('')
    try {
      await saveLocalConfig(deviceName, Number(guiPort), Number(syncPort))
      await refreshInstances()
      setDraft(null)
      toast('本机服务配置已保存')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '无法保存本机配置') }
    finally { setPendingAction(null) }
  }

  const stop = (service: EngineService) => confirm({
    title: service === 'web' ? '停止 Web 管理服务' : '停止同步服务',
    danger: true,
    body: <p>{service === 'web' ? '本机实例的管理界面将离线，同步服务保持原有状态。可在此页重新启动 Web 管理服务。' : '本机文件同步将停止，Web 管理服务保持原有状态。'}</p>,
    okText: service === 'web' ? '停止 Web 管理服务' : '停止同步服务',
    onOk: () => { void operate(service, 'stop') },
  })

  const addLocal = async () => {
    setPendingAction('save')
    try { await addLocalInstance() }
    catch (cause) { toast(cause instanceof Error ? cause.message : '无法添加本机服务', undefined, 'error') }
    finally { setPendingAction(null) }
  }

  const operate = async (service: EngineService, action: EngineAction) => {
    setPendingAction(`${service}-${action}`)
    try {
      const succeeded = await engineAction(service, action)
      if (succeeded && action === 'restart') toast(`${service === 'web' ? 'Web 管理服务' : '同步服务'}已重启`)
    } finally { setPendingAction(null) }
  }

  const services = [
    { id: 'web' as const, name: 'Web 管理服务', icon: 'globe' as const, running: engine.webRunning, error: engine.webError, port: guiPort, portLabel: 'Web 管理端口', prefix: webAddress ? `${webAddress.protocol}//${webAddress.hostname}:` : '管理端口', description: '提供本机实例的管理界面与 API' },
    { id: 'sync' as const, name: '同步服务', icon: 'refresh' as const, running: engine.syncRunning, error: engine.syncError, port: syncPort, portLabel: '同步端口', prefix: 'TCP / QUIC', description: '与对端设备连接并同步文件' },
  ]
  return <section className="section local-config-page">
    <nav aria-label="面包屑" className="breadcrumbs"><Link to="/instances">应用</Link><span>/</span><span>本机</span></nav>
    <PageHeader title="本机" description="配置这台电脑上的 Syncthing 服务，不随当前实例切换。" />
    <section className="local-service-status-card" aria-label="本机 Syncthing 服务">
      <header className="local-service-summary"><h2>{engine.deviceName || '本机 Syncthing'}</h2><Button variant="ghost" size="icon-sm" className="local-service-refresh" aria-label="刷新本机服务状态" title="刷新本机服务状态" disabled={!engine.ready || engine.busy} onClick={() => { void refreshEngine() }}><Icon name="refresh" /></Button></header>
      {services.map((service) => {
        const pending = pendingAction?.startsWith(`${service.id}-`)
        const pendingLabel = pendingAction?.endsWith('stop') ? '停止中' : pendingAction?.endsWith('restart') ? '重启中' : '启动中'
        const editing = portDraft?.service === service.id
        const savingPort = pendingAction === `port-${service.id}`
        const portDisabled = !engine.ready || !engine.url || engine.running || engine.busy || draft !== null || (portDraft !== null && !editing)
        const portHelp = engine.running ? '停止两项服务后可修改端口' : draft !== null ? '请先保存或放弃设备名称更改' : '点击修改端口'
        return <section key={service.id} className="local-service-row" aria-label={service.name} aria-busy={pending || undefined}>
          <span className="local-service-icon"><Icon name={service.icon} /></span>
          <div className="local-service-title">
            <h3>{service.name}</h3><p id={`local-${service.id}-port-help`} className={editing && portError ? 'local-port-error' : undefined} role={editing && portError ? 'alert' : undefined}>{editing ? portError || '回车保存 · Esc 取消' : service.description}</p>
            <div className="local-service-endpoint">
              <span className="local-port-prefix">{service.prefix}</span>
              <div className="local-port-control">
              {editing ? <form className="local-port-form" aria-label={`编辑${service.portLabel}`} noValidate aria-busy={savingPort || undefined} onSubmit={(event) => { event.preventDefault(); void savePort() }} onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) void savePort(false)
              }} onKeyDown={(event) => {
                if (event.key === 'Escape' && !savingPort && !event.nativeEvent.isComposing) { event.preventDefault(); finishPortEdit(service.id) }
                if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault()
              }}>
                <Input ref={portInput} className="local-port-number" aria-label={service.portLabel} inputMode="numeric" autoComplete="off" maxLength={5} value={portDraft.value} disabled={savingPort} aria-invalid={!!portError} aria-describedby={`local-${service.id}-port-help`} onChange={(event) => {
                  setPortDraft({ service: service.id, value: event.target.value })
                  if (!validatePort(event.target.value, service.id === 'web' ? syncPort : guiPort)) setPortError('')
                }} />
                <Button type="submit" variant="ghost" size="icon-sm" className="local-port-save" aria-label={`保存${service.portLabel}`} title="保存（Enter）" loading={savingPort} aria-busy={savingPort || undefined} disabled={savingPort}><Icon name="check" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`取消编辑${service.portLabel}`} title="取消（Esc）" disabled={savingPort} onClick={() => finishPortEdit(service.id)}><Icon name="x" /></Button>
              </form> : <button id={`local-${service.id}-port-trigger`} type="button" className="local-port-trigger" aria-label={`编辑${service.portLabel}：${service.port || '未配置'}`} title={portHelp} disabled={portDisabled} onClick={() => { setPortDraft({ service: service.id, value: service.port }); setPortError(''); setPortReceipt('') }}>
                <span>{service.port || '未配置'}</span><Icon name={engine.running ? 'lock' : 'edit'} />
              </button>}
              </div>
            </div>
          </div>
          <span role="status" className={`instance-status ${service.error ? 'error' : service.running ? 'connected' : 'offline'}`}><i className="service-dot" />{!engine.ready ? '检查中' : pending ? pendingLabel : service.error ? '异常' : service.running ? '运行中' : '已停止'}</span>
          <div className="local-service-controls">
            {service.running && <Button variant="ghost" aria-label={`重启${service.name}`} aria-busy={pendingAction === `${service.id}-restart` || undefined} loading={pendingAction === `${service.id}-restart`} disabled={engine.busy || dirty} onClick={() => { void operate(service.id, 'restart') }}><Icon name="restart" />重启</Button>}
            <Button variant={service.running ? 'danger-outline' : 'outline'} aria-label={`${service.running ? '停止' : '启动'}${service.name}`} aria-busy={pending && !pendingAction?.endsWith('restart') || undefined} loading={pending && !pendingAction?.endsWith('restart')} disabled={!engine.ready || engine.busy || !engine.installed || (!service.running && dirty)} onClick={() => service.running ? stop(service.id) : void operate(service.id, 'start')}><Icon name={service.running ? 'power' : 'play'} />{service.running ? '停止' : '启动'}</Button>
          </div>
          {service.error && <p className="local-service-row-error" role="alert">{service.error}</p>}
        </section>
      })}
      {engine.running && <p className="local-port-lock-note">停止两项服务后可修改端口</p>}
      <span className="sr-only" aria-live="polite">{portReceipt}</span>
    </section>
    {engine.error && <p className="local-service-error" role="alert">{engine.error}</p>}
    {engine.ready && !engine.installed && <p className="local-service-error" role="alert">未找到 Syncthing 引擎。请使用完整客户端，或在项目中运行 npm run prepare:engine。</p>}
    <section className="local-instance-info" aria-labelledby="local-instance-info-title">
      <h2 id="local-instance-info-title">本机实例信息</h2>
      {engine.running && <p className="local-config-lock-note">停止两项服务后可修改设备名称</p>}
      <form id="local-instance-config" className="local-service-form" onSubmit={(event) => { void save(event) }}>
        <fieldset disabled={!engine.ready || !engine.url || engine.running || engine.busy}>
          <Field label="设备名称" htmlFor="local-device-name"><Input id="local-device-name" placeholder="例如：工作电脑" value={deviceName} disabled={portDraft !== null} onChange={(event) => setDraft(event.target.value)} /></Field>
          <Field label="配置目录" htmlFor="local-data-directory" help="由应用固定管理，确保本机服务的启停和数据归属一致。"><Input id="local-data-directory" readOnly value={engine.dataDirectory} placeholder="由应用管理" /></Field>
        </fieldset>
        {engine.version && <Field label="程序版本" htmlFor="local-engine-version"><Input id="local-engine-version" readOnly value={`Syncthing ${engine.version}`} /></Field>}
        {engine.deviceId && <div className="local-service-facts"><Button variant="outline" type="button" onClick={() => pushDialog({ kind: 'show-id', target: engine.deviceId })}>显示设备 ID</Button></div>}
        {error && <p className="instance-form-error" role="alert">{error}</p>}
      </form>
    </section>
    <footer className="local-config-footer">
      <div className="local-instance-link">
          {localInstance ? <Link to="/instances">在服务实例中查看 <span aria-hidden="true">→</span></Link> : <><div><strong>本机服务尚未加入服务实例</strong><p>{engine.webRunning ? '添加后可像管理其他服务一样切换和查看。' : '启动 Web 管理服务后可添加为服务实例。'}</p></div><Button disabled={!engine.webRunning || engine.busy} loading={pendingAction === 'save'} onClick={() => { void addLocal() }}>添加为服务实例</Button></>}
      </div>
      <div className="page-actions local-service-save">
        {draft !== null && <span>有未保存的更改</span>}
        {draft !== null && <>
          <Button variant="secondary" type="button" disabled={engine.busy} onClick={() => { setDraft(null); setError('') }}>放弃更改</Button>
          <Button type="submit" form="local-instance-config" disabled={!engine.url || engine.running || engine.busy} loading={pendingAction === 'save'}>保存更改</Button>
        </>}
      </div>
    </footer>
    {blocker.state === 'blocked' && <AppDialog title="有未保存的本机配置" onClose={blocker.reset}><DialogBody>离开此页会放弃未保存的设备名称和端口。</DialogBody><DialogFooter><ConfirmButtons onCancel={blocker.reset} onOk={blocker.proceed} cancelText="继续编辑" okText="离开此页" okDisabled={engine.busy} /></DialogFooter></AppDialog>}
  </section>
}
