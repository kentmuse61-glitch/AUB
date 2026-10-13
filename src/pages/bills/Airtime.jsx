import { useMemo, useState } from 'react'
import {motion} from 'framer-motion'
import { Check, ChevronRight, Clock, Smartphone, Wifi } from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import AmountKeypad, { SuccessAnimation } from '../../components/cards/AmountKeypad.jsx'
import { PinModal } from '../../components/cards/PinPad.jsx'
import { Button } from '../../components/ui/Button.jsx'
import {Card, CardContent} from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import { KeyValue, SegmentedControl, Select, Switch } from '../../components/ui/primitives.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { MOBILE_MONEY } from '../../lib/constants.js'
import { cn, formatMoney } from '../../lib/utils.js'
import { detectNetwork, isPhone, localPhone, normalizePhone } from '../../lib/validate.js'

const BUNDLES = {
  mtn: [
    { id: 'm1', label: '1GB · 30 days', price: 15 },
    { id: 'm2', label: '3GB · 30 days', price: 35 },
    { id: 'm3', label: '10GB · 30 days', price: 90 },
    { id: 'm4', label: 'Unlimited night', price: 8 },
  ],
  vodafone: [
    { id: 'v1', label: '1.5GB · 30 days', price: 18 },
    { id: 'v2', label: '5GB · 30 days', price: 45 },
    { id: 'v3', label: '15GB · 30 days', price: 120 },
    { id: 'v4', label: 'Social bundle', price: 10 },
  ],
  airteltigo: [
    { id: 'a1', label: '1GB · 30 days', price: 12 },
    { id: 'a2', label: '4GB · 30 days', price: 38 },
    { id: 'a3', label: '12GB · 30 days', price: 95 },
    { id: 'a4', label: 'Weekend bundle', price: 7 },
  ],
}

export default function Airtime() {
  const user = useAuthStore((s) => s.user)
  const verifyPin = useAuthStore((s) => s.verifyPin)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccount = useUserStore((s) => s.activeAccount())
  const airtime = useTxStore((s) => s.airtime)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])

  const [mode, setMode] = useState('airtime')
  const [network, setNetwork] = useState('mtn')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [bundle, setBundle] = useState(null)
  const [saveNumber, setSaveNumber] = useState(true)
  const [fromId, setFromId] = useState(activeAccount?.id)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)

  const source = accounts.find((a) => a.id === fromId) || activeAccount
  const detected = detectNetwork(phone)
  const insufficient = Number(amount) > (source?.available || 0)

  const recentNumbers = useMemo(() => {
    const seen = new Map()
    ledger
      .filter((t) => t.category === 'airtime')
      .forEach((t) => {
        const num = t.phone || t.counterparty?.split(' ').pop()
        if (num && !seen.has(num)) seen.set(num, { phone: num, at: t.createdAt, network: t.network })
      })
    return [...seen.values()].slice(0, 5)
  }, [ledger])

  // Auto-select the network from the number prefix.
  const onPhoneChange = (value) => {
    setPhone(value)
    const net = detectNetwork(value)
    if (net) setNetwork(net)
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
    setBusy(true)
    const networkName = MOBILE_MONEY.find((m) => m.id === network)?.name || network
    const result = await airtime({
      userId: user.id,
      accountId: source.id,
      network: bundle ? `${networkName} ${bundle.label}` : networkName,
      phone: normalizePhone(phone),
      amount: Number(amount),
    })
    setBusy(false)
    if (!result.ok) {
      toast.error('Purchase failed', result.error?.message)
      return
    }
    setReceipt({ ...result.entry, amount: Number(amount), networkName, phone: normalizePhone(phone), bundle })
  }

  const reset = () => {
    setReceipt(null)
    setAmount('')
    setBundle(null)
  }

  if (receipt) {
    return (
      <PageTransition>
        <PageHeader title="Purchase complete" />
        <Card className="mx-auto max-w-lg">
          <CardContent className="py-8 text-center">
            <SuccessAnimation label={`${formatMoney(receipt.amount)} ${mode === 'bundle' ? 'bundle' : 'airtime'}`} />
            <p className="mt-1 text-sm text-muted-foreground">
              {receipt.networkName} · <span className="num">{receipt.phone}</span>
            </p>
            {receipt.bundle ? (
              <p className="mt-1 text-xs font-medium text-foreground">{receipt.bundle.label}</p>
            ) : null}

            <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1 text-left">
              <KeyValue label="Reference" value={<span className="num font-mono text-xs">{receipt.reference}</span>} />
              <KeyValue label="Charged to" value={`${source?.name} · ${source?.number.slice(-4)}`} />
              <KeyValue label="Status" value={<span className="font-medium text-success">Delivered</span>} />
            </dl>

            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={reset}>
                Buy again
              </Button>
              <Button onClick={() => window.location.assign('/transactions')}>View transactions</Button>
            </div>
          </CardContent>
        </Card>
      </PageTransition>
    )
  }

  return (
    <PageTransition>
      <PageHeader
        title="Airtime & data"
        description="Top up any Ghanaian network instantly. No fees, no waiting."
        back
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

      <div className="mx-auto max-w-xl space-y-5">
        <SegmentedControl
          ariaLabel="Purchase type"
          className="w-full [&>button]:flex-1"
          value={mode}
          onChange={(v) => {
            setMode(v)
            setBundle(null)
            setAmount('')
          }}
          options={[
            { value: 'airtime', label: 'Airtime' },
            { value: 'bundle', label: 'Data bundle' },
          ]}
        />

        <Card>
          <CardContent className="space-y-4 pt-5">
            {recentNumbers.length ? (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Recent top-ups</p>
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {recentNumbers.map((r) => (
                    <button
                      key={r.phone}
                      type="button"
                      onClick={() => onPhoneChange(localPhone(r.phone))}
                      className="flex shrink-0 items-center gap-2 rounded-full border border-border bg-secondary/30 px-3 py-1.5 text-xs font-medium transition-colors hover:border-gold-500/45"
                    >
                      <Clock className="h-3 w-3 text-muted-foreground" aria-hidden />
                      <span className="num">{localPhone(r.phone)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <Input
              label="Phone number"
              value={phone}
              onChange={(e) => onPhoneChange(e.target.value)}
              placeholder="024 455 6677"
              inputMode="tel"
              autoFocus
              error={phone && !isPhone(phone) ? 'Enter a valid Ghana mobile number' : ''}
              hint={detected ? `Detected: ${MOBILE_MONEY.find((m) => m.id === detected)?.name}` : 'We detect the network automatically'}
            />

            <div>
              <p className="mb-2 text-sm font-medium">Network</p>
              <div className="grid grid-cols-3 gap-2">
                {MOBILE_MONEY.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={network === m.id}
                    onClick={() => setNetwork(m.id)}
                    className={cn(
                      'rounded-2xl border p-3 text-center transition-all',
                      network === m.id ? 'border-gold-500 bg-gold-500/10 shadow-soft' : 'border-border bg-card hover:border-foreground/25',
                    )}
                  >
                    <span className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full text-2xs font-bold" style={{ background: m.color, color: m.text }}>
                      {m.name.split(' ')[0].slice(0, 2).toUpperCase()}
                    </span>
                    <span className="block text-2xs font-medium leading-tight">{m.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {mode === 'bundle' ? (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
                <p className="mb-2 text-sm font-medium">Choose a bundle</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(BUNDLES[network] || []).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={bundle?.id === b.id}
                      onClick={() => {
                        setBundle(b)
                        setAmount(String(b.price))
                      }}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-all',
                        bundle?.id === b.id ? 'border-gold-500 bg-gold-500/10' : 'border-border hover:border-foreground/25',
                      )}
                    >
                      <span>
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <Wifi className="h-3.5 w-3.5 text-gold-500" aria-hidden /> {b.label}
                        </span>
                        <span className="num mt-0.5 block text-2xs text-muted-foreground">{formatMoney(b.price)}</span>
                      </span>
                      {bundle?.id === b.id ? <Check className="h-4 w-4 text-gold-500" aria-hidden /> : null}
                    </button>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 pt-5">
            <AmountKeypad
              value={amount}
              onChange={(v) => {
                setAmount(v)
                setBundle(null)
              }}
              label={mode === 'bundle' ? 'Bundle price' : 'Airtime amount'}
              error={insufficient ? `Insufficient funds — ${formatMoney(source?.available || 0)} available` : ''}
              hint={`Available ${formatMoney(source?.available || 0)} in ${source?.name}`}
              quickAmounts={mode === 'bundle' ? [] : [5, 10, 20, 50, 100]}
            />

            <Switch checked={saveNumber} onChange={setSaveNumber} label="Save this number" description="One tap next time from the recent list." />

            <Button className="w-full" size="lg" disabled={!isPhone(phone) || !Number(amount) || insufficient || busy} onClick={() => setPinOpen(true)}>
              Buy {amount ? formatMoney(Number(amount), { decimals: 0 }) : mode === 'bundle' ? 'bundle' : 'airtime'}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </CardContent>
        </Card>

        {!recentNumbers.length ? (
          <EmptyState
            icon={Smartphone}
            title="No recent top-ups"
            description="Your last five airtime purchases will appear here for one-tap repeats."
          />
        ) : null}
      </div>

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={confirmPin}
        error={pinError}
        busy={busy}
        showBiometric={biometricEnabled}
        title="Authorise purchase"
        subtitle={`${formatMoney(Number(amount))} · ${localPhone(phone)}`}
      />
    </PageTransition>
  )
}
