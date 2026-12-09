import { useNavigate } from 'react-router-dom'
import { useIsLive, useSystem } from '@/store/app'
import { isDeviceOnline } from '@/lib/status'
import { shortId } from '@/lib/format'
import { Icon, type IconName } from '@/components/shared/icons'
import { useServiceAccess } from '@/hooks/useServiceAccess'

const DEVICE_ICONS: Record<string, IconName> = { nas: 'server', desktop: 'monitor', phone: 'phone', tablet: 'tablet' }

export function RemoteDevicesStrip() {
  const system = useSystem()
  const live = useIsLive()
  const navigate = useNavigate()
  const { offline } = useServiceAccess()
  return <section className="remote-strip">
    <div className="section-heading"><h2>{offline ? '上次设备状态' : live ? '对端设备' : '远程设备'}</h2><button className="text-link" onClick={() => navigate('/devices')}>查看全部设备 <span aria-hidden="true">→</span></button></div>
    <div className="remote-chips">{system.devices.slice(0, 3).map((device) => <button type="button" key={device.id} onClick={() => navigate(`/device/${encodeURIComponent(device.id)}`)}><Icon name={DEVICE_ICONS[device.kind || 'desktop']} /><span>{device.name || shortId(device.id)} · <span className={!offline && isDeviceOnline(device) ? 'text-ok' : 'text-muted-foreground'}>{offline ? '上次' : ''}{device.paused ? '已暂停' : isDeviceOnline(device) ? '在线' : '离线'}</span></span></button>)}</div>
    <p className="refresh-note">{offline ? '服务恢复后将自动刷新' : system.source ? '每 5 秒刷新' : '演示数据'}</p>
  </section>
}
