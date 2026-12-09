import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { hashCode } from '@/lib/hash'
import { cn } from '@/lib/utils'
import { Icon, type IconName } from './icons'

/* Identicon：由设备 ID 确定性生成的 5×5 对称图案 */

function identiconCells(id: string, size: number) {
  const h1 = hashCode(id)
  const h2 = hashCode(id + 'x')
  const cells = 5
  const cw = size / (cells + 2)
  const rects: ReactNode[] = []
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < 3; x++) {
      const bit = (h1 >> (y * 3 + x)) & 1
      const bit2 = (h2 >> (y * 3 + x)) & 1
      if (!bit && !bit2) continue
      const fill = `hsl(${h2 % 360} 55% ${bit ? 42 : 58}%)`
      const top = (y + 1) * cw
      rects.push(
        <rect key={`${x}-${y}-l`} x={(cells - x) * cw} y={top} width={cw} height={cw} fill={fill} />,
        <rect key={`${x}-${y}-r`} x={(x + 1) * cw} y={top} width={cw} height={cw} fill={fill} />,
      )
    }
  }
  return { rects, bg: `hsl(${h1 % 360} 40% 90%)` }
}

export function Identicon({ id, size = 40, className }: { id: string; size?: number; className?: string }) {
  const { rects, bg } = useMemo(() => identiconCells(id, size), [id, size])
  return (
    <svg
      className={cn('block shrink-0', className)}
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      aria-hidden="true"
    >
      <rect width={size} height={size} rx={size * 0.2} fill={bg} />
      {rects}
    </svg>
  )
}

/* 设备类型图标：已知类型用按 ID 取色的色块 + 设备图形，否则用 identicon */

const KIND_ICON: Record<string, IconName> = { desktop: 'laptop', phone: 'phone', tablet: 'tablet', nas: 'server' }
const KIND_LABEL: Record<string, string> = { desktop: '电脑', phone: '手机', tablet: '平板', nas: 'NAS' }
const KIND_SIZE: Record<number, number> = { 20: 12, 24: 14, 32: 18, 48: 26 }

export function DeviceIcon({
  id,
  kind,
  size = 32,
  round = false,
  glyph: glyphSize,
  className,
}: {
  id: string
  kind?: string
  size?: number
  /** 20px 的圆形变体（勾选列表里用） */
  round?: boolean
  /** 覆盖色块里图形的边长（默认按 size 取：32 → 18，48 → 26） */
  glyph?: number
  className?: string
}) {
  if (!kind) {
    return <Identicon id={id} size={size} className={cn(round ? 'rounded-full' : 'rounded-md', className)} />
  }
  const hue = hashCode(id) % 360
  const glyph = glyphSize ?? KIND_SIZE[size] ?? Math.round(size * 0.56)
  return (
    <span
      title={KIND_LABEL[kind]}
      aria-hidden="true"
      style={{ '--h': hue, width: size, height: size } as CSSProperties}
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        round ? 'rounded-full' : 'rounded-md',
        'bg-[hsl(var(--h)_45%_92%)] text-[hsl(var(--h)_45%_32%)] dark:bg-[hsl(var(--h)_35%_22%)] dark:text-[hsl(var(--h)_50%_78%)]',
        className,
      )}
    >
      <Icon name={KIND_ICON[kind] ?? 'devices'} style={{ width: glyph, height: glyph }} />
    </span>
  )
}

/* 可扫描的设备 ID 二维码，保留标准要求的四模块静区。 */
export function DeviceIdQr({ id, className }: { id: string; className?: string }) {
  return (
    <QRCodeSVG
      value={id}
      size={200}
      level="M"
      marginSize={4}
      bgColor="#fff"
      fgColor="#111"
      role="img"
      aria-label="设备 ID 二维码"
      title="设备 ID 二维码"
      className={className}
    />
  )
}
