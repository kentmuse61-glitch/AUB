import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuthStore } from '../store/authStore.js'
import { useUiStore } from '../store/uiStore.js'
import { useAdminStore } from '../store/adminStore.js'

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'visibilitychange']

/**
 * Idle session watchdog.
 *  - Tracks real user activity (pointer, keyboard, wheel, touch).
 *  - Fires `onWarn` `idleWarningMs` before the deadline so the UI can offer
 *    "Stay signed in".
 *  - Calls `authStore.lock()` at `idleTimeoutMs`, wiping in-memory tokens.
 *
 * The callbacks are read through a ref on purpose. Any unrelated re-render of
 * the shell would otherwise tear the interval down and re-arm it with a fresh
 * `last` timestamp — which quietly makes the deadline unreachable while the app
 * is polling or refetching, the exact situation an idle timeout exists for.
 */
export function useIdleLogout({ onWarn, onLock, enabled = true } = {}) {
  const [secondsLeft, setSecondsLeft] = useState(null)
  const warned = useRef(false)
  const minutes = useAdminStore((s) => s.settings.idleMinutes)
  const timeoutMs = minutes * 60_000
  const warningMs = useUiStore((s) => s.idleWarningMs)

  const callbacks = useRef({ onWarn, onLock })

  // Synced after render, so the watchdog below never depends on the identity of
  // the callbacks it was handed.
  useEffect(() => {
    callbacks.current = { onWarn, onLock }
  })

  useEffect(() => {
    if (!enabled) return undefined
    if (useAuthStore.getState().status !== 'authenticated') return undefined

    let last = Date.now()

    const touch = () => {
      last = Date.now()
      warned.current = false
      setSecondsLeft(null)
      useAuthStore.getState().touch()
    }

    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, touch, { passive: true }))

    const tick = setInterval(() => {
      const idleFor = Date.now() - Math.max(last, useAuthStore.getState().lastActivityAt)
      const remaining = Math.max(0, Math.round((timeoutMs - idleFor) / 1000))

      if (idleFor >= timeoutMs - warningMs && idleFor < timeoutMs) {
        if (!warned.current) {
          warned.current = true
          callbacks.current.onWarn?.(remaining)
        }
        setSecondsLeft(remaining)
        return
      }

      if (idleFor >= timeoutMs) {
        clearInterval(tick)
        ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, touch))
        useAuthStore.getState().lock('idle')
        callbacks.current.onLock?.()
        toast.warning('Signed out for your security', {
          description: `You were inactive for ${minutes} minute${minutes === 1 ? '' : 's'}. Unlock to continue.`,
        })
      }
    }, 1000)

    return () => {
      clearInterval(tick)
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, touch))
    }
  }, [enabled, timeoutMs, warningMs, minutes])

  /** User tapped "Stay signed in". */
  const extend = () => {
    warned.current = false
    setSecondsLeft(null)
    useAuthStore.getState().touch()
  }

  return { secondsLeft, extend }
}

export default useIdleLogout
