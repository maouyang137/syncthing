import { useState, type FormEvent } from 'react'
import { applyScenario, useIsLive } from '@/store/app'
import { resetUiForScenario } from '@/store/ui'
import { BrandMark, Icon } from '@/components/shared/icons'
import { DeviceIllustration, FolderIllustration } from '@/components/shared/Illustrations'
import { Field } from '@/components/shared/layout'
import { ReviewEntry } from '@/features/review/ReviewPanel'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { isTauri, openExternal } from '@/lib/env'
import { normalizeUrl, savedAddress } from '@/services/connection'
import { connectService, useService } from '@/services/runtime'

export function LoginPage() {
  const live = useIsLive()
  const service = useService()
  const [url, setUrl] = useState(savedAddress)
  const [apiKey, setApiKey] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showKey, setShowKey] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (loading || service.status === 'connecting') return
    if (!live) { applyScenario('S1'); resetUiForScenario(); return }
    setLoading(true)
    setError('')
    try {
      await connectService({ url, apiKey }, remember)
      resetUiForScenario()
    } catch (error) { setError(error instanceof Error ? error.message : '连接失败，请重试') }
    finally { setLoading(false) }
  }
  const pending = loading || service.status === 'connecting' || (live && !service.ready)

  return (
    <section className="connect-page" aria-label="连接 Syncthing">
      <aside className="connect-intro">
        <div className="connect-brand"><BrandMark /><span>Syncthing</span></div>
        <div className="connect-message"><h2>让文件在设备间同步</h2><p>连接你的 Syncthing 服务，管理文件夹与设备。</p></div>
        <div className="connect-illustration"><DeviceIllustration laptop /><span /><FolderIllustration /><span /><DeviceIllustration kind="nas" /></div>
      </aside>
      <div className="connect-form-area">
        <div className="connect-title"><h1>连接 Syncthing</h1><p>请先启动 Syncthing 服务</p></div>
        <form className="connect-form" onSubmit={(event) => { void submit(event) }}>
          {(error || service.error) && <p role="alert" className="rounded-sm bg-destructive-soft px-4 py-3 text-sm text-destructive">{error || service.error}</p>}
          <Field label="服务地址" htmlFor="connection-url">
            <Input id="connection-url" type="url" autoComplete="url" required value={url} disabled={pending} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:8384" />
          </Field>
          <Field label="API Key" htmlFor="connection-key">
            <div className="connection-key-input"><Input id="connection-key" type={showKey ? 'text' : 'password'} autoComplete="off" required value={apiKey} disabled={pending} onChange={(e) => setApiKey(e.target.value)} /><button type="button" aria-label={showKey ? '隐藏 API Key' : '显示 API Key'} aria-pressed={showKey} onClick={() => setShowKey(!showKey)}><Icon name={showKey ? 'eyeOff' : 'eye'} /></button></div>
            <details className="connection-key-help"><summary>在哪里获取 API 密钥？</summary><p>在 Syncthing 原生管理界面的「设置 → 通用 → API 密钥」中复制，再粘贴到这里。</p></details>
          </Field>
          <label htmlFor="connection-remember" className="connect-remember">
            <Checkbox id="connection-remember" checked={remember} disabled={pending} onCheckedChange={(v) => setRemember(v === true)} />
            <span>{isTauri ? '记住连接' : '在当前标签页记住连接'}
              <small>{isTauri ? '密钥在本机加密保存' : '服务地址保存在本机，密钥随标签页会话保留。'}</small>
            </span>
          </label>
          <Button type="submit" loading={pending} disabled={pending || (!apiKey.trim() && live)} className="connect-submit">{pending ? '正在连接…' : live ? '连接服务' : '进入演示'}</Button>
        </form>
        <p className="connect-native">在原生管理界面的设置中获取 API 密钥 <button type="button" className="text-link" onClick={() => { try { void openExternal(normalizeUrl(url)) } catch { setError('请先填写有效的服务地址') } }}><Icon name="globe" />打开管理界面</button></p>
      </div>
      {!live && <ReviewEntry login />}
    </section>
  )
}
