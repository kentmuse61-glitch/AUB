import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Copy,
  Fingerprint,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '../../components/ui/Button.jsx'
import Input from '../../components/ui/Input.jsx'
import { Select, Switch } from '../../components/ui/primitives.jsx'
import { StepProgress } from '../../components/ui/Progress.jsx'
import { Celebration } from '../../components/ui/Confetti.jsx'
import { IMAGES } from '../../lib/images.js'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { signup, verifyIdentity } from '../../services/api.js'
import { validators, runValidators, isGhanaCard, normalizePhone, isPhone } from '../../lib/validate.js'
import { cn, copyToClipboard } from '../../lib/utils.js'

const STEPS = ['Identity', 'Contact', 'Security']

const NATIONALITIES = [
  'Ghanaian',
  'Dual citizen (Ghana)',
  'Nigerian',
  'Ivorian',
  'Togolese',
  'British',
  'American',
  'Other (residence permit required)',
]

const LOADING_STAGES = [
  { key: 'kyc', label: 'Verifying identity…', detail: 'Checking your Ghana Card against the NIA registry' },
  { key: 'ledger', label: 'Creating ledger…', detail: 'Opening your current and savings accounts' },
  { key: 'secure', label: 'Securing account…', detail: 'Deriving your PIN hash and issuing session keys' },
]

/**
 * Multi-step onboarding: identity → contact → PIN, then a staged provisioning
 * animation and an account-number reveal.
 */
export default function Signup() {
  const navigate = useNavigate()
  /** Captured once so the render output is stable. */
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10))
  const establishSession = useAuthStore((s) => s.establishSession)
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState(null)
  const [result, setResult] = useState(null)

  const [form, setForm] = useState({
    fullName: '',
    ghanaCard: '',
    dob: '',
    nationality: 'Ghanaian',
    email: '',
    phone: '+233',
    address: '',
    city: '',
    region: 'Greater Accra',
    occupation: '',
    employer: '',
    monthlyIncome: '',
    pin: '',
    confirmPin: '',
    biometric: true,
    terms: false,
  })

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const setError = (field, message) => setErrors((e) => ({ ...e, [field]: message }))

  const stepValid = useMemo(() => {
    if (step === 0) {
      return (
        runValidators(form.fullName, [validators.required('Full name'), validators.maxLength('Name', 80)]) === '' &&
        isGhanaCard(form.ghanaCard) &&
        validators.dob(form.dob) === '' &&
        Boolean(form.nationality)
      )
    }
    if (step === 1) {
      return validators.email(form.email) === '' && isPhone(form.phone) && form.address.trim().length > 4
    }
    return form.pin.length === 4 && form.pin === form.confirmPin && form.terms
  }, [form, step])

  const validateStep = () => {
    const next = {}
    if (step === 0) {
      const nameErr = runValidators(form.fullName, [validators.required('Full name'), validators.maxLength('Name', 80)])
      if (nameErr) next.fullName = nameErr
      if (!isGhanaCard(form.ghanaCard)) next.ghanaCard = 'Format must be GHA-123456789-0'
      const dobErr = validators.dob(form.dob)
      if (dobErr) next.dob = dobErr
    }
    if (step === 1) {
      const emailErr = runValidators(form.email, [validators.required('Email'), validators.email])
      if (emailErr) next.email = emailErr
      if (!isPhone(form.phone)) next.phone = 'Enter a valid Ghana mobile number'
      if (form.address.trim().length < 5) next.address = 'Enter your residential address'
    }
    if (step === 2) {
      if (form.pin.length !== 4) next.pin = 'Enter a 4-digit PIN'
      if (form.pin && form.pin !== form.confirmPin) next.confirmPin = 'PINs do not match'
      if (!form.terms) next.terms = 'You must accept the terms to continue'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const next = async () => {
    if (!validateStep()) return

    // Step 1 → run the NIA identity check before moving on.
    if (step === 0) {
      setBusy(true)
      try {
        const result = await verifyIdentity({ ghanaCard: form.ghanaCard.toUpperCase(), fullName: form.fullName, dob: form.dob })
        toast.success(
          'Identity verified',
          result?.demoIdentity
            ? 'Demo check only — this build has no NIA gateway behind it.'
            : 'Your Ghana Card matched the national registry.',
        )
      } catch (error) {
        setError('ghanaCard', error.message)
        setBusy(false)
        return
      }
      setBusy(false)
    }
    setStep((s) => s + 1)
  }

  const complete = async () => {
    if (!validateStep()) return
    setBusy(true)

    // Staged provisioning — mirrors what the real onboarding pipeline does.
    for (let i = 0; i < LOADING_STAGES.length; i++) {
      setStage(LOADING_STAGES[i])
      await new Promise((r) => setTimeout(r, 950))
    }

    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: normalizePhone(form.phone),
        dob: form.dob,
        nationality: form.nationality,
        ghanaCard: form.ghanaCard.toUpperCase(),
        address: form.address.trim(),
        city: form.city.trim(),
        region: form.region,
        occupation: form.occupation.trim(),
        employer: form.employer.trim(),
        monthlyIncome: Number(form.monthlyIncome) || 0,
        kycTier: 2,
      }
      const { user, accounts } = await signup({ ...payload, pin: form.pin })

      useUserStore.setState({ accounts, accountsLoaded: true, activeAccountId: accounts[0]?.id, kycTier: 2, kycStatus: 'verified' })
      useTxStore.getState().hydrate(user.id)
      useAuthStore.getState().setBiometric(form.biometric)
      await establishSession(user, { pin: form.pin, rememberDevice: true })

      setResult({ user, accounts })
      setStage(null)
      setBusy(false)
    } catch (error) {
      setStage(null)
      setBusy(false)
      toast.error('Onboarding failed', error.message)
    }
  }

  /* ---------------- Success screen ---------------- */
  if (result) {
    return (
      <AuthFrame wide photo={IMAGES.heroSignup}>
        <Celebration duration={2600} />
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 24 }}
          className="text-center"
        >
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 260, damping: 18 }}
            className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-success/12"
          >
            <CheckCircle2 className="h-11 w-11 text-success" aria-hidden />
          </motion.span>

          <h1 className="text-2xl font-bold tracking-tight">Welcome to AUB Flash, {result.user.fullName.split(' ')[0]}</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Two accounts are live and your card can be issued instantly. Everything is protected by your 4-digit PIN.
          </p>

          <div className="mt-6 space-y-2.5">
            {result.accounts.map((account) => (
              <motion.div
                key={account.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 p-4 text-left"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">{account.name}</p>
                  <p className="num mt-0.5 text-lg font-semibold tracking-tight">{account.number}</p>
                </div>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Copy ${account.name} number`}
                  onClick={() => {
                    copyToClipboard(account.number)
                    toast.success('Account number copied')
                  }}
                >
                  <Copy className="h-4 w-4" aria-hidden />
                </Button>
              </motion.div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button size="lg" onClick={() => navigate('/', { replace: true })}>
              Go to dashboard <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
            <Button size="lg" variant="outline" onClick={() => navigate('/cards?action=new')}>
              Issue my virtual card
            </Button>
          </div>
        </motion.div>
      </AuthFrame>
    )
  }

  /* ---------------- Loading screen ---------------- */
  if (stage) {
    return (
      <AuthFrame photo={IMAGES.heroSignup}>
        <div className="py-6 text-center">
          <div className="relative mx-auto mb-6 h-16 w-16">
            <span className="absolute inset-0 animate-pulse-ring rounded-full bg-gold-500/25" aria-hidden />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-navy-gradient">
              <Loader2 className="h-7 w-7 animate-spin text-gold-400" aria-hidden />
            </span>
          </div>
          <h1 className="text-lg font-semibold tracking-tight">{stage.label}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{stage.detail}</p>

          <ul className="mx-auto mt-7 max-w-xs space-y-3 text-left">
            {LOADING_STAGES.map((s, i) => {
              const done = LOADING_STAGES.indexOf(stage) > i
              const active = LOADING_STAGES.indexOf(stage) === i
              return (
                <li key={s.key} className="flex items-center gap-3">
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                      done ? 'border-success bg-success text-white' : active ? 'border-gold-500' : 'border-border',
                    )}
                  >
                    {done ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : active ? <span className="h-1.5 w-1.5 rounded-full bg-gold-500" /> : null}
                  </span>
                  <span className={cn('text-sm', done ? 'text-foreground' : active ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                    {s.label.replace('…', '')}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </AuthFrame>
    )
  }

  /* ---------------- Form ---------------- */
  return (
    <AuthFrame wide photo={IMAGES.heroSignup}>
      <div className="mb-6">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Already have an account?
        </Link>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">Open your AUB Flash account</h1>
        <p className="mt-1 text-sm text-muted-foreground">Takes about three minutes. You&apos;ll need your Ghana Card.</p>
        <StepProgress steps={STEPS} current={step} className="mt-5" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (step < 2) next()
          else complete()
        }}
        className="space-y-4"
        noValidate
      >
        <AnimatePresence mode="wait">
          {step === 0 ? (
            <motion.div key="s0" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} className="space-y-4">
              <Input
                label="Full name (as on your Ghana Card)"
                value={form.fullName}
                onChange={(e) => set({ fullName: e.target.value })}
                placeholder="Kwame Mensah Boateng"
                error={errors.fullName}
                autoComplete="name"
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Ghana Card No"
                  value={form.ghanaCard}
                  onChange={(e) => set({ ghanaCard: e.target.value.toUpperCase() })}
                  placeholder="GHA-482119930-7"
                  error={errors.ghanaCard}
                  hint="Format GHA-123456789-0"
                  icon={BadgeCheck}
                  maxLength={15}
                />
                <Input
                  label="Date of birth"
                  type="date"
                  value={form.dob}
                  max={todayIso}
                  onChange={(e) => set({ dob: e.target.value })}
                  error={errors.dob}
                />
              </div>
              <Select
                id="nationality"
                label="Nationality"
                value={form.nationality}
                onChange={(e) => set({ nationality: e.target.value })}
                options={NATIONALITIES.map((n) => ({ value: n, label: n }))}
              />

              <div className="flex items-start gap-2 rounded-xl border border-gold-500/30 bg-gold-500/8 p-3">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden />
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Demo check:</span> this build has no NIA
                  gateway behind it, so any correctly formatted Ghana Card is accepted — use your own number. It is
                  never sent anywhere; it stays in this browser. The three seeded demo profiles are still verified
                  exactly, so <code className="num rounded bg-secondary px-1 py-0.5">GHA-482119930-7</code> with a
                  wrong name or date of birth will still be rejected.
                </p>
              </div>
            </motion.div>
          ) : null}

          {step === 1 ? (
            <motion.div key="s1" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} className="space-y-4">
              <Input
                label="Email address"
                type="email"
                value={form.email}
                onChange={(e) => set({ email: e.target.value })}
                placeholder="you@example.com"
                error={errors.email}
                autoComplete="email"
              />
              <Input
                label="Phone number"
                type="tel"
                value={form.phone}
                onChange={(e) => set({ phone: e.target.value })}
                placeholder="+233 24 455 6677"
                error={errors.phone}
                hint="We send one-time passcodes to this number."
                autoComplete="tel"
              />
              <Input
                label="Residential address"
                value={form.address}
                onChange={(e) => set({ address: e.target.value })}
                placeholder="12 Ridgeway Close, East Legon"
                error={errors.address}
                autoComplete="street-address"
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="City" value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="Accra" />
                <Select
                  id="region"
                  label="Region"
                  value={form.region}
                  onChange={(e) => set({ region: e.target.value })}
                  options={[
                    'Greater Accra',
                    'Ashanti',
                    'Western',
                    'Eastern',
                    'Central',
                    'Northern',
                    'Volta',
                    'Bono',
                    'Upper East',
                    'Upper West',
                  ].map((r) => ({ value: r, label: r }))}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Occupation" value={form.occupation} onChange={(e) => set({ occupation: e.target.value })} placeholder="Engineer" />
                <Input label="Employer" value={form.employer} onChange={(e) => set({ employer: e.target.value })} placeholder="Company Ltd" icon={Building2} />
                <Input
                  label="Monthly income (GHS)"
                  inputMode="numeric"
                  value={form.monthlyIncome}
                  onChange={(e) => set({ monthlyIncome: e.target.value.replace(/\D/g, '') })}
                  placeholder="15000"
                />
              </div>
              <p className="text-2xs text-muted-foreground">
                Income is used only to pre-qualify you for credit products. It is never shared with third parties.
              </p>
            </motion.div>
          ) : null}

          {step === 2 ? (
            <motion.div key="s2" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Lock className="h-4 w-4 text-gold-500" aria-hidden />
                    <p className="text-sm font-semibold">Create PIN</p>
                  </div>
                  <PinEntry value={form.pin} onChange={(v) => set({ pin: v })} error={errors.pin} label="New PIN" />
                </div>
                <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-gold-500" aria-hidden />
                    <p className="text-sm font-semibold">Confirm PIN</p>
                  </div>
                  <PinEntry
                    value={form.confirmPin}
                    onChange={(v) => set({ confirmPin: v })}
                    error={errors.confirmPin}
                    label="Confirm PIN"
                    match={form.pin && form.confirmPin === form.pin}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-border p-4">
                <Switch
                  checked={form.biometric}
                  onChange={(v) => set({ biometric: v })}
                  label="Enable biometric unlock"
                  description="Use Face ID, Touch ID or fingerprint to open the app and confirm high-value payments."
                />
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-secondary/40 p-3">
                  <Fingerprint className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <p className="text-2xs text-muted-foreground">
                    Biometric templates never leave your device. Only a signed assertion is sent to AUB.
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
                <input
                  type="checkbox"
                  checked={form.terms}
                  onChange={(e) => set({ terms: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-[#D4AF37]"
                />
                <span className="text-xs text-muted-foreground">
                  I confirm the information provided is accurate and I accept the AUB Flash{' '}
                  <span className="font-medium text-foreground underline underline-offset-2">Terms &amp; Conditions</span>,{' '}
                  <span className="font-medium text-foreground underline underline-offset-2">Privacy Notice</span> and{' '}
                  <span className="font-medium text-foreground underline underline-offset-2">Electronic Banking Agreement</span>.
                </span>
              </label>
              {errors.terms ? <p className="text-xs font-medium text-destructive">{errors.terms}</p> : null}
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="flex items-center justify-between gap-3 pt-2">
          <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}>
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </Button>
          <Button type="submit" size="lg" disabled={!stepValid} loading={busy} className="min-w-[150px]">
            {step === 2 ? 'Create account' : 'Continue'}
            {step < 2 ? <ArrowRight className="h-4 w-4" aria-hidden /> : null}
          </Button>
        </div>
      </form>

      <p className="mt-5 text-center text-2xs text-muted-foreground">
        Existing customer?{' '}
        <Link to="/login" className="font-medium text-gold-600 underline-offset-2 hover:underline dark:text-gold-400">
          Sign in with your PIN
        </Link>
      </p>
    </AuthFrame>
  )
}

/* -------------------------------------------------------------------------- */
/*  Local pieces                                                               */
/* -------------------------------------------------------------------------- */

function PinEntry({ value, onChange, error, label, match }) {
  return (
    <div>
      <div className="flex items-center gap-3" aria-label={label}>
        {Array.from({ length: 4 }).map((_, i) => (
          <span
            key={i}
            className={cn(
              'flex h-12 flex-1 items-center justify-center rounded-xl border-2 text-lg font-semibold transition-colors',
              i < value.length
                ? match === true
                  ? 'border-success bg-success/10 text-success'
                  : match === false
                    ? 'border-destructive bg-destructive/10 text-destructive'
                    : 'border-gold-500 bg-gold-500/10 text-foreground'
                : 'border-border',
            )}
          >
            {i < value.length ? '•' : ''}
          </span>
        ))}
      </div>
      <input
        type="password"
        inputMode="numeric"
        maxLength={4}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        aria-label={label}
        className="mt-3 h-11 w-full rounded-xl border border-input bg-background px-3 text-center text-lg tracking-[0.6em] outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        placeholder="••••"
      />
      {error ? <p className="mt-1.5 text-xs font-medium text-destructive">{error}</p> : null}
    </div>
  )
}

/** Shared auth-page frame: split layout on tablet+, single column on phones. */
export function AuthFrame({ children, wide = false, photo = IMAGES.heroAuth }) {
  return (
    <div className="relative flex min-h-dvh flex-col lg:flex-row">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-navy-gradient p-10 text-white lg:flex lg:w-[46%] lg:flex-col lg:justify-between">
        <img
          src={photo.src}
          alt={photo.alt}
          loading="eager"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-top opacity-45"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-navy-950/55 via-navy-950/35 to-navy-950/85" aria-hidden />
        <div className="pointer-events-none absolute -right-32 -top-24 h-96 w-96 rounded-full bg-gold-500/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-[28rem] w-[28rem] rounded-full bg-sky-400/15 blur-3xl" aria-hidden />
        <div className="grain pointer-events-none absolute inset-0 opacity-30" aria-hidden />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 backdrop-blur">
            <Sparkles className="h-5 w-5 text-gold-400" aria-hidden />
          </span>
          <div>
            <p className="text-lg font-bold tracking-tight">
              AUB <span className="text-gold-400">Flash</span>
            </p>
            <p className="text-2xs uppercase tracking-[0.2em] text-white/60">Executive digital banking</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            Banking that moves at the speed of your business.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-white/70">
            Current, savings, domiciliary and business accounts. Instant virtual cards. Loans, mortgages and treasury
            instruments — all in one executive-grade app.
          </p>
          <ul className="mt-8 space-y-3">
            {[
              'Zero-fee transfers across every Ghanaian bank',
              'Instant virtual cards with per-merchant controls',
              'Loans from 15.5% APR with decisions in minutes',
              'Treasury bills and fixed deposits from GHS 500',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-white/85">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-6 text-2xs text-white/55">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Bank of Ghana licensed
          </span>
          <span className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" aria-hidden /> TLS 1.3 · AES-256
          </span>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
        <div className={cn('w-full', wide ? 'max-w-2xl' : 'max-w-md')}>{children}</div>
      </main>
    </div>
  )
}
