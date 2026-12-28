import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { PageHeader, SearchField } from '@/components/shared/PageHeader'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, MenuIcon } from '@/components/ui/dropdown-menu'
import { activateInstance, refreshInstances, removeInstance, testInstance as testSavedInstance, useInstances } from '@/services/instances'
import { confirm, toast } from '@/store/ui'
import { copyText } from '@/lib/clipboard'

export function InstancesPage() {
  const navigate = useNavigate()
  const { ready, error, instances, activeId, switching } = useInstances()
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!ready) void refreshInstances().catch((error) => toast(error instanceof Error ? error.message : '无法读取服务实例', undefined, 'error'))
  }, [ready])

  const filtered = useMemo(() => instances.filter((instance) => `${instance.name} ${instance.url}`.toLowerCase().includes(query.trim().toLowerCase())), [instances, query])
  const retry = async (id: string) => {
    try { await testSavedInstance({ name: '', url: '', apiKey: '' }, id); await refreshInstances() }
    catch (error) { toast(error instanceof Error ? error.message : '无法连接服务实例', undefined, 'error') }
  }
  const askRemove = (id: string, name: string) => confirm({
    title: '移除服务实例',
    danger: true,
    body: <p>从此应用中移除「{name}」及其保存的凭证？该 Syncthing 服务与其中的数据不会被删除。</p>,
    okText: '移除实例',
    onOk: () => { void removeInstance(id) },
  })

  return <section className="section instances-page">
    <PageHeader title="服务实例" description="添加服务地址，集中管理你的 Syncthing 实例" actions={<Button onClick={() => navigate('/instances/new')}><Icon name="plus" />添加实例</Button>} />
    {error && <p role="alert" className="instance-form-error">{error}<Button variant="ghost" onClick={() => { void refreshInstances().catch((error) => toast(error instanceof Error ? error.message : '读取失败', undefined, 'error')) }}>重试</Button></p>}
    {!ready ? <div className="skel"><div className="k" /><div className="k h-32" /></div> : instances.length === 0 ? <div className="instances-empty card">
      <span><Icon name="server" /></span>
      <h2>还没有服务实例</h2>
      <p>输入 Syncthing 管理地址并验证 API Key。添加本机服务也可以从本机配置页快捷完成。</p>
      <div className="page-actions">
        <Button onClick={() => navigate('/instances/new')}><Icon name="plus" />添加服务实例</Button>
        <Button variant="secondary" onClick={() => navigate('/local-service')}>配置本机服务</Button>
      </div>
    </div> : <>
      <div className="instance-toolbar">
        <p>已添加 {instances.length} 个实例</p>
        <SearchField value={query} onChange={setQuery} placeholder="搜索名称或服务地址" />
      </div>
      <div className="instances-table-wrap">
        <table className="instances-table">
          <thead><tr><th scope="col">实例名称</th><th scope="col">服务地址</th><th scope="col">连接状态</th><th scope="col">操作</th></tr></thead>
          <tbody>
            {filtered.map((instance) => <tr key={instance.id} className={instance.id === activeId ? 'is-current' : undefined}>
              <td><div className="instance-name"><Icon name="server" /><div><strong>{instance.name}</strong>{instance.id === activeId && <span>当前使用</span>}</div></div></td>
              <td data-label="服务地址"><div className="instance-address-cell"><code className="instance-url" title={instance.url}>{instance.url}</code><button type="button" aria-label={`复制${instance.name}的服务地址`} onClick={() => { void copyText(instance.url, '已复制服务地址') }}><Icon name="copy" /></button></div></td>
              <td data-label="连接状态"><span className={`instance-status ${instance.status}`}>{instance.status === 'connected' ? <i className="service-dot" /> : <Icon name="alert" />}{instance.status === 'connected' ? '可连接' : '无法连接'}</span></td>
              <td><div className="instance-actions">
                {instance.status === 'offline' && <Button variant="ghost" size="sm" disabled={switching} onClick={() => { void retry(instance.id) }}>重试</Button>}
                {instance.id === activeId
                  ? <Button variant="ghost" size="sm" onClick={() => navigate('/')}>进入工作区</Button>
                  : instance.status === 'connected' && <Button variant="outline" size="sm" disabled={switching} onClick={() => { void activateInstance(instance.id) }}>切换到此实例</Button>}
                <Button variant="ghost" size="sm" onClick={() => navigate(`/instances/${encodeURIComponent(instance.id)}/edit`)}>编辑</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`${instance.name}的更多操作`}><Icon name="more" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => askRemove(instance.id, instance.name)}><MenuIcon name="trash" className="text-destructive" />移除连接</DropdownMenuItem></DropdownMenuContent>
                </DropdownMenu>
              </div></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!filtered.length && <div className="empty-content" role="status"><h3>没有匹配的实例</h3><p>试试其他名称或地址。</p></div>}
      <aside className="instance-note"><Icon name="info" /><p>切换只改变当前管理对象，其他实例及其同步任务继续运行。移除连接不会删除远端数据。</p><Link to="/local-service">本机服务配置</Link></aside>
    </>}
  </section>
}
