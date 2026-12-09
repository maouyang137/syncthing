export const INSTANCE_RELOAD_KEY = 'syncthing.instance.reload'

export function reloadWorkspace(name: string, path = '/') {
  sessionStorage.setItem(INSTANCE_RELOAD_KEY, JSON.stringify({ name, at: Date.now() }))
  window.history.replaceState(null, '', '#' + path)
  window.location.reload()
}

export function pendingWorkspaceName(): string {
  try {
    const value = JSON.parse(sessionStorage.getItem(INSTANCE_RELOAD_KEY) || 'null')
    return value && typeof value.name === 'string' && Date.now() - value.at < 30000 ? value.name : ''
  } catch { return '' }
}
