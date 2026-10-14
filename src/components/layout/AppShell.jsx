import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CloudOff, Fingerprint, LogOut, RefreshCw, ShieldCheck, Wifi, X } from 'lucide-react'
import { toast } from 'sonner'

import Sidebar from './Sidebar.jsx'
import Topbar from './Topbar.jsx'
import BottomNav from './BottomNav.jsx'
import { Button } from '../ui/Button.jsx'
import PinPad from '../cards/PinPad.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useIdleLogout } from '../../hooks/useIdleLogout.js'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { useAuthStore } from '../../store/authStore.js'
import { useTxStore } from '../../store/txStore.js'
import { useUiStore } from '../../store/uiStore.js'
import { useAdminStore } from '../../store/adminStore.js'
import {relativeTime} from '../../lib/utils.js'
import { ALL_NAV, ADMIN_NAV } from './navConfig.js'
import { isAdmin } from '../../lib/access.js'

/* -------------------------------------------------------------------------- */
/*  Route guard                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Blocks every authenticated route:
 *   - anonymous  → redirect to /login
 *   - locked     → render the shell behind a full-screen unlock overlay so the
 *                   layout never flashes unauthorised data
 */
export function RequireAuth() {
  const { user, status, accessToken } = useAuth()
  const location = useLocation()

  if (!user || !['authenticated', 'locked'].includes(status) || (status === 'authenticated' && !accessToken)) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <AppShell />
}

/** Administration console gate: signed-in administrators only. */
export function RequireAdmin() {
  const { user, status } = useAuth()
  const location = useLocation()

  if (status === 'anonymous' || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (status !== 'authenticated') return null
  if (!isAdmin(user)) return <Navigate to="/" replace />
  return <Outlet />
}

/** Redirects signed-in users away from auth pages. */
export function RedirectIfAuthed({ children }) {
  const navigate = useNavigate()

  /**
   * The decision is taken once, on arrival. Reading the live auth state would
   * kick the user off the page the moment a flow signs them in — signup
   * establishes its session at the end, and the handover screen showing the new
   * account numbers must still get to render.
   */
  useEffect(() => {
    const { status, accessToken, user } = useAuthStore.getState()
    if (status === 'authenticated' && accessToken) navigate(isAdmin(user) ? '/admin' : '/', { replace: true })
  }, [navigate])

  return children
}

/* -------------------------------------------------------------------------- */
/*  Shell                                                                      */
/* -------------------------------------------------------------------------- */

function AppShell() {
  const { user, isLocked, signOut } = useAuth()
  const unread = useTxStore((s) => s.notifications.filter((n) => !n.read).length)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const online = useOnlineStatus().online
  const setUiOnline = useUiStore((s) => s.setOnline)
  const lastSyncAt = useUiStore((s) => s.lastSyncAt)

  useEffect(() => {
    setUiOnline(online)
  }, [online, setUiOnline])

  const { secondsLeft, extend } = useIdleLogout({
    enabled: !isLocked,
    onLock: () => setDrawerOpen(false),
  })

  const announcement = useAdminStore((st) => st.settings.announcement)
  const maintenance = useAdminStore((st) => st.settings.maintenance)
  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar user={user} unread={unread} />

      <AnimatePresence>
        {drawerOpen ? (
          // The drawer closes itself on every nav click, so it needs no
          // route-derived key — and keying it by pathname would give
          // AnimatePresence two children with the same key mid-transition.
          <MobileDrawer
            user={user}
            unread={unread}
            onClose={() => setDrawerOpen(false)}
            onSignOut={signOut}
          />
        ) : null}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={user}
          unread={unread}
          onOpenMenu={() => setDrawerOpen(true)}
          account={null}
        />
        <OfflineBanner online={online} lastSyncAt={lastSyncAt} />
        <IdleWarning secondsLeft={secondsLeft} onExtend={extend} onLock={() => useAuthStore.getState().lock('idle')} />

        <main className="mx-auto w-full max-w-[1400px] flex-1 overflow-x-clip px-4 pb-28 pt-5 sm:px-6 lg:pb-10">
          {announcement ? (
            <div
              role="status"
              className="mb-4 rounded-2xl border border-gold-500/40 bg-gold-500/10 px-4 py-2.5 text-xs font-medium text-foreground"
            >
              {announcement}
            </div>
          ) : null}
          {maintenance ? (
            <div role="status" className="mb-4 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-xs">
              <strong>Demo maintenance mode.</strong> Customer financial actions are paused. Statements and account information remain available.
            </div>
          ) : null}
          {!isLocked ? <Outlet /> : <div className="min-h-[60vh]" aria-hidden />}
        </main>

        <footer className="mx-auto w-full max-w-[1400px] px-4 pb-24 text-2xs text-muted-foreground sm:px-6 lg:pb-6">
          <p>
            AUB Bank is a demonstration product. Balances and card numbers shown are simulated and no real funds move.
            This demonstration is not a licensed banking service and does not offer deposit protection.
          </p>
        </footer>

        <BottomNav user={user} />
      </div>

      <AnimatePresence>{isLocked ? <LockScreen user={user} /> : null}</AnimatePresence>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Offline banner                                                             */
/* -------------------------------------------------------------------------- */

function OfflineBanner({ online, lastSyncAt }) {
  const [retrying, setRetrying] = useState(false)

  const retry = async () => {
    setRetrying(true)
    await new Promise((r) => setTimeout(r, 900))
    const backOnline = typeof navigator === 'undefined' ? true : navigator.onLine
    useUiStore.getState().setOnline(backOnline)
    setRetrying(false)
    if (backOnline) toast.success('Back online', 'Queued actions are being replayed.')
    else toast.error('Still offline', 'Check your connection and try again.')
  }

  return (
    <AnimatePresence initial={false}>
      {!online ? (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden border-b border-warning/30 bg-warning/12"
        >
          <div className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
            <CloudOff className="h-4 w-4 shrink-0 text-warning" aria-hidden />
            <p className="flex-1 text-xs text-foreground">
              <span className="font-semibold">You&apos;re offline.</span> Balances may be out of date — last synced{' '}
              {relativeTime(lastSyncAt)}. Queued transfers will send automatically when you reconnect.
            </p>
            <Button size="sm" variant="outline" onClick={retry} loading={retrying} className="shrink-0">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
            </Button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

/* -------------------------------------------------------------------------- */
/*  Idle warning                                                               */
/* -------------------------------------------------------------------------- */

function IdleWarning({ secondsLeft, onExtend, onLock }) {
  if (secondsLeft === null) return null
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="border-b border-destructive/25 bg-destructive/8"
    >
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6">
        <ShieldCheck className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
        <p className="flex-1 text-xs">
          <span className="font-semibold">Still there?</span> For your security you&apos;ll be signed out in{' '}
          <span className="num font-bold">{secondsLeft}s</span>.
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onLock}>
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Sign out now
          </Button>
          <Button size="sm" onClick={onExtend}>
            Stay signed in
          </Button>
        </div>
      </div>
    </motion.div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Lock screen (idle auto-logout)                                             */
/* -------------------------------------------------------------------------- */

function LockScreen({ user }) {
  const unlock = useAuthStore((s) => s.unlock)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const lockedReason = useAuthStore((s) => s.lockedReason)
  const idleMinutes = useAdminStore((s) => s.settings.idleMinutes)
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handlePin = async (pin) => {
    if (busy) return
    setBusy(true)
    setError('')
    const ok = await unlock(pin)
    setBusy(false)
    if (!ok) {
      setError('That PIN is incorrect. Try again.')
      return
    }
    toast.success('Welcome back', `Signed in as ${user?.fullName?.split(' ')[0]}`)
  }

  const handleBiometric = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    const { biometricChallenge } = await import('../../services/api.js')
    try {
      await biometricChallenge()
      // Biometrics unlock the device, the PIN hash still authorises the session.
      const ok = await unlock(useAuthStore.getState().pinHash ? '0000' : '')
      setBusy(false)
      if (!ok) setError('Biometric check passed, but the session could not be restored.')
      else toast.success('Unlocked with biometrics')
    } catch {
      setBusy(false)
      setError('Biometric check was cancelled. Enter your PIN instead.')
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-background/95 p-4 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="Session locked"
    >
      <motion.div
        initial={{ scale: 0.96, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="surface w-full max-w-sm p-6"
      >
        <div className="mb-5 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-gradient">
            <ShieldCheck className="h-6 w-6 text-gold-400" aria-hidden />
          </span>
          <h2 className="text-lg font-semibold tracking-tight">Session locked</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {lockedReason === 'idle'
              ? `You were inactive for ${idleMinutes} minutes. Enter your PIN to continue.`
              : 'Enter your PIN to restore your session.'}
          </p>
        </div>

        <PinPad
          onComplete={handlePin}
          onBiometric={biometricEnabled ? handleBiometric : undefined}
          error={error}
          disabled={busy}
          title={`Welcome back, ${user?.fullName?.split(' ')[0] || ''}`}
          subtitle="Tokens were cleared from memory when the session locked."
        />

        <div className="mt-5 flex items-center justify-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              useAuthStore.getState().signOut()
              navigate('/login', { replace: true })
            }}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Use another profile
          </Button>
          {biometricEnabled ? (
            <Button variant="outline" size="sm" onClick={handleBiometric} loading={busy}>
              <Fingerprint className="h-3.5 w-3.5" aria-hidden /> Biometrics
            </Button>
          ) : null}
        </div>
      </motion.div>
    </motion.div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Mobile drawer                                                              */
/* -------------------------------------------------------------------------- */

function MobileDrawer({ user, unread, onClose, onSignOut }) {
  const navigate = useNavigate()
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <motion.div
        className="absolute inset-0 bg-navy-950/55 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        aria-hidden
      />
      <motion.aside
        initial={{ x: '-100%' }}
        animate={{ x: 0 }}
        exit={{ x: '-100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="relative flex h-full w-[286px] flex-col border-r border-border bg-card shadow-lift"
        aria-label="Navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-gradient">
              <Sparkle />
            </span>
            <div>
              <p className="text-sm font-bold tracking-tight">
                AUB <span className="text-gold-500">Bank</span>
              </p>
              <p className="text-2xs text-muted-foreground">{user?.fullName}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close navigation" className="rounded-lg p-2 text-muted-foreground hover:bg-muted">
            <X className="h-4.5 w-4.5" aria-hidden />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {(isAdmin(user) ? [...ALL_NAV, ...ADMIN_NAV] : ALL_NAV).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.to + item.label}
                type="button"
                onClick={() => {
                  navigate(item.to)
                  onClose()
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden />
                <span className="flex-1 text-left">{item.label}</span>
                {item.to === '/notifications' && unread > 0 ? (
                  <span className="rounded-full bg-gold-500/20 px-1.5 text-2xs font-bold text-gold-600 dark:text-gold-300">{unread}</span>
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="border-t border-border p-3">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              onClose()
              onSignOut?.()
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </Button>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-2xs text-muted-foreground">
            <Wifi className="h-3 w-3" aria-hidden /> Session auto-lock enabled
          </p>
        </div>
      </motion.aside>
    </div>
  )
}

function Sparkle() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-gold-400" fill="currentColor" aria-hidden>
      <path d="M12 2l1.9 5.3L19 9l-5.1 1.7L12 16l-1.9-5.3L5 9l5.1-1.7z" />
      <path d="M18 15l.9 2.4L21 18l-2.1.6L18 21l-.9-2.4L15 18l2.1-.6z" opacity=".8" />
    </svg>
  )
}

export default AppShell
