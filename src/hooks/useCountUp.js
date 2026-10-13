import { useEffect, useRef, useState } from 'react'

/**
 * Animated number ramp. Respects `prefers-reduced-motion` by snapping to the
 * final value, and cancels cleanly on unmount.
 */
export function useCountUp(target = 0, { duration = 900, decimals = 2, start = 0, enabled = true } = {}) {
  const [value, setValue] = useState(enabled ? start : target)
  const fromRef = useRef(start)
  const rafRef = useRef(null)

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const to = Number(target) || 0
    if (!enabled || reduce) {
      // Snap straight to the target: the initial state already tracks it.
      fromRef.current = to
      return
    }

    const from = fromRef.current
    const delta = to - from
    if (delta === 0) return

    const startTime = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration)
      // easeOutExpo — feels fast off the mark, settles gently
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
      const next = from + delta * eased
      setValue(Number(next.toFixed(decimals)))
      if (t < 1) rafRef.current = requestAnimationFrame(tick)
      else fromRef.current = to
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [target, duration, decimals, enabled])

  return value
}

export default useCountUp
