import { useCallback } from 'react'
import { toast } from 'sonner'
import { useHaptics } from './useHaptics.js'

/**
 * Toast helper that pairs every notification with the matching haptic pattern.
 * Wraps `sonner` so the app has exactly one place that decides how feedback
 * feels, and so the copy stays consistent.
 */
export function useToast() {
  const haptic = useHaptics()

  const success = useCallback(
    (message, description) => {
      haptic('success')
      return toast.success(message, description ? { description } : undefined)
    },
    [haptic],
  )

  const error = useCallback(
    (message, description) => {
      haptic('error')
      return toast.error(message, description ? { description } : undefined)
    },
    [haptic],
  )

  const info = useCallback((message, description) => {
    haptic('select')
    return toast.info(message, description ? { description } : undefined)
  }, [haptic])

  const warning = useCallback((message, description) => {
    haptic('press')
    return toast.warning(message, description ? { description } : undefined)
  }, [haptic])

  const promise = useCallback(
    (promiseValue, messages) => {
      haptic('press')
      return toast.promise(promiseValue, messages)
    },
    [haptic],
  )

  return { toast, success, error, info, warning, promise }
}

export default useToast
