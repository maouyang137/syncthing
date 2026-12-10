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
    <div className="overview-devices-table-wrap">
      <table className="overview-devices-table">
        <thead><tr><th scope="col">设备名称</th><th scope="col">状态</th></tr></thead>
        <tbody>{system.devices.slice(0, 3).map((device) => {
          const online = !offline && isDeviceOnline(device)
          return <tr key={device.id}>
            <td><button type="button" className="overview-device-name" onClick={() => navigate(`/device/${encodeURIComponent(device.id)}`)}><Icon name={DEVICE_ICONS[device.kind || 'desktop']} /><span>{device.name || shortId(device.id)}</span></button></td>
            <td><span className={`instance-status ${online ? 'connected' : 'offline'}`}><i className="service-dot" />{offline ? '上次在线' : device.paused ? '已暂停' : online ? '在线' : '离线'}</span></td>
          </tr>
        })}</tbody>
      </table>
    </div>
  </section>
}
