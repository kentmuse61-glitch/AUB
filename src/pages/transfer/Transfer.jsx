import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {Banknote, ChevronRight, Clock, Copy, Landmark, PiggyBank, Search, Share2, ShieldCheck, Star, Users} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import AmountKeypad, { ProcessingAnimation, SuccessAnimation } from '../../components/cards/AmountKeypad.jsx'
import { PinModal } from '../../components/cards/PinPad.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Avatar from '../../components/ui/Avatar.jsx'
import Tabs, { TabPanel } from '../../components/ui/Tabs.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { KeyValue, Select, Switch } from '../../components/ui/primitives.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { StepProgress } from '../../components/ui/Progress.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { GHANA_BANKS, MOBILE_MONEY } from '../../lib/constants.js'
import {copyToClipboard, formatMoney, maskAccount, relativeTime} from '../../lib/utils.js'
import {normalizePhone, isPhone} from '../../lib/validate.js'

const STEPS = ['Recipient', 'Amount', 'Review', 'Done']
const TABS = [
  { id: 'aub', label: 'AUB account', icon: PiggyBank },
  { id: 'other', label: 'Other bank', icon: Landmark },
  { id: 'saved', label: 'Saved', icon: Star },
  { id: 'recent', label: 'Recent', icon: Clock },
]

const PROCESSING_STAGES = ['Contacting the switch…', 'Reserving funds…', 'Settling with the receiving bank…']

export default function Transfer() {
  const [params] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const verifyPin = useAuthStore((s) => s.verifyPin)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccount = useUserStore((s) => s.activeAccount())
  const beneficiaries = useTxStore((s) => s.beneficiaries)
  const addBeneficiary = useTxStore((s) => s.addBeneficiary)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])
  const transfer = useTxStore((s) => s.transfer)

  const [step, setStep] = useState(0)
  const [tab, setTab] = useState(params.get('mode') === 'other' ? 'other' : 'aub')
  const [search, setSearch] = useState('')
  const [recipient, setRecipient] = useState(null)
  const [amount, setAmount] = useState(params.get('amount') || '')
  const [note, setNote] = useState(params.get('note') || '')
  const [saveBeneficiary, setSaveBeneficiary] = useState(false)
  const [fromId, setFromId] = useState(activeAccount?.id)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)

  // Manual "other bank" entry
  const [bankCode, setBankCode] = useState('')
  const [manualAccount, setManualAccount] = useState('')
  const [manualName, setManualName] = useState('')
  const [momoNetwork, setMomoNetwork] = useState('mtn')
  const [momoPhone, setMomoPhone] = useState('')

  // Derived: the "pay from" account always falls back to the primary account.
  const source = accounts.find((a) => a.id === fromId) || activeAccount
  const numericAmount = Number(amount || 0)

  const recentRecipients = useMemo(() => {
    const seen = new Map()
    ledger
      .filter((t) => t.category === 'transfer' && t.amount < 0)
      .forEach((t) => {
        const key = t.receiverAccount || t.counterparty
        if (!seen.has(key)) seen.set(key, { name: t.receiverName || t.counterparty, account: t.receiverAccount, at: t.createdAt, bank: 'AUB Flash Bank' })
      })
    return [...seen.values()].slice(0, 8)
  }, [ledger])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return null
    if (tab === 'saved') {
      return beneficiaries.filter((b) => `${b.name} ${b.account} ${b.phone} ${b.nickname}`.toLowerCase().includes(q))
    }
    if (tab === 'recent') {
      return recentRecipients.filter((b) => `${b.name} ${b.account}`.toLowerCase().includes(q))
    }
    if (tab === 'other') {
      return GHANA_BANKS.filter((b) => b.name.toLowerCase().includes(q))
    }
    // AUB directory search — demo directory built from beneficiaries + recent.
    return [...beneficiaries, ...recentRecipients].filter((b) =>
      `${b.name} ${b.account} ${b.phone || ''}`.toLowerCase().includes(q),
    )
  }, [beneficiaries, recentRecipients, search, tab])

  const insufficient = numericAmount > (source?.available || 0)
  const amountValid = numericAmount >= 1 && !insufficient
  const canReview = Boolean(recipient) && amountValid

  /** Directory shown in the recipient tab, de-duplicated by account number. */
  const recipientList = useMemo(() => {
    const base = filtered || (tab === 'saved' ? beneficiaries : tab === 'recent' ? recentRecipients : [...beneficiaries, ...recentRecipients])
    return base.filter((item, i, arr) => arr.findIndex((x) => (x.account || x.name) === (item.account || item.name)) === i)
  }, [beneficiaries, filtered, recentRecipients, tab])

  const confirmPin = async (pin) => {
    setPinError('')
    if (pin === '__BIOMETRIC__') {
      if (!biometricEnabled) {
        setPinError('Biometrics are disabled on this device. Enter your PIN.')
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
    await execute()
  }

  const execute = async () => {
    setProcessing(true)
    const result = await transfer({
      userId: user.id,
      accountId: source.id,
      toAccount: recipient.account,
      amount: numericAmount,
      note,
      beneficiary: recipient,
      mode: recipient.mode || 'bank',
    })
    setProcessing(false)

    if (!result.ok) {
      toast.error('Transfer failed', result.error?.message || 'The switch did not respond. No funds were moved.')
      setStep(1)
      return
    }

    if (saveBeneficiary && !beneficiaries.some((b) => b.account === recipient.account)) {
      addBeneficiary({
        id: `bn-${Date.now()}`,
        userId: user.id,
        name: recipient.name,
        account: recipient.account,
        bank: recipient.bank || 'AUB Flash Bank',
        bankCode: recipient.bankCode || '0101',
        phone: recipient.phone || '',
        nickname: recipient.nickname || recipient.name.split(' ')[0],
        createdAt: new Date().toISOString(),
      })
    }

    setReceipt({ ...result.entry, amount: numericAmount, recipient })
    setStep(3)
  }

  const shareReceipt = async () => {
    if (!receipt) return
    const text = [
      'AUB Flash — Transfer receipt',
      `Amount: ${formatMoney(receipt.amount)}`,
      `To: ${receipt.recipient?.name}`,
      `Account: ${maskAccount(receipt.recipient?.account || '', 4)}`,
      `Reference: ${receipt.reference}`,
      `Date: ${new Date(receipt.createdAt).toLocaleString('en-GB')}`,
    ].join('\n')
    if (navigator.share) {
      try {
        await navigator.share({ title: 'AUB Flash receipt', text })
        return
      } catch {
        /* cancelled — fall through */
      }
    }
    await copyToClipboard(text)
    toast.success('Receipt copied to clipboard')
  }

  const reset = () => {
    setStep(0)
    setRecipient(null)
    setAmount('')
    setNote('')
    setSaveBeneficiary(false)
    setReceipt(null)
    setSearch('')
  }

  /* ====================================================================== */
  /*  Step 4 — Done                                                          */
  /* ====================================================================== */
  if (step === 3 && receipt) {
    return (
      <PageTransition>
        <PageHeader title="Transfer complete" back={false} />
        <Card className="mx-auto max-w-lg">
          <CardContent className="py-8 text-center">
            <SuccessAnimation label={`${formatMoney(receipt.amount)} sent`} />
            <p className="mt-1 text-sm text-muted-foreground">
              to <span className="font-medium text-foreground">{receipt.recipient?.name}</span>
            </p>

            <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1 text-left">
              <KeyValue label="Reference" value={<span className="num font-mono text-xs">{receipt.reference}</span>} />
              <KeyValue label="Recipient account" value={<span className="num text-xs">{maskAccount(receipt.recipient?.account, 4)}</span>} />
              <KeyValue label="From" value={`${source?.name} · ${maskAccount(source?.number, 4)}`} />
              <KeyValue label="Fee" value={formatMoney(0)} />
              <KeyValue label="Status" value={<Badge tone="success">Completed</Badge>} />
              <KeyValue label="New balance" value={formatMoney(accounts.find((a) => a.id === source?.id)?.balance ?? 0)} />
            </dl>

            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={shareReceipt}>
                <Share2 className="h-4 w-4" aria-hidden /> Share receipt
              </Button>
              <Button
                onClick={() => {
                  copyToClipboard(receipt.reference)
                  toast.success('Reference copied')
                }}
              >
                <Copy className="h-4 w-4" aria-hidden /> Copy reference
              </Button>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button variant="ghost" onClick={reset}>
                Make another transfer
              </Button>
              <Button variant="ghost" onClick={() => window.location.assign('/transactions')}>
                View transactions
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageTransition>
    )
  }

  /* ====================================================================== */
  /*  Steps 1–3                                                              */
  /* ====================================================================== */
  return (
    <PageTransition>
      <PageHeader
        title="Send money"
        description="Zero fees on every rail — AUB to AUB, other banks and mobile money."
        back={step > 0}
        actions={
          source ? (
            <Select
              aria-label="Pay from"
              value={source.id}
              onChange={(e) => setFromId(e.target.value)}
              containerClassName="w-full sm:w-60"
              options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${formatMoney(a.balance, { decimals: 0 })}` }))}
            />
          ) : null
        }
      />

      <Card className="mx-auto mb-5 max-w-2xl">
        <CardContent className="py-4">
          <StepProgress steps={STEPS} current={step} />
        </CardContent>
      </Card>

      <AnimatePresence mode="wait">
        {/* ---------------- Step 1 ---------------- */}
        {step === 0 ? (
          <motion.div key="s0" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <Card className="mx-auto max-w-2xl">
              <CardContent className="space-y-4 pt-5">
                <Tabs tabs={TABS} value={tab} onChange={setTab} />

                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    tab === 'other'
                      ? 'Search banks…'
                      : 'Search by name, account number or phone…'
                  }
                  icon={Search}
                  aria-label="Search recipients"
                />

                <TabPanel id={tab} active>
                  {tab === 'other' ? (
                    <div className="space-y-4">
                      <Select
                        label="Bank"
                        value={bankCode}
                        onChange={(e) => setBankCode(e.target.value)}
                        placeholder="Select the receiving bank"
                        options={GHANA_BANKS.filter((b) => !b.isAub).map((b) => ({ value: b.code, label: b.name }))}
                      />
                      <Input
                        label="Account number"
                        value={manualAccount}
                        onChange={(e) => setManualAccount(e.target.value.replace(/\D/g, ''))}
                        placeholder="10 or 13 digit account number"
                        inputMode="numeric"
                        maxLength={16}
                      />
                      <Input
                        label="Account name (optional)"
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="We'll verify it against the bank's records"
                      />

                      <div className="rounded-2xl border border-border p-4">
                        <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                          <Banknote className="h-4 w-4 text-gold-500" aria-hidden /> Or send to mobile money
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Select
                            label="Network"
                            value={momoNetwork}
                            onChange={(e) => setMomoNetwork(e.target.value)}
                            options={MOBILE_MONEY.map((m) => ({ value: m.id, label: m.name }))}
                          />
                          <Input
                            label="Mobile number"
                            value={momoPhone}
                            onChange={(e) => setMomoPhone(e.target.value)}
                            placeholder="024 455 6677"
                            inputMode="tel"
                            error={momoPhone && !isPhone(momoPhone) ? 'Enter a valid Ghana mobile number' : ''}
                          />
                        </div>
                        <Button
                          className="mt-3 w-full"
                          disabled={!isPhone(momoPhone)}
                          onClick={() => {
                            const network = MOBILE_MONEY.find((m) => m.id === momoNetwork)
                            setRecipient({
                              name: `${network.name} ${momoPhone}`,
                              account: `${network.id.toUpperCase()} ${normalizePhone(momoPhone)}`,
                              bank: network.name,
                              mode: 'momo',
                              nickname: momoPhone,
                            })
                            setStep(1)
                          }}
                        >
                          Continue with mobile money
                        </Button>
                      </div>

                      <Button
                        className="w-full"
                        disabled={!bankCode || manualAccount.length < 10}
                        onClick={() => {
                          const bank = GHANA_BANKS.find((b) => b.code === bankCode)
                          setRecipient({
                            name: manualName || `${bank?.name} account`,
                            account: manualAccount,
                            bank: bank?.name,
                            bankCode,
                            mode: 'bank',
                          })
                          setStep(1)
                        }}
                      >
                        Continue <ChevronRight className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border/70">
                      {recipientList.map((item) => (
                        <li key={item.account || item.name}>
                          <button
                            type="button"
                            onClick={() => {
                              setRecipient({ ...item, bank: item.bank || 'AUB Flash Bank' })
                              setStep(1)
                            }}
                            className="flex w-full items-center gap-3 rounded-xl px-1 py-3 text-left transition-colors hover:bg-muted/70"
                          >
                            <Avatar name={item.name} size="md" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{item.name}</span>
                              <span className="num block truncate text-xs text-muted-foreground">
                                {maskAccount(item.account, 4)} · {item.bank || 'AUB Flash Bank'}
                              </span>
                            </span>
                            {item.at ? <span className="shrink-0 text-2xs text-muted-foreground">{relativeTime(item.at)}</span> : null}
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                          </button>
                        </li>
                      ))}

                      {recipientList.length === 0 ? (
                        <EmptyState
                          icon={Users}
                          title="No recipients found"
                          description="Search by name, account number or phone — or switch to “Other bank” to enter the details manually."
                        />
                      ) : null}
                    </ul>
                  )}
                </TabPanel>
              </CardContent>
            </Card>
          </motion.div>
        ) : null}

        {/* ---------------- Step 2 ---------------- */}
        {step === 1 ? (
          <motion.div key="s1" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <Card className="mx-auto max-w-2xl">
              <CardContent className="space-y-5 pt-5">
                <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 p-3">
                  <Avatar name={recipient?.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{recipient?.name}</p>
                    <p className="num truncate text-xs text-muted-foreground">
                      {maskAccount(recipient?.account, 4)} · {recipient?.bank}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setStep(0)}>
                    Change
                  </Button>
                </div>

                <AmountKeypad
                  value={amount}
                  onChange={setAmount}
                  disabled={processing}
                  error={insufficient ? `Insufficient funds — ${formatMoney(source?.available || 0)} available` : ''}
                  hint={`Available ${formatMoney(source?.available || 0)} in ${source?.name}`}
                />

                <Input
                  label="Note (optional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Rent, March salary, thank you…"
                  maxLength={60}
                />

                <Switch
                  checked={saveBeneficiary}
                  onChange={setSaveBeneficiary}
                  label="Save as beneficiary"
                  description="Skip the search next time and pay them in two taps."
                />

                <Button className="w-full" size="lg" disabled={!canReview || processing} onClick={() => setStep(2)}>
                  Review transfer <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        ) : null}

        {/* ---------------- Step 3 ---------------- */}
        {step === 2 ? (
          <motion.div key="s2" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <Card className="mx-auto max-w-2xl">
              <CardContent className="space-y-5 pt-5">
                <div className="rounded-2xl border border-border bg-secondary/30 p-5 text-center">
                  <p className="text-2xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">You are sending</p>
                  <p className="num mt-1 text-4xl font-bold tracking-tight">{formatMoney(numericAmount)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">to {recipient?.name}</p>
                </div>

                <dl className="divide-y divide-border rounded-2xl border border-border px-4 py-1">
                  <KeyValue label="From" value={`${source?.name} · ${maskAccount(source?.number, 4)}`} />
                  <KeyValue label="Recipient" value={recipient?.name} />
                  <KeyValue label="Bank" value={recipient?.bank} />
                  <KeyValue label="Account" value={<span className="num text-xs">{maskAccount(recipient?.account, 4)}</span>} />
                  <KeyValue label="Amount" value={formatMoney(numericAmount)} />
                  <KeyValue label="Fee" value={<span className="font-semibold text-success">GHS 0.00</span>} />
                  <KeyValue label="Total debit" value={<span className="font-semibold">{formatMoney(numericAmount)}</span>} />
                  {note ? <KeyValue label="Note" value={note} /> : null}
                  <KeyValue label="Arrives" value="Instantly (24/7, including weekends)" />
                </dl>

                <div className="flex items-start gap-2.5 rounded-xl bg-secondary/40 p-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden />
                  <p className="text-2xs text-muted-foreground">
                    Transfers are irreversible once settled. Double-check the recipient before confirming — AUB Flash cannot
                    recall funds sent to the wrong account.
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button size="lg" onClick={() => setPinOpen(true)} disabled={processing}>
                    Confirm {formatMoney(numericAmount, { decimals: 0 })}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Processing overlay */}
      <AnimatePresence>
        {processing ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-background/90 backdrop-blur-xl"
            role="status"
            aria-live="polite"
          >
            <div className="surface w-full max-w-sm p-6 text-center">
              <ProcessingAnimation stages={PROCESSING_STAGES} />
              <p className="mt-3 text-2xs text-muted-foreground">Do not close this screen. Your funds are held until settlement completes.</p>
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
        title="Authorise transfer"
        subtitle={`${formatMoney(numericAmount)} to ${recipient?.name}`}
      />
    </PageTransition>
  )
}
