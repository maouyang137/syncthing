import { dismissToast, useUiStore } from '@/store/ui'

/** 主区底部居中的提示条；带动作时停留更久（见 store/ui.ts 的 toast） */
export function Toaster() {
  const item = useUiStore((s) => s.toast)
  if (!item) return null
  return (
    <div className="toast" role="status">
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
