/* 设置 · 忽略的设备 / 忽略的文件夹：列出条目并可取消忽略（原型忽略分类） */
import { useSystem, deviceName } from '@/store/app'
import { fmtTime } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/shared/icons'
import { unignore } from './actions'
import { SetCard } from './parts'

export function IgnoredPane({ cat }: { cat: 'ignored-devices' | 'ignored-folders' }) {
  const data = useSystem()
  const isDev = cat === 'ignored-devices'
  const list = isDev ? data.ignored.devices : data.ignored.folders

  return (
    <SetCard title={isDev ? '忽略的设备' : '忽略的文件夹'}>
      {!list.length ? (
        <div
          role="status"
          className="flex flex-col items-center gap-3 px-6 py-12 text-center text-muted-foreground"
        >
          <span className="flex size-12 items-center justify-center rounded-lg bg-surface-3 text-foreground-2">
            <Icon name={isDev ? 'devices' : 'folderOpen'} className="size-6" />
          </span>
          <h3 className="font-medium">{isDev ? '暂无忽略的设备' : '暂无忽略的文件夹'}</h3>
        </div>
      ) : (
        list.map((x, i) => (
          <div
            key={x.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 border-t border-border-soft px-5 py-3 min-h-[52px] max-lg:grid-cols-1 max-lg:gap-3 max-lg:p-4"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">{('name' in x ? x.name : x.label) || x.id}</span>
              <p className="text-xs leading-normal text-muted-foreground">
                <span className="mono">{x.id}</span>
                {'from' in x && x.from ? ' · 来自 ' + deviceName(x.from) : ''}
                {' · '}
                {fmtTime(x.at)} · {x.source || '手动'}
              </p>
            </div>
            <div className="flex w-[400px] max-w-full min-w-0 flex-none items-center justify-end gap-3 max-lg:w-full max-lg:justify-start">
              <Button variant="secondary" size="sm" onClick={() => unignore(cat, i)}>
                取消忽略
              </Button>
            </div>
          </div>
        ))
      )}
    </SetCard>
  )
}
