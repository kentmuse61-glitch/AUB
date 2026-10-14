import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Info, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'

import { AuthFrame } from './Signup.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { requestOtp, verifyOtp } from '../../services/api.js'
import { useAdminStore } from '../../store/adminStore.js'
import { OTP_LENGTH } from '../../lib/constants.js'
import { cn } from '../../lib/utils.js'

/**
 * 6-digit OTP with auto-advance, paste support, 30s resend countdown and
 * auto-submit when the code is complete.
 */
export default function VerifyOtp() {
  const navigate = useNavigate()
  const location = useLocation()
  const destination = location.state?.destination || '+233244556677'
  const purpose = location.state?.purpose || 'login'
  const draft = useAuthStore((s) => s.onboardingDraft)
  const establishSession = useAuthStore((s) => s.establishSession)

  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const resendSeconds = useAdminStore((s) => s.settings.resendSeconds)
  const [seconds, setSeconds] = useState(resendSeconds)
  const [devCode, setDevCode] = useState(null)
  const inputs = useRef([])
  const submitted = useRef(false)

  /* Send the code on mount. */
  useEffect(() => {
    let cancelled = false
    requestOtp(destination, purpose)
      .then((res) => {
        if (!cancelled) setDevCode(res.devCode)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [destination, purpose])

  /* Resend countdown. */
  useEffect(() => {
    if (seconds <= 0) return
    const id = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [seconds])

  const confirm = useCallback(
    async (code) => {
      if (submitted.current || busy) return
      submitted.current = true
      setBusy(true)
      setError('')
      try {
        await verifyOtp(destination, code, purpose)
        const pendingUser = draft?.pendingUser
        if (!pendingUser) {
          toast.success('Code verified')
          navigate('/login', { replace: true })
          return
        }
        useUserStore.setState({ kycTier: pendingUser.kycTier, kycStatus: pendingUser.kycStatus })
        useTxStore.getState().hydrate(pendingUser.id)
        await establishSession(pendingUser, { pin: draft.pin, rememberDevice: draft.rememberDevice })
        useAuthStore.getState().clearOnboardingDraft()
        toast.success('Signed in', `Welcome back, ${pendingUser.fullName.split(' ')[0]}`)
        const role = useAuthStore.getState().user?.role
        navigate(draft.from && draft.from !== '/' ? draft.from : role === 'admin' ? '/admin' : '/', { replace: true })
      } catch (err) {
        setError(err.message)
        setDigits(Array(OTP_LENGTH).fill(''))
        submitted.current = false
        inputs.current[0]?.focus()
      } finally {
        setBusy(false)
      }
    },
    [busy, destination, draft, establishSession, navigate, purpose],
  )

  const setDigit = (index, raw) => {
    const value = String(raw).replace(/\D/g, '')
    if (!value) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }

    // Paste of a full code into any box.
    if (value.length > 1) {
      const filled = value.slice(0, OTP_LENGTH).split('')
      const next = Array(OTP_LENGTH).fill('')
      filled.forEach((d, i) => (next[i] = d))
      setDigits(next)
      inputs.current[Math.min(filled.length, OTP_LENGTH - 1)]?.focus()
      if (filled.length === OTP_LENGTH) confirm(filled.join(''))
      return
    }

    const next = [...digits]
    next[index] = value
    setDigits(next)
    if (index < OTP_LENGTH - 1) inputs.current[index + 1]?.focus()
    if (next.every((d) => d)) confirm(next.join(''))
  }

  const onKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus()
      setDigits((prev) => {
        const next = [...prev]
        next[index - 1] = ''
        return next
      })
    }
    if (event.key === 'ArrowLeft' && index > 0) inputs.current[index - 1]?.focus()
    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) inputs.current[index + 1]?.focus()
  }

  const resend = async () => {
    if (seconds > 0 || busy) return
    setBusy(true)
    try {
      const res = await requestOtp(destination, purpose)
      setDevCode(res.devCode)
      setSeconds(resendSeconds)
      setDigits(Array(OTP_LENGTH).fill(''))
      submitted.current = false
      setError('')
      toast.success('New code sent', `Delivered to ${res.masked}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFrame>
      <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to sign in
      </Link>

      <h1 className="mt-3 text-2xl font-bold tracking-tight">Verify it&apos;s you</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        We sent a {OTP_LENGTH}-digit code to <span className="font-medium text-foreground">{destination}</span>
      </p>

      <form
        className="mt-7"
        onSubmit={(e) => {
          e.preventDefault()
          const code = digits.join('')
          if (code.length === OTP_LENGTH) confirm(code)
        }}
      >
        <div className="flex items-center justify-between gap-2" role="group" aria-label="One-time passcode">
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => (inputs.current[i] = el)}
              value={digit}
              onChange={(e) => setDigit(i, e.target.value)}
              onKeyDown={(e) => onKeyDown(i, e)}
              onFocus={(e) => e.target.select()}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={1}
              aria-label={`Digit ${i + 1}`}
              aria-invalid={error ? true : undefined}
              disabled={busy}
              className={cn(
                'num h-14 w-full max-w-[52px] flex-1 rounded-xl border-2 bg-background text-center text-xl font-bold outline-none transition-all',
                'focus-visible:border-gold-500 focus-visible:ring-2 focus-visible:ring-gold-500/30',
                error ? 'border-destructive' : digit ? 'border-gold-500 bg-gold-500/8' : 'border-border',
              )}
            />
          ))}
        </div>

        {error ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="alert" className="mt-3 text-xs font-medium text-destructive">
            {error}
          </motion.p>
        ) : null}

        <Button type="submit" size="lg" className="mt-5 w-full" loading={busy} disabled={digits.join('').length !== OTP_LENGTH}>
          Verify and continue
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Didn&apos;t get the code?</p>
        <Button variant="ghost" size="sm" onClick={resend} disabled={seconds > 0 || busy}>
          {seconds > 0 ? `Resend in ${seconds}s` : 'Resend code'}
        </Button>
      </div>

      {devCode ? (
        <div className="mt-6 rounded-2xl border border-gold-500/30 bg-gold-500/8 p-4">
          <p className="flex items-center gap-2 text-xs font-semibold">
            <Info className="h-3.5 w-3.5 text-gold-500" aria-hidden /> Demo one-time code
          </p>
          <p className="mt-1 text-2xs text-muted-foreground">
            SMS delivery is stubbed in this environment. Your code is{' '}
            <button
              type="button"
              onClick={() => {
                const next = String(devCode).split('')
                setDigits(next)
                confirm(devCode)
              }}
              className="num rounded bg-secondary px-1.5 py-0.5 font-semibold tracking-[0.3em] text-foreground"
            >
              {devCode}
            </button>
            {' '}— tap it to autofill.
          </p>
        </div>
      ) : null}

      <p className="mt-5 flex items-center justify-center gap-1.5 text-2xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Codes expire after 5 minutes and can only be used once
      </p>

      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />
        Two-factor authentication is on for this profile
      </div>
    </AuthFrame>
  )
}
