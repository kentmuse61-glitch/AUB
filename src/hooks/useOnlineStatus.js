import { useEffect, useState } from 'react'
import { useUiStore } from '../store/uiStore.js'

/**
 * Tracks connectivity and mirrors it into uiStore so the offline banner and the
 * retry queue can react without prop drilling.
 */
export function useOnlineStatus() {
  const online = useUiStore((s) => s.online)
  const setOnline = useUiStore((s) => s.setOnline)
  const [navigatorOnline, setNavigatorOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))

  useEffect(() => {
    const up = () => {
      setNavigatorOnline(true)
      setOnline(true)
    }
    const down = () => {
      setNavigatorOnline(false)
      setOnline(false)
    }
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [setOnline])

  return { online: online && navigatorOnline }
}

export default useOnlineStatus
