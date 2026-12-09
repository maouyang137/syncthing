import { useState, type FormEvent } from 'react'
import { applyScenario, useIsLive } from '@/store/app'
import { resetUiForScenario } from '@/store/ui'
import { BrandMark } from '@/components/shared/icons'
import { Field } from '@/components/shared/layout'
import { ReviewEntry } from '@/features/review/ReviewPanel'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { isTauri } from '@/lib/env'
import { savedAddress } from '@/services/connection'
import { connectService, useService } from '@/services/runtime'

export function LoginPage() {
  const live = useIsLive()
  const service = useService()
  const [url, setUrl] = useState(savedAddress)
  const [apiKey, setApiKey] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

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
    <section className="grid min-h-dvh place-items-center bg-background p-6" aria-label="连接 Syncthing">
      <div className="flex w-[440px] max-w-full flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandMark className="size-14" />
          <h1>连接 Syncthing</h1>
          <p className="text-sm text-muted-foreground">连接已运行的 Syncthing，管理设备和同步文件夹。</p>
        </div>
        <form className="card flex flex-col gap-5 p-6 text-card-foreground" onSubmit={(event) => { void submit(event) }}>
          {(error || service.error) && <p role="alert" className="rounded-sm bg-destructive-soft px-4 py-3 text-sm text-destructive">{error || service.error}</p>}
          <Field label="服务地址" htmlFor="connection-url" help="Syncthing 管理界面的 HTTP 或 HTTPS 地址。">
            <Input id="connection-url" type="url" autoComplete="url" required value={url} disabled={pending} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:8384" />
          </Field>
          <Field label="API Key" htmlFor="connection-key" help="在 Syncthing 原生管理界面的「设置 → 通用 → API 密钥」中获取。">
            <Input id="connection-key" type="password" autoComplete="off" required value={apiKey} disabled={pending} onChange={(e) => setApiKey(e.target.value)} />
          </Field>
          <label htmlFor="connection-remember" className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox id="connection-remember" checked={remember} disabled={pending} onCheckedChange={(v) => setRemember(v === true)} />
            <span>{isTauri ? '记住连接（密钥在本机加密保存）' : '在当前标签页记住连接'}
              {!isTauri && <small className="mt-1 block text-muted-foreground">服务地址保存在本机，密钥随标签页会话保留。</small>}
            </span>
          </label>
          <Button type="submit" loading={pending} disabled={!apiKey.trim() && live} className="w-full">{pending ? '正在连接…' : live ? '连接' : '进入演示'}</Button>
        </form>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">本应用管理已有的 Syncthing 服务。请先启动服务，再填写连接信息。</p>
      </div>
      {!live && <ReviewEntry login />}
    </section>
  )
}
