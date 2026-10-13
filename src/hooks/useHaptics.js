import { useCallback } from 'react'

const PATTERNS = {
  tap: 8,
  press: 14,
  success: [12, 40, 22],
  error: [30, 60, 30],
  select: 5,
  heavy: 28,
}

/**
 * Haptic feedback with graceful degradation.
 * `navigator.vibrate` is absent on iOS Safari and most desktops — every call is
 * a no-op there, so callers never need to feature-detect.
 */
export function useHaptics(enabled = true) {
  return useCallback(
    (pattern = 'tap') => {
      if (!enabled) return
      try {
        const value = PATTERNS[pattern] ?? pattern
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(value)
        }
      } catch {
        /* vibration is a progressive enhancement — never throw */
      }
    },
    [enabled],
  )
}

export default useHaptics
