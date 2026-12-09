import { useEffect, useState, type FormEvent } from 'react'
import { applyScenario, useIsLive } from '@/store/app'
import { resetUiForScenario, toast } from '@/store/ui'
import { BrandMark, Icon } from '@/components/shared/icons'
import { DeviceIllustration, FolderIllustration } from '@/components/shared/Illustrations'
import { Field } from '@/components/shared/layout'
import { ReviewEntry } from '@/features/review/ReviewPanel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { initializeAuth, loginManager, useAuth } from '@/services/auth'

export function LoginPage() {
  const live = useIsLive()
  const auth = useAuth()
  const create = live && auth.ready && !auth.configured
  const [username, setUsername] = useState(() => localStorage.getItem('syncthing.manager.username') || '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const pending = loading || (live && !auth.ready)
  useEffect(() => {
    if (live && auth.error) toast(auth.error, undefined, 'error')
  }, [live, auth.error])
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    if (!live) { applyScenario('S1'); resetUiForScenario(); return }
    if (create && password !== confirmation) { toast('两次输入的密码不一致', undefined, 'error'); return }
    setLoading(true)
    try {
      if (auth.error) {
        await initializeAuth()
        const current = useAuth.getState()
        if (current.error) throw new Error(current.error)
        if (!current.configured && !create) { toast('首次使用，请先创建管理员账号'); return }
      }
      await loginManager(username, password, create)
      resetUiForScenario()
    }
    catch (error) { toast(error instanceof Error ? error.message : '登录失败，请重试', undefined, 'error') }
    finally { setLoading(false) }
  }
  return (
    <section className="connect-page" aria-label="登录管理端">
      <aside className="connect-intro">
        <div className="connect-brand"><BrandMark /><span>Syncthing</span></div>
        <div className="connect-message"><h2>让文件在设备间同步</h2><p>登录管理端，启动本机同步服务，管理文件夹与设备。</p></div>
        <div className="connect-illustration"><DeviceIllustration laptop /><span /><FolderIllustration /><span /><DeviceIllustration kind="nas" /></div>
      </aside>
      <div className="connect-form-area">
        <div className="connect-title"><h1>{create ? '创建管理员' : '登录 Syncthing'}</h1><p>{create ? '首次使用，设置你的本地管理账号' : '登录后管理你的同步服务'}</p></div>
        <form className="connect-form manager-login" onSubmit={(event) => { void submit(event) }}>
          <Field label="用户名" htmlFor="manager-username">
            <Input id="manager-username" placeholder="请输入用户名" autoComplete="username" required maxLength={64} value={username} disabled={pending} onChange={(event) => setUsername(event.target.value)} />
          </Field>
          <Field label="密码" htmlFor="manager-password">
            <div className="connection-key-input"><Input id="manager-password" placeholder="请输入密码" type={showPassword ? 'text' : 'password'} autoComplete={create ? 'new-password' : 'current-password'} required minLength={create ? 8 : undefined} maxLength={1024} value={password} disabled={pending} onChange={(event) => setPassword(event.target.value)} /><button type="button" aria-label={showPassword ? '隐藏密码' : '显示密码'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}><Icon name={showPassword ? 'eyeOff' : 'eye'} /></button></div>
            {create && <p className="auth-help">至少 8 个字符，请设置独立的管理密码。</p>}
          </Field>
          {create && <Field label="确认密码" htmlFor="manager-confirm-password"><Input id="manager-confirm-password" placeholder="请再次输入密码" type="password" autoComplete="new-password" required value={confirmation} disabled={pending} onChange={(event) => setConfirmation(event.target.value)} /></Field>}
          <Button type="submit" loading={pending} disabled={pending} aria-busy={pending} className="connect-submit">{create ? '创建账号并登录' : live ? '登录' : '进入演示'}</Button>
        </form>
      </div>
      {!live && <ReviewEntry login />}
    </section>
  )
}
