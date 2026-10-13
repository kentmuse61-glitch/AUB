import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, CheckCircle2, Info, KeyRound, MessageSquare, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'

import { AuthFrame } from './Signup.jsx'
import { Button } from '../../components/ui/Button.jsx'
import Input from '../../components/ui/Input.jsx'
import PinPad from '../../components/cards/PinPad.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { requestOtp, verifyOtp, changePin } from '../../services/api.js'
import { seedUsers } from '../../services/mockData.js'
import { isPhone, normalizePhone } from '../../lib/validate.js'


/**
 * Forgot PIN → phone OTP reset flow.
 *   1. identify by registered phone
 *   2. verify a one-time passcode
 *   3. set a new 4-digit PIN (entered twice)
 */
export default function ForgotPin() {
  const navigate = useNavigate()
  const [stage, setStage] = useState('identify')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [otp, setOtp] = useState(Array(6).fill(''))
  const [devCode, setDevCode] = useState(null)
  const [seconds, setSeconds] = useState(30)
  const [newPin, setNewPin] = useState('')
  const [pinStage, setPinStage] = useState('new')
  const [matchedUser, setMatchedUser] = useState(null)

  const identify = async (event) => {
    event.preventDefault()
    if (!isPhone(phone)) {
      setError('Enter the phone number registered to your AUB Flash account')
      return
    }
    setBusy(true)
    setError('')
    try {
      const normalised = normalizePhone(phone)
      const user = seedUsers.find((u) => normalizePhone(u.phone) === normalised)
      if (!user) throw new Error('No AUB Flash account is registered to that number.')
      const res = await requestOtp(normalised, 'pin-reset')
      setDevCode(res.devCode)
      setMatchedUser(user)
      setStage('otp')
      toast.success('Code sent', `A reset code was sent to ${res.masked}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    if (seconds > 0) return
    const res = await requestOtp(normalizePhone(phone), 'pin-reset')
    setDevCode(res.devCode)
    setSeconds(30)
    setOtp(Array(6).fill(''))
    toast.success('New code sent')
  }

  const checkOtp = async (code) => {
    setBusy(true)
    setError('')
    try {
      await verifyOtp(normalizePhone(phone), code, 'pin-reset')
      setStage('reset')
    } catch (err) {
      setError(err.message)
      setOtp(Array(6).fill(''))
    } finally {
      setBusy(false)
    }
  }

  const handlePin = async (pin) => {
    if (pinStage === 'new') {
      if (/^(\d)\1{3}$/.test(pin) || ['0123', '1234', '2345', '3456', '4321', '3210'].includes(pin)) {
        setError('Avoid repeated or sequential digits.')
        return
      }
      setNewPin(pin)
      setError('')
      setPinStage('confirm')
      return
    }
    if (pin !== newPin) {
      setError('PINs do not match. Start again.')
      setNewPin('')
      setPinStage('new')
      return
    }
    setBusy(true)
    try {
      const result = await changePin(matchedUser?.id || 'reset', pin)
      useAuthStore.setState({ pinSalt: result.salt, pinHash: result.pinHash })
      setStage('done')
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

      <AnimatePresence mode="wait">
        {stage === 'identify' ? (
          <motion.div key="identify" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <span className="mt-4 mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-navy-gradient">
              <KeyRound className="h-5 w-5 text-gold-400" aria-hidden />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">Reset your PIN</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              We&apos;ll send a one-time code to the phone number registered on your account.
            </p>

            <form onSubmit={identify} className="mt-6 space-y-4">
              <Input
                label="Registered phone number"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="024 455 6677"
                error={error}
                icon={MessageSquare}
                autoFocus
              />
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                Send reset code <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </form>

            <div className="mt-6 rounded-2xl border border-gold-500/30 bg-gold-500/8 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold">
                <Info className="h-3.5 w-3.5 text-gold-500" aria-hidden /> Demo numbers
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {seedUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setPhone(u.phone)
                      setError('')
                    }}
                    className="num rounded-lg border border-border bg-card px-2.5 py-1 text-2xs font-medium hover:border-gold-500/50"
                  >
                    {u.phone}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        ) : null}

        {stage === 'otp' ? (
          <motion.div key="otp" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">Enter the code</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sent to {normalizePhone(phone)}</p>

            <div className="mt-6 flex items-center justify-between gap-2" role="group" aria-label="Reset code">
              {otp.map((d, i) => (
                <input
                  key={i}
                  value={d}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '').slice(-1)
                    const next = [...otp]
                    next[i] = v
                    setOtp(next)
                    if (v && i < 5) e.currentTarget.nextElementSibling?.focus()
                    if (next.every((x) => x)) checkOtp(next.join(''))
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !otp[i] && i > 0) e.currentTarget.previousElementSibling?.focus()
                  }}
                  inputMode="numeric"
                  maxLength={1}
                  aria-label={`Digit ${i + 1}`}
                  className="num h-14 w-full max-w-[52px] flex-1 rounded-xl border-2 border-border bg-background text-center text-xl font-bold outline-none focus-visible:border-gold-500 focus-visible:ring-2 focus-visible:ring-gold-500/30"
                />
              ))}
            </div>
            {error ? <p role="alert" className="mt-3 text-xs font-medium text-destructive">{error}</p> : null}

            <div className="mt-4 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">{seconds > 0 ? `Resend available in ${seconds}s` : ''}</p>
              <Button variant="ghost" size="sm" onClick={resend} disabled={seconds > 0}>
                Resend
              </Button>
            </div>

            {devCode ? (
              <p className="mt-4 text-2xs text-muted-foreground">
                Demo code:{' '}
                <button
                  type="button"
                  onClick={() => {
                    setOtp(String(devCode).split(''))
                    checkOtp(devCode)
                  }}
                  className="num rounded bg-secondary px-1.5 py-0.5 font-semibold tracking-[0.3em] text-foreground"
                >
                  {devCode}
                </button>
              </p>
            ) : null}
            <Countdown onDone={() => setSeconds(0)} seconds={seconds} setSeconds={setSeconds} />
          </motion.div>
        ) : null}

        {stage === 'reset' ? (
          <motion.div key="reset" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">Choose a new PIN</h1>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              {pinStage === 'new' ? 'Pick something only you would know.' : 'Re-enter it to confirm.'}
            </p>
            <PinPad onComplete={handlePin} error={error} showBiometric={false} title={pinStage === 'new' ? 'New PIN' : 'Confirm new PIN'} subtitle="" />
            {busy ? <p className="mt-4 text-center text-xs text-muted-foreground">Updating your credentials…</p> : null}
          </motion.div>
        ) : null}

        {stage === 'done' ? (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="mt-4 text-center">
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-full bg-success/12"
            >
              <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
            </motion.span>
            <h1 className="text-2xl font-bold tracking-tight">PIN updated</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              Your new PIN is active immediately. Every other device has been signed out as a precaution.
            </p>
            <Button size="lg" className="mt-6 w-full" onClick={() => navigate('/login', { replace: true })}>
              Sign in with your new PIN
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-2xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> PIN resets are rate-limited to 3 attempts per 2 minutes
      </p>
    </AuthFrame>
  )
}

/** Ticks the resend countdown down once per second without re-rendering the parent form. */
function Countdown({ seconds, setSeconds }) {
  useEffect(() => {
    if (seconds <= 0) return undefined
    const id = setTimeout(() => setSeconds(Math.max(0, seconds - 1)), 1000)
    return () => clearTimeout(id)
  }, [seconds, setSeconds])
  return null
}
