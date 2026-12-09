import { useId } from 'react'
import type { DeviceKind } from '@/lib/types'

export function FolderIllustration({ className = '' }: { className?: string }) {
  const gradientId = useId()
  return (
    <svg className={className} viewBox="0 0 120 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${gradientId}-back`} x1="19" y1="12" x2="94" y2="91" gradientUnits="userSpaceOnUse"><stop stopColor="#60676A" /><stop offset=".5" stopColor="#343C3F" /><stop offset="1" stopColor="#20282C" /></linearGradient>
        <linearGradient id={`${gradientId}-front`} x1="61" y1="43" x2="79" y2="94" gradientUnits="userSpaceOnUse"><stop stopColor="#4D5659" /><stop offset="1" stopColor="#20282C" /></linearGradient>
        <filter id={`${gradientId}-shadow`} x="0" y="0" width="120" height="110" filterUnits="userSpaceOnUse"><feDropShadow dx="0" dy="3" stdDeviation="2" floodOpacity=".12" /></filter>
      </defs>
      <g filter={`url(#${gradientId}-shadow)`}>
        <path d="M12 23a7 7 0 0 1 7-7h28l12 14h33a7 7 0 0 1 7 7v48a7 7 0 0 1-7 7H19a7 7 0 0 1-7-7Z" fill={`url(#${gradientId}-back)`} />
        <path d="M16 21a4 4 0 0 1 4-3h25" stroke="#7C8385" strokeOpacity=".35" />
        <rect x="34" y="44" width="76" height="49" rx="6" fill={`url(#${gradientId}-front)`} />
        <path d="M40 45h64" stroke="#899194" strokeOpacity=".18" />
      </g>
    </svg>
  )
}

export function DeviceIllustration({ kind = 'desktop', className = '', laptop = false }: { kind?: DeviceKind; className?: string; laptop?: boolean }) {
  const gradientId = useId()
  return (
    <svg className={className} viewBox="0 0 120 100" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${gradientId}-body`} x1="22" y1="10" x2="101" y2="90" gradientUnits="userSpaceOnUse"><stop stopColor="#626C70" /><stop offset=".4" stopColor="#343E43" /><stop offset="1" stopColor="#202A2E" /></linearGradient>
        <linearGradient id={`${gradientId}-screen`} x1="30" y1="17" x2="78" y2="77" gradientUnits="userSpaceOnUse"><stop stopColor="#354A54" /><stop offset="1" stopColor="#111C23" /></linearGradient>
        <linearGradient id={`${gradientId}-metal`} x1="60" y1="67" x2="60" y2="93" gradientUnits="userSpaceOnUse"><stop stopColor="#B3BABD" /><stop offset="1" stopColor="#636C71" /></linearGradient>
      </defs>
      {kind === 'nas' ? <>
        <path d="m18 22 17-10 70 7v65l-18 7-69-5Z" fill={`url(#${gradientId}-body)`} />
        <path d="m18 22 69 5 18-8-70-7Z" fill="#687176" />
        <path d="m87 27 18-8v65l-18 7Z" fill="#202B30" />
        <rect x="52" y="31" width="13" height="48" rx="2" fill="#172328" stroke="#475256" strokeWidth="2" />
        <rect x="69" y="32" width="12" height="48" rx="2" fill="#172328" stroke="#475256" strokeWidth="2" />
        <circle cx="43" cy="35" r="1.4" fill="#66AD88" /><path d="M24 77h17" stroke="#7E898D" strokeOpacity=".3" />
      </> : kind === 'phone' || kind === 'tablet' ? <>
        <rect x={kind === 'tablet' ? 28 : 39} y="7" width={kind === 'tablet' ? 65 : 43} height="86" rx="7" fill={`url(#${gradientId}-body)`} />
        <rect x={kind === 'tablet' ? 32 : 43} y="13" width={kind === 'tablet' ? 57 : 35} height="69" rx="3" fill={`url(#${gradientId}-screen)`} />
        <path d="M52 11h16" stroke="#131C20" strokeWidth="2" /><circle cx="60" cy="87" r="2" fill="#7D888D" />
      </> : laptop ? <>
        <rect x="18" y="17" width="84" height="61" rx="4" fill={`url(#${gradientId}-body)`} />
        <rect x="22" y="21" width="76" height="51" rx="2" fill={`url(#${gradientId}-screen)`} />
        <path d="M18 78h84l12 7c0 3-2 4-5 4H11c-3 0-5-1-5-4Z" fill={`url(#${gradientId}-body)`} />
        <path d="M49 80h22l4 3H45Z" fill="#687378" /><path d="M12 86h96" stroke="#687378" strokeOpacity=".5" />
      </> : <>
        <rect x="13" y="14" width="94" height="64" rx="4" fill={`url(#${gradientId}-body)`} />
        <rect x="17" y="18" width="86" height="51" rx="2" fill={`url(#${gradientId}-screen)`} />
        <path d="M13 70h94v4a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4Z" fill={`url(#${gradientId}-metal)`} />
        <path d="m51 78-3 11h24l-3-11Z" fill={`url(#${gradientId}-metal)`} /><path d="M42 91h36" stroke="#9EA7AC" strokeWidth="3" strokeLinecap="round" />
      </>}
    </svg>
  )
}
