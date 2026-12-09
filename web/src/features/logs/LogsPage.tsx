import { useEffect, useRef, useState } from 'react'
import { getData, mutate, useSystem, useIsLive } from '@/store/app'
import { toast } from '@/store/ui'
import { isTauri, saveTextExport } from '@/lib/env'
import { formatLogExport } from '@/lib/export'
import { nativeGuiUrl } from '@/services/runtime'
import { ExternalLink } from '@/components/shared/ExternalLink'
import { PageHeader, SearchField } from '@/components/shared/PageHeader'
import { Icon } from '@/components/shared/icons'
import { SimpleSelect } from '@/components/shared/select'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { setLogFollow, setLogUi, useLogStore, resetLogSource } from './logStore'

export function LogsPage() {
  const system = useSystem()
  const live = useIsLive()
  const query = useLogStore((state) => state.query)
  const level = useLogStore((state) => state.level)
  const limit = useLogStore((state) => state.limit)
  const follow = useLogStore((state) => state.follow)
  const manualPause = useLogStore((state) => state.manualPause)
  const [exporting, setExporting] = useState(false)
  const outputRef = useRef<HTMLDivElement>(null)
  const matching = system.logs.filter((entry) => (level === 'all' || entry.lv === level) && entry.m.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const visible = matching.slice(-limit)
  useEffect(() => { if (follow && outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight }, [follow, system.logs, query, level, limit])
  const download = async () => {
    setExporting(true)
    try { const data = getData(); if (await saveTextExport('logs', formatLogExport(data.logs, data))) toast(isTauri ? '日志已保存' : '日志已开始下载') }
    catch { toast('日志导出失败，请重试或检查保存位置') }
    finally { setExporting(false) }
  }
  const clearView = () => {
    mutate((state) => { state.data.logs = [] })
    resetLogSource()
    toast(live ? '已清空当前视图，下次刷新会重新读取服务日志' : '演示日志已清空')
  }
  return (
    <section className="section logs-page">
      <PageHeader
        title="服务日志"
        description={live ? '查看 Syncthing 服务返回的运行记录' : '查看演示日志，内容为示例数据'}
        actions={<Button variant="secondary" loading={exporting} disabled={exporting} onClick={() => { void download() }}><Icon name="download" />导出日志</Button>}
      />
      <div className="logs-tab-row">
        <span>运行日志</span>
        <ExternalLink href={live ? nativeGuiUrl() : 'https://docs.syncthing.net/users/debugging.html'} className="text-link">
          调试设施：在原生界面中管理 →
        </ExternalLink>
      </div>
      <div className="logs-toolbar">
        <SearchField value={query} onChange={(value) => setLogUi({ query: value })} placeholder="搜索日志内容" />
        <SimpleSelect value={level} onValueChange={(value) => setLogUi({ level: value })} label="日志级别" options={['all', '调试', '信息', '警告', '错误'].map((value) => ({ value: value as typeof level, label: value === 'all' ? '全部级别' : value }))} />
        <SimpleSelect value={String(limit)} onValueChange={(value) => setLogUi({ limit: Number(value) })} label="日志行数" options={[50, 100, 200, 500].map((count) => ({ value: String(count), label: `最近 ${count} 条` }))} />
        <label className="logs-follow"><Switch checked={follow} onCheckedChange={(value) => setLogFollow(value, true)} />自动滚动</label>
      </div>
      <div className="logs-table">
        <div className="log-table-head"><span>时间</span><span>级别</span><span>内容</span></div>
        <div
          ref={outputRef}
          role="log"
          aria-label="日志内容"
          aria-live={follow ? 'polite' : 'off'}
          tabIndex={0}
          className="log-output"
          onKeyDown={(event) => {
            if (event.key.toLowerCase() === 'c' && !event.ctrlKey && !event.metaKey && !event.altKey) {
              event.preventDefault()
              setLogFollow(!follow, true)
            }
          }}
          onScroll={(event) => {
            if (manualPause) return
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget
            const remaining = scrollHeight - scrollTop - clientHeight
            if (follow && remaining > 32) setLogFollow(false)
            else if (!follow && remaining <= 8) setLogFollow(true)
          }}
        >
          {visible.map((entry, index) => (
            <div className="log-row" key={`${entry.at}-${index}`}>
              <time dateTime={entry.at} title={entry.at}>{new Date(entry.at).toLocaleTimeString('zh-CN', { hour12: false })}</time>
              <span className={`log-level log-${entry.lv}`}>{entry.lv}</span>
              <span>{entry.m}</span>
            </div>
          ))}
          {!visible.length && <div className="empty-content">{system.logs.length ? '没有匹配的日志' : '暂无日志'}</div>}
        </div>
        <footer className="log-table-footer">
          <div>
            <span>显示 {visible.length} 条记录{matching.length > visible.length ? `，共 ${matching.length} 条匹配` : ''}</span>
            <button type="button" className="text-link" onClick={clearView}>清空当前视图</button>
          </div>
          <p><Icon name="info" />{live ? '日志来自当前连接的 Syncthing 服务' : '日志来自演示数据'}</p>
        </footer>
      </div>
    </section>
  )
}
