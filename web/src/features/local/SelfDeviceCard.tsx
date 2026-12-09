import { useSystem } from '@/store/app'
import { useUiStore, toggleUnit } from '@/store/ui'
import { fmtBytes, fmtCount, fmtRate } from '@/lib/format'
import { isDeviceOnline } from '@/lib/status'
import { useServiceAccess } from '@/hooks/useServiceAccess'
import { DeviceIllustration } from '@/components/shared/Illustrations'

export function SelfDeviceCard() {
  const system = useSystem()
  const unit = useUiStore((state) => state.unit)
  const { offline } = useServiceAccess()
  const online = system.devices.filter(isDeviceOnline).length
  return <section className="self-summary" aria-label="本机同步汇总">
    <div className="self-identity"><DeviceIllustration laptop /><div><h2>{system.name}</h2><p>{fmtCount(system.localFiles)} 个文件 · {fmtBytes(system.localBytes)}</p></div></div>
    <div className="summary-fact"><span>文件夹</span><strong>{system.folders.length}</strong></div>
    <div className="summary-fact"><span>{offline ? '上次在线' : '在线设备'}</span><strong>{online} / {system.devices.length}</strong></div>
    <button type="button" title="切换传输速率单位" className="summary-rates" onClick={toggleUnit}>接收 <b>{offline ? '—' : fmtRate(system.downRate, unit)}</b> · 发送 <b>{offline ? '—' : fmtRate(system.upRate, unit)}</b></button>
  </section>
}
