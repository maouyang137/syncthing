import { dismissToast, useUiStore } from '@/store/ui'
import { CircleAlert } from 'lucide-react'

/** 顶部 message；错误会使用明确的错误状态和图标。 */
export function Toaster() {
  const item = useUiStore((s) => s.toast)
  if (!item) return null
  return (
    <div key={item.id} className={`toast toast-${item.type}`} role={item.type === 'error' ? 'alert' : 'status'}>
      {item.type === 'error' && <CircleAlert aria-hidden="true" className="toast-icon" />}
      {item.message}
      {item.action && (
        <button
          type="button"
          onClick={() => {
            const run = item.action?.run
            dismissToast()
            run?.()
          }}
        >
          {item.action.label}
        </button>
      )}
    </div>
  )
}
