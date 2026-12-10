import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { Field } from '@/components/shared/layout'
import { PageHeader } from '@/components/shared/PageHeader'
import { Icon } from '@/components/shared/icons'
import { AppDialog, ConfirmButtons, DialogBody, DialogFooter } from '@/components/shared/AppDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { saveInstance, testInstance, useInstances, type InstanceProbe, type ServiceInstance } from '@/services/instances'
import { toast } from '@/store/ui'

export function InstanceFormPage() {
  const { instanceId } = useParams()
  const instances = useInstances((state) => state.instances)
  const ready = useInstances((state) => state.ready)
  const existing = instanceId ? instances.find((instance) => instance.id === instanceId) : undefined
  if (instanceId && !ready) return <div className="skel"><div className="k" /><div className="k h-32" /></div>
  if (instanceId && !existing) return <Navigate to="/instances" replace />
  return <InstanceForm key={instanceId || 'new'} existing={existing} />
}

function InstanceForm({ existing }: { existing?: ServiceInstance }) {
  const instanceId = existing?.id
  const navigate = useNavigate()
  const [name, setName] = useState(existing?.name || '')
  const [url, setUrl] = useState(existing?.url || '')
  const [apiKey, setApiKey] = useState('')
  const [probe, setProbe] = useState<InstanceProbe | null>(null)
  const [testedDraft, setTestedDraft] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const saving = useRef(false)
  const edit = !!instanceId
  const draftKey = useMemo(() => JSON.stringify([name, url, apiKey]), [name, url, apiKey])
  const tested = !!probe && testedDraft === draftKey
  const dirty = name !== (existing?.name || '') || url !== (existing?.url || '') || apiKey !== ''
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saving.current && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => {
    if (!dirty && !working) return
    const prevent = (event: Event) => { if (!saving.current) event.preventDefault() }
    window.addEventListener('beforeunload', prevent)
    window.addEventListener('before-instance-switch', prevent)
    return () => { window.removeEventListener('beforeunload', prevent); window.removeEventListener('before-instance-switch', prevent) }
  }, [dirty, working])

  const test = async () => {
    if (working) return
    setWorking(true)
    setError('')
    setProbe(null)
    setTestedDraft('')
    try {
      const result = await testInstance({ name, url, apiKey }, instanceId)
      setProbe(result)
      setTestedDraft(draftKey)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法连接 Syncthing 服务')
    } finally { setWorking(false) }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!tested || working) return
    setWorking(true)
    saving.current = true
    setError('')
    try {
      await saveInstance({ name, url, apiKey }, instanceId)
      toast(edit ? '服务实例已更新' : '服务实例已添加')
      navigate('/instances', { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法保存服务实例')
    } finally { saving.current = false; setWorking(false) }
  }

  const invalidate = () => { setProbe(null); setTestedDraft(''); setError('') }

  return <section className="section instance-form-page">
    <nav aria-label="面包屑" className="breadcrumbs"><Link to="/instances">服务实例</Link><span>/</span><span>{edit ? '编辑实例' : '添加实例'}</span></nav>
    <PageHeader title={edit ? '编辑服务实例' : '添加服务实例'} description="输入 Syncthing 的管理地址" />
    <form className="instance-form" onSubmit={(event) => { void save(event) }}>
      <fieldset disabled={working}>
        <Field label="服务地址" htmlFor="instance-url" required help="填写该实例的 Syncthing 管理地址，例如 http://192.168.1.20:8384。">
          <Input id="instance-url" type="url" required placeholder="https://syncthing.example:8384" value={url} onChange={(event) => { setUrl(event.target.value); invalidate() }} />
        </Field>
        <Field label="显示名称" htmlFor="instance-name" help="可选；留空时使用 Syncthing 设备名。">
          <Input id="instance-name" autoComplete="off" placeholder={probe?.name || existing?.name || '例如：家庭 NAS'} value={name} onChange={(event) => { setName(event.target.value); invalidate() }} />
        </Field>
      </fieldset>
      <Collapsible className="instance-auth" defaultOpen>
        <CollapsibleTrigger className="instance-auth-trigger"><Icon name="chev" /><span>连接认证</span><span className="instance-auth-rule" /></CollapsibleTrigger>
        <CollapsibleContent className="instance-auth-content">
          <Field label="API Key" htmlFor="instance-api-key" required={!edit} help={edit ? '留空表示不更换当前凭证。' : '从 Syncthing 的操作 → 设置 → 常规中获取。凭证会加密保存在本机。'}>
            <Input id="instance-api-key" type="password" autoComplete="new-password" required={!edit} placeholder={edit ? '留空保持当前凭证' : '输入 API Key'} value={apiKey} onChange={(event) => { setApiKey(event.target.value); invalidate() }} />
          </Field>
        </CollapsibleContent>
      </Collapsible>
      <div className="instance-form-test">
        <Button type="button" variant="secondary" loading={working} disabled={working || !url || (!edit && !apiKey)} onClick={() => { void test() }}><Icon name="refresh" />{tested ? '重新测试' : '测试连接'}</Button>
        {tested && probe && <div className="instance-probe-success" role="status"><Icon name="check" /><div><strong>连接成功</strong><span>{probe.name}{probe.version ? ` · Syncthing ${probe.version}` : ''}</span><small>认证通过，可以保存此实例</small></div></div>}
        {error && <p className="instance-form-error" role="alert">{error}</p>}
      </div>
      <footer className="instance-form-footer">
        <Button type="button" variant="secondary" disabled={working} onClick={() => navigate('/instances')}>取消</Button>
        <Button type="submit" loading={working} disabled={!tested || working}><Icon name="check" />保存实例</Button>
      </footer>
      {!edit && <p className="instance-form-note">保存后可在服务实例列表中切换，不会自动更换当前工作区。</p>}
    </form>
    {blocker.state === 'blocked' && <AppDialog title="有未保存的实例连接" onClose={blocker.reset}><DialogBody>离开此页会放弃尚未保存的地址、名称与凭证。</DialogBody><DialogFooter><ConfirmButtons onCancel={blocker.reset} onOk={blocker.proceed} cancelText="继续编辑" okText="离开此页" okDisabled={working} /></DialogFooter></AppDialog>}
  </section>
}
