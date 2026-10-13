import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Pull-to-refresh for the dashboard and transaction list.
 *
 * Only activates when the scroll container is at the very top and the gesture
 * starts downward, so it never fights normal scrolling. Touch-only: desktop and
 * tablet users get the explicit refresh button instead.
 */
export function usePullToRefresh(onRefresh, { threshold = 72, max = 120, disabled = false } = {}) {
  const [distance, setDistance] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startY = useRef(null)
  const pulling = useRef(false)

  const reset = useCallback(() => {
    setDistance(0)
    startY.current = null
    pulling.current = false
  }, [])

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return undefined

    const onStart = (event) => {
      if (window.scrollY > 4) {
        startY.current = null
        return
      }
      startY.current = event.touches[0].clientY
      pulling.current = true
    }

    const onMove = (event) => {
      if (!pulling.current || startY.current === null) return
      const delta = event.touches[0].clientY - startY.current
      if (delta <= 0) {
        setDistance(0)
        return
      }
      // Rubber-band: resistance grows as you pull further.
      const damped = Math.min(max, delta * 0.45)
      setDistance(damped)
      if (damped > 12) event.preventDefault()
    }

    const onEnd = async () => {
      if (!pulling.current) return
      pulling.current = false
      const triggered = distance >= threshold
      setDistance(0)
      startY.current = null
      if (triggered && !refreshing) {
        setRefreshing(true)
        try {
          await onRefresh?.()
        } finally {
          setRefreshing(false)
        }
      }
    }

    const opts = { passive: false }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, opts)
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', reset)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove, opts)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', reset)
    }
  }, [disabled, distance, max, onRefresh, refreshing, reset, threshold])

  const triggerRefresh = useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await onRefresh?.()
    } finally {
      setRefreshing(false)
    }
  }, [onRefresh, refreshing])

  return { distance, refreshing, threshold, triggerRefresh }
}

export default usePullToRefresh
