import { useCallback, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore.js'
import { useUserStore } from '../store/userStore.js'
import { useTxStore } from '../store/txStore.js'
import { DEMO_PIN } from '../services/api.js'

/**
 * Convenience wrapper over authStore. Also hydrates the user/tx stores on
 * authentication so the dashboard never renders an empty shell.
 */
export function useAuth() {
  const navigate = useNavigate()
  const store = useAuthStore()
  const { user, status, accessToken } = store

  useEffect(() => {
    if (status === 'authenticated' && user?.id) {
      useUserStore.getState().loadAccounts(user.id)
      useTxStore.getState().hydrate(user.id)
    }
  }, [status, user?.id])

  const signOut = useCallback(
    (to = '/login') => {
      useUserStore.getState().reset()
      useTxStore.getState().reset()
      useAuthStore.getState().signOut()
      navigate(to, { replace: true })
    },
    [navigate],
  )

  return useMemo(
    () => ({
      ...store,
      isAuthenticated: status === 'authenticated' && Boolean(accessToken),
      isLocked: status === 'locked',
      signOut,
      DEMO_PIN,
    }),
    [store, accessToken, status, signOut],
  )
}

/** True while an authenticated session exists. */
export function useIsAuthenticated() {
  const status = useAuthStore((s) => s.status)
  const accessToken = useAuthStore((s) => s.accessToken)
  return status === 'authenticated' && Boolean(accessToken)
}
