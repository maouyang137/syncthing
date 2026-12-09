import { openExternal } from '@/lib/env'
import { nativeGuiUrl } from '@/services/runtime'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'

export function NativeFeature({ title }: { title: string }) {
  return <div className="native-feature">
    <span className="native-feature-icon"><Icon name="file" /></span>
    <div><h3>{title}</h3><p>请在 Syncthing 原生管理界面中查看和操作。</p></div>
    <Button variant="secondary" onClick={() => { void openExternal(nativeGuiUrl() || 'https://docs.syncthing.net/') }}>打开原生界面</Button>
  </div>
}
