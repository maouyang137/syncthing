import { useIsLive } from '@/store/app'
import { useService } from '@/services/runtime'

export function useServiceAccess() {
  const live = useIsLive()
  const status = useService((state) => state.status)
  const busy = useService((state) => state.busy)
  const offline = live && status !== 'connected'
  return { offline, canWrite: !offline && !busy }
}
