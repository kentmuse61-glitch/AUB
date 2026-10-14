import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Fingerprint, Info, Lock, ShieldCheck, Sparkles, User } from 'lucide-react'
import { toast } from 'sonner'

import { AuthFrame } from './Signup.jsx'
import { Button } from '../../components/ui/Button.jsx'
import Input from '../../components/ui/Input.jsx'
import { Switch } from '../../components/ui/primitives.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useAdminStore } from '../../store/adminStore.js'
import { useTxStore } from '../../store/txStore.js'
import { login, DEMO_PIN, biometricChallenge } from '../../services/api.js'
import { seedUsers } from '../../services/mockData.js'
import {isEmail, isPhone} from '../../lib/validate.js'
import { cn } from '../../lib/utils.js'

/**
 * Phone or email + 4-digit masked PIN.
 * A successful credential check either signs straight in (trusted device) or
 * routes to /verify-otp for a one-time passcode.
 */
export default function Login() {
  const idleMinutes = useAdminStore((s) => s.settings.idleMinutes)
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from || '/'
  const establishSession = useAuthStore((s) => s.establishSession)

  const [identifier, setIdentifier] = useState('')
  const [pin, setPin] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [biometricBusy, setBiometricBusy] = useState(false)

  const identifierValid = isEmail(identifier) || isPhone(identifier)

  const submit = async (event) => {
    event.preventDefault()
    const next = {}
    if (!identifier.trim()) next.identifier = 'Enter your email or phone number'
    else if (!identifierValid) next.identifier = 'Enter a valid email or Ghana mobile number'
    if (pin.length !== 4) next.pin = 'Enter your 4-digit PIN'
    setErrors(next)
    if (Object.keys(next).length || busy) return

    setBusy(true)
    try {
      const { user, requiresOtp } = await login({
        identifier,
        pin,
        rememberDevice: remember,
        deviceId: `device-${navigator.userAgent.slice(0, 24)}`,
      })

      if (requiresOtp) {
        useAuthStore.getState().setOnboardingDraft({ pendingUser: user, pin, rememberDevice: remember, from })
        navigate('/verify-otp', { state: { destination: user.phone, purpose: 'login' } })
        return
      }

      useUserStore.setState({ kycTier: user.kycTier, kycStatus: user.kycStatus })
      useTxStore.getState().hydrate(user.id)
      await establishSession(user, { pin, rememberDevice: remember })
      toast.success('Signed in', `Welcome back, ${user.fullName.split(' ')[0]}`)
      navigate(user.role === 'admin' ? '/admin' : from, { replace: true })
    } catch (error) {
      setErrors({ pin: error.message })
      setPin('')
      if (error.code === 'LOCKED') toast.error('Account locked', error.message)
    } finally {
      setBusy(false)
    }
  }

  const biometric = async () => {
    setBiometricBusy(true)
    try {
      await biometricChallenge()
      // Biometrics prove possession of the device; the PIN still unlocks the vault.
      setPin(DEMO_PIN)
      setIdentifier((prev) => prev || seedUsers[0].email)
      toast.info('Device verified', 'Confirm with your PIN to continue.')
    } catch (error) {
      toast.error('Biometric failed', error.message)
    } finally {
      setBiometricBusy(false)
    }
  }

  const quickFill = (user) => {
    setIdentifier(user.email)
    setPin(DEMO_PIN)
    setErrors({})
    toast.info('Demo credentials filled', `PIN is ${DEMO_PIN} for every sample profile.`)
  }

  return (
    <AuthFrame>
      <div className="mb-7">
        <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-navy-gradient shadow-soft lg:hidden">
          <Sparkles className="h-5 w-5 text-gold-400" aria-hidden />
        </span>
        <h1 className="text-2xl font-bold tracking-tight">Sign in to AUB</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your session locks automatically after {idleMinutes} minutes of inactivity.</p>
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input
          label="Email or phone number"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="kwame.boateng@aub.gh"
          error={errors.identifier}
          icon={User}
          autoComplete="username"
          autoFocus
        />

        <div>
          <p className="mb-1.5 text-sm font-medium">PIN</p>
          <PinBoxes value={pin} onChange={setPin} error={errors.pin} disabled={busy} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <Switch checked={remember} onChange={setRemember} label="Remember this device" />
          <Link to="/forgot-pin" className="shrink-0 text-xs font-medium text-gold-600 underline-offset-2 hover:underline dark:text-gold-400">
            Forgot PIN?
          </Link>
        </div>

        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!identifierValid || pin.length !== 4}>
          Sign in <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>

        <Button type="button" variant="outline" size="lg" className="w-full" onClick={biometric} loading={biometricBusy}>
          <Fingerprint className="h-4 w-4" aria-hidden /> Use biometrics
        </Button>
      </form>

      <div className="mt-6 rounded-2xl border border-gold-500/30 bg-gold-500/8 p-4">
        <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Info className="h-3.5 w-3.5 text-gold-500" aria-hidden /> Demo profiles
        </p>
        <p className="mt-1 text-2xs text-muted-foreground">
          Tap a profile to fill the form. Every sample account uses PIN{' '}
          <code className="num rounded bg-secondary px-1 py-0.5 font-semibold">{DEMO_PIN}</code>. The Admin profile opens the staff demonstration, not a private staff account.
        </p>
        <div className="mt-3 grid gap-2">
          {seedUsers.filter((u) => u.role === 'admin' || ['u-kwame', 'u-ama', 'u-yaw'].includes(u.id)).map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => quickFill(user)}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:border-gold-500/50"
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-foreground">{user.fullName}</span>
                <span className="block truncate text-2xs text-muted-foreground">{user.email}</span>
              </span>
              <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-2xs font-medium text-secondary-foreground">
                {user.role === 'admin' ? 'Admin' : `Tier ${user.kycTier}`}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to AUB?{' '}
        <Link to="/signup" className="font-semibold text-gold-600 underline-offset-2 hover:underline dark:text-gold-400">
          Open an account
        </Link>
      </p>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-2xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> PINs are hashed locally and never transmitted in plain text
      </p>
    </AuthFrame>
  )
}

/** Four masked dots with a hidden input for keyboard and paste support. */
export function PinBoxes({ value, onChange, error, disabled, length = 4, autoFocus = false }) {
  return (
    <div>
      <div className="flex items-center gap-3" aria-hidden>
        {Array.from({ length }).map((_, i) => (
          <motion.span
            key={i}
            animate={{ scale: i < value.length ? [1, 1.2, 1] : 1 }}
            transition={{ duration: 0.2 }}
            className={cn(
              'flex h-13 flex-1 items-center justify-center rounded-xl border-2 py-3 text-xl font-bold transition-colors',
              i < value.length
                ? error
                  ? 'border-destructive bg-destructive/10 text-destructive'
                  : 'border-gold-500 bg-gold-500/10 text-foreground'
                : 'border-border',
            )}
          >
            {i < value.length ? '•' : ''}
          </motion.span>
        ))}
      </div>
      <input
        type="password"
        inputMode="numeric"
        maxLength={length}
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, length))}
        aria-label="4-digit PIN"
        aria-invalid={error ? true : undefined}
        className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-center text-lg tracking-[0.6em] outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-60"
        placeholder="••••"
        autoComplete="current-password"
      />
      {error ? (
        <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-destructive">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> {error}
        </p>
      ) : null}
    </div>
  )
}
