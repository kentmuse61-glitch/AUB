import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {Check, ChevronRight, Copy, Droplets, Gamepad2, GraduationCap, Landmark, Lightbulb, Receipt, Search, Star, Tv, Wifi} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import AmountKeypad, { ProcessingAnimation, SuccessAnimation } from '../../components/cards/AmountKeypad.jsx'
import { PinModal } from '../../components/cards/PinPad.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Tabs from '../../components/ui/Tabs.jsx'

import { KeyValue, Select, Switch } from '../../components/ui/primitives.jsx'
import { StepProgress } from '../../components/ui/Progress.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { BILLERS, BILL_CATEGORIES } from '../../lib/constants.js'
import { validateBillerReference } from '../../services/api.js'
import {copyToClipboard, formatMoney} from '../../lib/utils.js'

const CATEGORY_ICON = {
  Electricity: Lightbulb,
  'TV & Streaming': Tv,
  Water: Droplets,
  Internet: Wifi,
  Betting: Gamepad2,
  'School fees': GraduationCap,
  Government: Landmark,
}

const STEPS = ['Biller', 'Details', 'Amount', 'Review']

export default function Bills() {
  const user = useAuthStore((s) => s.user)
  const verifyPin = useAuthStore((s) => s.verifyPin)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccount = useUserStore((s) => s.activeAccount())
  const payBill = useTxStore((s) => s.bill)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])

  const [step, setStep] = useState(0)
  const [category, setCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [biller, setBiller] = useState(null)
  const [reference, setReference] = useState('')
  const [holder, setHolder] = useState('')
  const [checking, setChecking] = useState(false)
  const [amount, setAmount] = useState('')
  const [saveBiller, setSaveBiller] = useState(true)
  const [fromId, setFromId] = useState(activeAccount?.id)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)

  const source = accounts.find((a) => a.id === fromId) || activeAccount

  const savedBillers = useMemo(() => {
    const seen = new Map()
    ledger
      .filter((t) => t.category === 'bills' && t.billerId)
      .forEach((t) => {
        if (!seen.has(t.billerId)) seen.set(t.billerId, { billerId: t.billerId, name: t.counterparty, reference: t.billerReference, at: t.createdAt })
      })
    return [...seen.values()].slice(0, 6)
  }, [ledger])

  const visibleBillers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return BILLERS.filter(
      (b) => (category === 'All' || b.category === category) && (!q || `${b.name} ${b.category}`.toLowerCase().includes(q)),
    )
  }, [category, search])

  const insufficient = Number(amount) > (source?.available || 0)

  const checkReference = async () => {
    if (!biller || reference.trim().length < 5) return
    setChecking(true)
    try {
      const res = await validateBillerReference(biller.id, reference)
      setHolder(res.holder)
      setStep(2)
    } catch (error) {
      toast.error('Reference not found', error.message)
    } finally {
      setChecking(false)
    }
  }

  const confirmPin = async (pin) => {
    setPinError('')
    if (pin === '__BIOMETRIC__') {
      if (!biometricEnabled) {
        setPinError('Biometrics are disabled. Enter your PIN.')
        return
      }
      const { biometricChallenge } = await import('../../services/api.js')
      try {
        await biometricChallenge()
      } catch (error) {
        setPinError(error.message)
        return
      }
    } else {
      const ok = await verifyPin(pin)
      if (!ok) {
        setPinError('Incorrect PIN. Try again.')
        return
      }
    }
    setPinOpen(false)
    setProcessing(true)
    const result = await payBill({
      userId: user.id,
      accountId: source.id,
      billerId: biller.id,
      billerName: biller.name,
      reference,
      amount: Number(amount),
    })
    setProcessing(false)
    if (!result.ok) {
      toast.error('Payment failed', result.error?.message)
      setStep(2)
      return
    }
    setReceipt({ ...result.entry, amount: Number(amount), biller })
  }

  const reset = () => {
    setStep(0)
    setBiller(null)
    setReference('')
    setHolder('')
    setAmount('')
    setReceipt(null)
  }

  /* ---------------- Success ---------------- */
  if (receipt) {
    return (
      <PageTransition>
        <PageHeader title="Payment successful" />
        <Card className="mx-auto max-w-lg">
          <CardContent className="py-8 text-center">
            <SuccessAnimation label={`${formatMoney(receipt.amount)} paid`} />
            <p className="mt-1 text-sm text-muted-foreground">to {receipt.biller?.name}</p>

            <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1 text-left">
              <KeyValue label="Biller" value={receipt.biller?.name} />
              <KeyValue label="Reference" value={<span className="num text-xs">{reference}</span>} />
              <KeyValue label="Account holder" value={holder || '—'} />
              <KeyValue label="Transaction ref" value={<span className="num font-mono text-xs">{receipt.reference}</span>} />
              <KeyValue label="Fee" value={formatMoney(0)} />
              {receipt.token ? (
                <KeyValue
                  label="Prepaid token"
                  value={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5"
                      onClick={() => {
                        copyToClipboard(receipt.token)
                        toast.success('Token copied')
                      }}
                    >
                      <span className="num font-mono text-xs font-semibold">{receipt.token}</span>
                      <Copy className="h-3 w-3 text-muted-foreground" aria-hidden />
                    </button>
                  }
                />
              ) : null}
            </dl>

            {receipt.token ? (
              <div className="mt-4 rounded-2xl border border-gold-500/40 bg-gold-500/8 p-4 text-left">
                <p className="text-xs font-semibold">Enter this token on your meter</p>
                <p className="num mt-1 text-lg font-bold tracking-[0.18em]">{receipt.token}</p>
                <p className="mt-1 text-2xs text-muted-foreground">Valid for 30 days from purchase.</p>
              </div>
            ) : null}

            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={reset}>
                Pay another bill
              </Button>
              <Button
                onClick={() => {
                  copyToClipboard(`${receipt.biller?.name} ${formatMoney(receipt.amount)} ref ${receipt.reference}`)
                  toast.success('Receipt copied')
                }}
              >
                Copy receipt
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageTransition>
    )
  }

  return (
    <PageTransition>
      <PageHeader
        title="Bills & utilities"
        description="Electricity, TV, water, internet, school fees and government services — zero fees."
        back={step > 0}
        actions={
          accounts.length > 1 ? (
            <Select
              aria-label="Pay from"
              value={source?.id}
              onChange={(e) => setFromId(e.target.value)}
              containerClassName="w-full sm:w-56"
              options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${formatMoney(a.balance, { decimals: 0 })}` }))}
            />
          ) : null
        }
      />

      {step > 0 ? (
        <Card className="mx-auto mb-5 max-w-2xl">
          <CardContent className="py-4">
            <StepProgress steps={STEPS} current={step} />
          </CardContent>
        </Card>
      ) : null}

      <AnimatePresence mode="wait">
        {/* ---------------- Step 0: pick a biller ---------------- */}
        {step === 0 ? (
          <motion.div key="b0" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-5">
            {savedBillers.length ? (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <Star className="h-4 w-4 text-gold-500" aria-hidden /> Saved billers
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                    {savedBillers.map((saved) => {
                      const full = BILLERS.find((b) => b.id === saved.billerId)
                      return (
                        <button
                          key={saved.billerId}
                          type="button"
                          onClick={() => {
                            setBiller(full || { id: saved.billerId, name: saved.name, hint: 'Reference' })
                            setReference(saved.reference || '')
                            setStep(1)
                          }}
                          className="min-w-[170px] shrink-0 rounded-2xl border border-border bg-secondary/30 p-3 text-left transition-colors hover:border-gold-500/45"
                        >
                          <p className="truncate text-xs font-semibold">{saved.name}</p>
                          <p className="num mt-0.5 truncate text-2xs text-muted-foreground">Ref {saved.reference}</p>
                        </button>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[220px] flex-1">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search billers…" icon={Search} aria-label="Search billers" />
              </div>
            </div>

            <Tabs
              variant="underline"
              tabs={[{ id: 'All', label: 'All' }, ...BILL_CATEGORIES.map((c) => ({ id: c, label: c }))]}
              value={category}
              onChange={setCategory}
            />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visibleBillers.map((b, i) => {
                const Icon = CATEGORY_ICON[b.category] || Receipt
                return (
                  <motion.button
                    key={b.id}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.02, 0.25) }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setBiller(b)
                      setStep(1)
                    }}
                    className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-gold-500/45 hover:shadow-soft"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${b.color}1f`, color: b.color }}>
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-sm font-medium leading-tight">{b.name}</span>
                      <span className="mt-0.5 block text-2xs text-muted-foreground">{b.category}</span>
                    </span>
                  </motion.button>
                )
              })}
            </div>

            {visibleBillers.length === 0 ? (
              <EmptyState icon={Receipt} title="No billers match" description="Try another category or clear the search." />
            ) : null}
          </motion.div>
        ) : null}

        {/* ---------------- Step 1: reference ---------------- */}
        {step === 1 && biller ? (
          <motion.div key="b1" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <Card className="mx-auto max-w-xl">
              <CardContent className="space-y-5 pt-5">
                <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 p-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: biller.color }}>
                    <Receipt className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{biller.name}</p>
                    <p className="text-2xs text-muted-foreground">{biller.category}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setStep(0)}>
                    Change
                  </Button>
                </div>

                <Input
                  label={biller.hint || 'Account reference'}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={biller.hint}
                  hint="We validate this against the provider before charging you."
                  autoFocus
                />

                <Button className="w-full" size="lg" onClick={checkReference} loading={checking} disabled={reference.trim().length < 5}>
                  Validate and continue <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        ) : null}

        {/* ---------------- Step 2: amount ---------------- */}
        {step === 2 && biller ? (
          <motion.div key="b2" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <Card className="mx-auto max-w-xl">
              <CardContent className="space-y-5 pt-5">
                <div className="rounded-2xl border border-success/30 bg-success/8 p-3">
                  <p className="flex items-center gap-2 text-xs font-semibold text-success">
                    <Check className="h-3.5 w-3.5" aria-hidden /> Account verified
                  </p>
                  <p className="mt-1 text-sm">
                    <span className="font-medium">{holder}</span> · <span className="num text-muted-foreground">{reference}</span>
                  </p>
                </div>

                <AmountKeypad
                  value={amount}
                  onChange={setAmount}
                  label={`Amount to ${biller.name}`}
                  error={insufficient ? `Insufficient funds — ${formatMoney(source?.available || 0)} available` : ''}
                  hint={`Available ${formatMoney(source?.available || 0)}`}
                  quickAmounts={[50, 100, 200, 500]}
                />

                <Switch checked={saveBiller} onChange={setSaveBiller} label="Save this biller" description="Pay it again in two taps next time." />

                <div className="grid gap-2 sm:grid-cols-2">
                  <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button size="lg" disabled={!Number(amount) || insufficient} onClick={() => setPinOpen(true)}>
                    Pay {amount ? formatMoney(Number(amount), { decimals: 0 }) : 'bill'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {processing ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-background/90 backdrop-blur-xl"
            role="status"
          >
            <div className="surface w-full max-w-sm p-6 text-center">
              <ProcessingAnimation stages={['Contacting the biller…', 'Authorising payment…', 'Fetching your token…']} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={confirmPin}
        error={pinError}
        busy={processing}
        showBiometric={biometricEnabled}
        title="Authorise bill payment"
        subtitle={`${formatMoney(Number(amount))} to ${biller?.name}`}
      />
    </PageTransition>
  )
}
