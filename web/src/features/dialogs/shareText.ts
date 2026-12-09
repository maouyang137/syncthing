/* 分享设备 ID 的文案：邮件 / 短信 */
import { deviceName, getData } from '@/store/app'

/** target 为空时分享本机 */
export function shareText(kind: 'mail' | 'sms', target?: string): { subject: string; body: string } {
  const data = getData()
  const id = target || data.id
  const name = target ? deviceName(target) : data.name
  if (kind === 'sms') {
    return {
      subject: '',
      body: `我的 Syncthing 设备 ID：${id}（${name}）。请在「添加远程设备」里粘贴这个 ID。`,
    }
  }
  return {
    subject: `我的 Syncthing 设备 ID（${name}）`,
    body: `你好，\n\n这是我的 Syncthing 设备 ID，请把它添加为远程设备：\n\n${id}\n\n设备名：${name}\n\n添加后告诉我，我也把你加进来。`,
  }
}
