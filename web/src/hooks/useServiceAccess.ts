import { useIsLive } from '@/store/app'
import { useService } from '@/services/runtime'
import { useEngine } from '@/services/engine'
import { useInstances } from '@/services/instances'

export function useServiceAccess() {
  const live = useIsLive()
  const status = useService((state) => state.status)
  const busy = useService((state) => state.busy)
  const engineBusy = useEngine((state) => state.busy)
  const switching = useInstances((state) => state.switching)
  const offline = live && status !== 'connected'
  return { offline, canWrite: !offline && !busy && (!live || (!engineBusy && !switching)) }
}
