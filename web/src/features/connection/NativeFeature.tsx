import { openExternal } from '@/lib/env'
import { nativeGuiUrl } from '@/services/runtime'
import { Button } from '@/components/ui/button'

export function NativeFeature({ title }: { title: string }) {
  return <div className="flex flex-col items-start gap-3 rounded-md border border-border bg-surface-2 p-5">
    <h3 className="text-sm font-medium">{title}尚未接入</h3>
    <p className="text-sm text-muted-foreground">请在 Syncthing 原生管理界面查看和操作。</p>
    <Button size="sm" variant="secondary" onClick={() => { void openExternal(nativeGuiUrl()) }}>打开原生管理界面</Button>
  </div>
}
