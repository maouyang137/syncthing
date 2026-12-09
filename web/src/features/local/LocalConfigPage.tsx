import { useEffect, useState, type FormEvent } from 'react'
import { useBlocker, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Icon } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { addLocalInstance, activateInstance, refreshInstances, useInstances } from '@/services/instances'
import { engineAction, refreshEngine, saveLocalConfig, useEngine } from '@/services/engine'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/shared/layout'
import { AppDialog, ConfirmButtons, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { reloadWorkspace } from '@/services/workspace'
import { confirm, pushDialog, toast } from '@/store/ui'

export function LocalConfigPage() {
  const navigate = useNavigate()
  const engine = useEngine()
  const { activeId, instances } = useInstances()
  const localInstance = instances.find((instance) => engine.url && instance.url === engine.url)
  const [draft, setDraft] = useState<{ deviceName: string; url: string } | null>(null)
  const [error, setError] = useState('')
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
    if (!dirty || engine.busy) return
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
  }

  const stop = () => confirm({
    title: '停止本机同步服务',
    danger: true,
    body: <p>本机文件同步将暂停。其他服务实例上的同步任务不会受影响。</p>,
    okText: '停止服务',
    onOk: () => { void engineAction('stop') },
  })

  const operate = async (action: 'start' | 'restart') => {
    const succeeded = await engineAction(action)
    if (!succeeded) return
    if (action === 'restart') toast('本机服务已重启')
  }

  const isConnected = engine.running
  return <section className="section local-config-page">
    <PageHeader title="本机" description="配置这台电脑上由应用管理的 Syncthing 服务；它与当前选择的服务实例相互独立。" />
    <section className="local-service-card" aria-label="本机 Syncthing 服务">
      <div className="local-service-heading">
        <span className="local-service-icon"><Icon name="monitor" /></span>
        <div><h2>{engine.deviceName || '本机 Syncthing'}</h2><span className={`instance-status ${isConnected ? 'connected' : 'offline'}`}><i className="service-dot" />{!engine.ready ? '检查中' : isConnected ? '运行中' : '已停止'}</span></div>
        <div className="local-service-controls">
          {isConnected
            ? <><Button variant="secondary" loading={engine.busy} disabled={engine.busy} onClick={() => { void operate('restart') }}><Icon name="restart" />重启</Button><Button variant="danger-outline" loading={engine.busy} disabled={engine.busy} onClick={stop}><Icon name="power" />停止服务</Button></>
            : <Button loading={engine.busy} disabled={!engine.ready || engine.busy || !engine.installed} onClick={() => { void operate('start') }}><Icon name="play" />启动服务</Button>}
          <Button variant="ghost" disabled={engine.busy} onClick={() => { void refreshEngine() }}>刷新状态</Button>
        </div>
      </div>
      {engine.error && <p className="local-service-error" role="alert">{engine.error}</p>}
      {engine.ready && !engine.installed && <p className="local-service-error" role="alert">未找到 Syncthing 引擎。请使用完整客户端，或在项目中运行 npm run prepare:engine。</p>}
      <form className="local-service-form" onSubmit={(event) => { void save(event) }}>
        <fieldset disabled={!engine.running || engine.busy}>
          <Field label="设备名称" htmlFor="local-device-name"><Input id="local-device-name" value={deviceName} onChange={(event) => setDraft({ deviceName: event.target.value, url })} /></Field>
          <Field label="管理地址" htmlFor="local-gui-url" help="仅在本机回环地址监听，格式为 http://127.0.0.1:端口。"><Input id="local-gui-url" type="url" required value={url} onChange={(event) => setDraft({ deviceName, url: event.target.value })} /></Field>
        </fieldset>
        <div className="local-service-facts">
        <div><span>配置目录</span><strong title={engine.dataDirectory}>{engine.dataDirectory || '由应用管理'}</strong><small>由应用固定管理，确保本机服务的启停和数据归属一致。</small></div>
        {engine.version && <div><span>程序版本</span><strong>Syncthing {engine.version}</strong></div>}
        </div>
        {error && <p className="instance-form-error" role="alert">{error}</p>}
        <div className="page-actions local-service-save"><span>{engine.running ? dirty ? '有未保存的更改' : '本机配置已保存' : '启动服务后可以修改配置'}</span><Button variant="secondary" type="button" disabled={!dirty || engine.busy} onClick={() => { setDraft(null); setError('') }}>放弃更改</Button><Button type="submit" disabled={!dirty || !engine.running || engine.busy} loading={engine.busy}>保存更改</Button></div>
      </form>
      {engine.deviceId && <div className="local-service-device-id"><span>设备 ID</span><code>{engine.deviceId}</code><Button variant="ghost" size="sm" onClick={() => pushDialog({ kind: 'show-id', target: engine.deviceId })}>显示完整 ID</Button></div>}
      {isConnected && <div className="local-instance-link">
        <div><strong>{localInstance ? '已添加到服务实例' : '本机服务尚未加入实例列表'}</strong><p>{localInstance ? localInstance.name : '添加后可以像管理其他实例一样查看此服务。'}</p></div>
        {localInstance
          ? <Button variant="secondary" onClick={() => localInstance.id === activeId ? navigate('/instances') : void activateInstance(localInstance.id)}>{localInstance.id === activeId ? '管理服务实例' : '切换到本机服务'}</Button>
          : <Button onClick={() => { void addLocalInstance().catch((error) => toast(error instanceof Error ? error.message : '无法添加本机服务', undefined, 'error')) }}>添加为服务实例</Button>}
      </div>}
    </section>
    <aside className="local-config-note"><Icon name="info" /><p>此处的启动、停止和配置目录只作用于本机服务。切换服务实例不会启动或停止任何同步服务。</p></aside>
    {blocker.state === 'blocked' && <AppDialog title="有未保存的本机配置" onClose={blocker.reset}><DialogBody>离开此页会放弃未保存的设备名称与管理地址。</DialogBody><DialogFooter><ConfirmButtons onCancel={blocker.reset} onOk={blocker.proceed} cancelText="继续编辑" okText="离开此页" okDisabled={engine.busy} /></DialogFooter></AppDialog>}
  </section>
}
