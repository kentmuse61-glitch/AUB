import { useEffect, useState } from 'react'

/**
 * A render-stable clock.
 *
 * `Date.now()` inside render is an impure read — the same props can produce
 * different output, which breaks memoisation and React's strict-mode double
 * render. This hook captures the timestamp once (and optionally refreshes it on
 * an interval) so derived values like "last 30 days" stay consistent.
 */
export function useNow(intervalMs = 0) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!intervalMs) return undefined
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}

/** Start of the current day, as a stable timestamp. */
export function useStartOfToday() {
  const now = useNow()
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export default useNow
