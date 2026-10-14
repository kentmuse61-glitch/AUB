import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {AlertTriangle, BadgeCheck, Check, Copy, CreditCard, Fingerprint, Globe2, Lock, Plus, RotateCcw, Scale, Settings2, ShieldCheck, Snowflake, Sparkles, Truck, Wallet, Zap} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import CreditCardVisual from '../../components/cards/CreditCardVisual.jsx'
import { PinModal } from '../../components/cards/PinPad.jsx'
import Confetti from '../../components/ui/Confetti.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Modal from '../../components/ui/Modal.jsx'
import Tabs, { TabPanel } from '../../components/ui/Tabs.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { KeyValue, Select, Switch } from '../../components/ui/primitives.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useTxStore } from '../../store/txStore.js'

import { CARD_PROFILES, VIRTUAL_CARD_PARTNERS } from '../../lib/constants.js'
import { revealCard, requestPhysicalCard } from '../../services/api.js'
import {cn, copyToClipboard, formatCardNumber, formatMoney} from '../../lib/utils.js'

const TABS = [
  { id: 'wallet', label: 'My cards', icon: Wallet },
  { id: 'studio', label: 'Issue virtual card', icon: Sparkles },
  { id: 'compare', label: 'Compare providers', icon: Scale },
  { id: 'physical', label: 'Physical card', icon: Truck },
]

const CONTROLS = [
  { id: 'online', label: 'Online payments', detail: 'E-commerce and in-app purchases', icon: Globe2 },
  { id: 'atm', label: 'ATM withdrawals', detail: 'Cash from any Ghana Interbank network ATM', icon: Wallet },
  { id: 'international', label: 'International use', detail: 'Non-GHS transactions and cross-border sites', icon: Globe2 },
  { id: 'contactless', label: 'Contactless tap', detail: 'Tap to pay in stores', icon: Zap },
  { id: 'recurring', label: 'Recurring charges', detail: 'Subscriptions and standing orders', icon: RotateCcw },
]

const LIMITS = [
  { id: 'online', label: 'Online spend', max: 250000 },
  { id: 'atm', label: 'ATM withdrawal', max: 20000 },
  { id: 'international', label: 'International', max: 150000 },
  { id: 'contactless', label: 'Contactless', max: 5000 },
]

export default function Cards() {
  const [params, setParams] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const verifyPin = useAuthStore((s) => s.verifyPin)
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled)
  const cards = useTxStore((s) => s.cards)
  const issueCard = useTxStore((s) => s.issueCard)
  const freezeCard = useTxStore((s) => s.freezeCard)
  const updateCardDetails = useTxStore((s) => s.updateCardDetails)

  const [tab, setTab] = useState(params.get('action') === 'new' ? 'studio' : 'wallet')
  const [selectedId, setSelectedId] = useState(cards[0]?.id || null)
  const [flipped, setFlipped] = useState(false)
  const [revealed, setRevealed] = useState(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState('')
  const [pinPurpose, setPinPurpose] = useState(null)
  const [busy, setBusy] = useState(false)
  const [justIssued, setJustIssued] = useState(null)
  const [limitsOpen, setLimitsOpen] = useState(false)

  // Issuance form
  const [profileId, setProfileId] = useState('aub-virtual')
  const [partnerId, setPartnerId] = useState('aub')
  const [label, setLabel] = useState('')
  const [network, setNetwork] = useState('Visa')

  // Physical card form
  const [physicalProfile, setPhysicalProfile] = useState('aub-gold')
  const [delivery, setDelivery] = useState('branch')
  const [address, setAddress] = useState('')
  const [physicalRequested, setPhysicalRequested] = useState(null)

  // Derived rather than mirrored into state: deleting or issuing a card can
  // never leave `selectedId` pointing at a card that no longer exists.
  const selected = cards.find((c) => c.id === selectedId) || cards[0] || null
  const profile = CARD_PROFILES.find((p) => p.id === selected?.profileId) || CARD_PROFILES[3]

  /* ---------------- reveal (gated) ---------------- */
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
    await pinPurpose?.()
  }

  const openReveal = () => {
    if (selected?.status === 'cancelled') { toast.error('This demo card has been cancelled by staff'); return }
    setPinPurpose(async () => {
      try {
        const res = await revealCard(selected.id)
        setRevealed({ cardId: selected.id, ...res })
        toast.success('Card details revealed', 'They will hide again after 60 seconds.')
        setTimeout(() => setRevealed(null), 60_000)
      } catch (error) {
        toast.error('Could not reveal card', error.message)
      }
    })
    setPinOpen(true)
  }

  /* ---------------- freeze ---------------- */
  const toggleFreeze = async () => {
    const next = !selected.frozen
    setBusy(true)
    const res = await freezeCard(selected.id, next)
    setBusy(false)
    if (!res.ok) {
      toast.error('Could not update card', res.error?.message)
      return
    }
    toast[next ? 'warning' : 'success'](next ? 'Card frozen' : 'Card unfrozen', next ? 'All new authorisations will be declined.' : 'Your card is live again.')
  }

  /* ---------------- controls & limits ---------------- */
  const toggleControl = async (id) => {
    const next = { ...selected.controls, [id]: !selected.controls[id] }
    const res = await updateCardDetails(selected.id, { controls: next })
    if (res.ok) toast.success(`${CONTROLS.find((c) => c.id === id)?.label} ${next[id] ? 'enabled' : 'disabled'}`)
    else toast.error('Could not update control', res.error?.message)
  }

  const setLimit = async (id, value) => {
    const limits = { ...selected.limits, [id]: Number(value) }
    const res = await updateCardDetails(selected.id, { limits })
    if (!res.ok) toast.error('Could not update limit', res.error?.message)
  }

  /* ---------------- issue ---------------- */
  const issue = async () => {
    setBusy(true)
    try {
      const card = await issueCard({
        userId: user.id,
        profileId,
        partnerId,
        label: label || `${VIRTUAL_CARD_PARTNERS.find((p) => p.id === partnerId)?.provider || 'AUB'} Virtual`,
        holder: user.fullName,
        network,
      })
      setJustIssued(card)
      setSelectedId(card.id)
      toast.success('Virtual card issued', `${card.network} •••• ${card.last4} is ready to use`)
      setLabel('')
      setParams({})
    } catch (error) {
      toast.error('Issuance failed', error.message)
    } finally {
      setBusy(false)
    }
  }

  /* ---------------- physical ---------------- */
  const orderPhysical = async () => {
    setBusy(true)
    try {
      const res = await requestPhysicalCard({ profileId: physicalProfile, delivery, address })
      setPhysicalRequested(res)
      toast.success('Card ordered', `Delivery in ${res.eta}`)
    } catch (error) {
      toast.error('Order failed', error.message)
    } finally {
      setBusy(false)
    }
  }

  const partner = VIRTUAL_CARD_PARTNERS.find((p) => p.id === partnerId)

  return (
    <PageTransition>
      <PageHeader
        title="Cards"
        description="Issue, control and secure every card on your profile."
        back
        actions={
          <Button size="sm" onClick={() => setTab('studio')}>
            <Plus className="h-4 w-4" aria-hidden /> New virtual card
          </Button>
        }
      />

      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />

      <TabPanel id="wallet" active={tab === 'wallet'}>
        {!cards.length ? (
          <EmptyState
            icon={CreditCard}
            title="No cards yet"
            description="Issue a free virtual card in about 30 seconds — no branch visit, no waiting."
            action={
              <Button onClick={() => setTab('studio')}>
                <Plus className="h-4 w-4" aria-hidden /> Issue a virtual card
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
            {/* Card carousel */}
            <div>
              <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                {cards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(card.id)
                      setRevealed(null)
                      setFlipped(false)
                    }}
                    aria-pressed={card.id === selected?.id}
                    className={cn(
                      'min-w-[230px] shrink-0 rounded-2xl border p-3 text-left transition-all',
                      card.id === selected?.id ? 'border-gold-500 bg-gold-500/8' : 'border-border bg-card hover:border-foreground/20',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{card.label || `${card.tier} ${card.network}`}</span>
                      {card.frozen ? <Snowflake className="h-3.5 w-3.5 shrink-0 text-sky-500" aria-label="Frozen" /> : null}
                    </div>
                    <p className="num mt-1 text-sm font-medium">•••• {card.last4}</p>
                    <p className="mt-0.5 text-2xs text-muted-foreground">
                      {card.type === 'virtual' ? 'Virtual' : 'Physical'} · {card.network}
                    </p>
                  </button>
                ))}
              </div>

              {selected ? (
                <motion.div key={selected.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
                  <CreditCardVisual
                    card={revealed?.cardId === selected.id ? { ...selected, pan: revealed.pan, cvv: revealed.cvv } : selected}
                    flipped={flipped}
                    onFlip={setFlipped}
                    revealed={revealed?.cardId === selected.id}
                    onToggleReveal={() => (revealed?.cardId === selected.id ? setRevealed(null) : openReveal())}
                  />
                </motion.div>
              ) : null}
            </div>

            {/* Controls */}
            {selected ? (
              <div className="space-y-4">
                <Card>
                  <CardHeader className="flex-row items-center justify-between space-y-0">
                    <div>
                      <CardTitle>{profile.name}</CardTitle>
                      <CardDescription>
                        {selected.type === 'virtual' ? 'Virtual' : 'Physical'} · {selected.network} · expires {selected.expiry}
                      </CardDescription>
                    </div>
                    <Badge tone={selected.status === 'cancelled' ? 'destructive' : selected.frozen ? 'info' : 'success'}>{selected.status === 'cancelled' ? 'Cancelled' : selected.frozen ? 'Frozen' : 'Active'}</Badge>
                  </CardHeader>
                  <CardContent>
                    {selected.adminControlled ? <p className="mb-3 rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning">This demo card is {selected.status} by staff. Contact the administrator to review the hold.</p> : null}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <Button variant={selected.frozen ? 'success' : 'outline'} onClick={toggleFreeze} disabled={Boolean(selected.adminControlled)} loading={busy} className="h-20 flex-col gap-1">
                        <Snowflake className="h-4 w-4" aria-hidden />
                        <span className="text-2xs">{selected.frozen ? 'Unfreeze' : 'Freeze'}</span>
                      </Button>
                      <Button variant="outline" onClick={openReveal} disabled={selected.status === 'cancelled'} className="h-20 flex-col gap-1">
                        <Fingerprint className="h-4 w-4" aria-hidden />
                        <span className="text-2xs">Reveal CVV</span>
                      </Button>
                      <Button variant="outline" onClick={() => setLimitsOpen(true)} disabled={selected.status === 'cancelled'} className="h-20 flex-col gap-1">
                        <Settings2 className="h-4 w-4" aria-hidden />
                        <span className="text-2xs">Set limits</span>
                      </Button>
                      <Button
                        variant="outline"
                        className="h-20 flex-col gap-1 text-destructive"
                        onClick={() =>
                          toast.info('Card replacement', 'A replacement will be issued to your registered address in 5 working days.')
                        }
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden />
                        <span className="text-2xs">Replace</span>
                      </Button>
                    </div>

                    {selected.creditLimit ? (
                      <div className="mt-4 rounded-2xl bg-secondary/40 p-4">
                        <div className="flex items-baseline justify-between">
                          <p className="text-xs text-muted-foreground">Credit used</p>
                          <p className="num text-sm font-semibold">
                            {formatMoney(selected.used, { decimals: 0 })} / {formatMoney(selected.creditLimit, { decimals: 0 })}
                          </p>
                        </div>
                        <Progress value={selected.used} max={selected.creditLimit} className="mt-2" tone={selected.used / selected.creditLimit > 0.7 ? 'warning' : 'gold'} />
                        <p className="mt-1.5 text-2xs text-muted-foreground">
                          {Math.round((selected.used / selected.creditLimit) * 100)}% utilised · keeping this under 30% protects your credit score
                        </p>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-gold-500" aria-hidden /> Transaction controls
                    </CardTitle>
                    <CardDescription>Changes take effect immediately across every channel.</CardDescription>
                  </CardHeader>
                  <CardContent className="divide-y divide-border">
                    {CONTROLS.map((control) => {
                      const Icon = control.icon
                      return (
                        <div key={control.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                          <Switch
                            checked={Boolean(selected.controls?.[control.id])}
                            onChange={() => toggleControl(control.id)}
                            label={control.label}
                            description={control.detail}
                          />
                        </div>
                      )
                    })}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Current limits</CardTitle>
                    <CardDescription>Daily ceilings per channel. Tap “Set limits” to change them.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {LIMITS.map((l) => (
                        <div key={l.id} className="rounded-xl bg-secondary/40 p-3">
                          <dt className="text-2xs text-muted-foreground">{l.label}</dt>
                          <dd className="num mt-0.5 text-sm font-semibold">
                            {selected.limits?.[l.id] === 0 ? 'Blocked' : formatMoney(selected.limits?.[l.id] || 0, { decimals: 0 })}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </CardContent>
                </Card>
              </div>
            ) : null}
          </div>
        )}
      </TabPanel>

      {/* ---------------- Issue studio ---------------- */}
      <TabPanel id="studio" active={tab === 'studio'}>
        <div className="grid gap-5 lg:grid-cols-[1fr_minmax(0,420px)]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-gold-500" aria-hidden /> Virtual card studio
              </CardTitle>
              <CardDescription>
                Generate a simulated card number with its own demo limits and controls. Perfect for subscriptions, one-off
                online purchases and vendor payments.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <p className="mb-2 text-sm font-medium">Card profile</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CARD_PROFILES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={profileId === p.id}
                      onClick={() => {
                        setProfileId(p.id)
                        setNetwork(p.network)
                      }}
                      className={cn(
                        'rounded-2xl border p-3 text-left transition-all',
                        profileId === p.id ? 'border-gold-500 bg-gold-500/8' : 'border-border hover:border-foreground/25',
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{p.name}</span>
                        {profileId === p.id ? <Check className="h-4 w-4 text-gold-500" aria-hidden /> : null}
                      </span>
                      <span className="mt-0.5 block text-2xs text-muted-foreground">
                        {p.network} · {p.kind} · {p.annualFee ? `${formatMoney(p.annualFee, { decimals: 0 })}/yr` : 'No annual fee'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium">Issuing partner</p>
                <Select
                  aria-label="Issuing partner"
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  options={VIRTUAL_CARD_PARTNERS.map((p) => ({
                    value: p.id,
                    label: `${p.provider} — ${p.issuanceFee === 0 ? 'GHS 0 issuance' : `GHS ${p.issuanceFee} issuance`} · ${p.network}`,
                  }))}
                  hint={partner ? `Best for: ${partner.best}. ${partner.kyc}. Cards arrive in ${partner.speed}.` : undefined}
                />
                {partner && !partner.native ? (
                  <p className="mt-2 flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-2xs text-muted-foreground">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                    Routing to {partner.provider} requires their KYC and their terms. AUB acts as the funding rail only —
                    the card is issued and controlled by {partner.provider}.
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Card label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Subscriptions" maxLength={24} />
                <Select
                  label="Network"
                  value={network}
                  onChange={(e) => setNetwork(e.target.value)}
                  options={[
                    { value: 'Visa', label: 'Visa' },
                    { value: 'Mastercard', label: 'Mastercard' },
                  ]}
                />
              </div>

              <dl className="divide-y divide-border rounded-2xl border border-border px-4 py-1">
                <KeyValue label="Issuance fee" value={<span className="font-semibold text-success">{formatMoney(partner?.issuanceFee ?? 0)}</span>} />
                <KeyValue label="Monthly fee" value={formatMoney(partner?.monthlyFee ?? 0)} />
                <KeyValue label="FX markup" value={`${(partner?.fx ?? 1).toFixed(2)}%`} />
                <KeyValue label="Available in" value={partner?.region || '—'} />
              </dl>

              <Button className="w-full" size="lg" onClick={issue} loading={busy}>
                <Sparkles className="h-4 w-4" aria-hidden /> Issue {CARD_PROFILES.find((p) => p.id === profileId)?.name}
              </Button>
              <p className="text-center text-2xs text-muted-foreground">
                A Luhn-valid PAN is generated locally for this demo. Production issuance goes through a PCI-DSS Level 1
                processor — card data never touches the browser.
              </p>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <div className="surface p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Preview</p>
              <CreditCardVisual
                card={{
                  id: `preview-${profileId}-${partnerId}`,
                  profileId,
                  network,
                  holder: user?.fullName || 'AUB CARDHOLDER',
                  expiry: '12/29',
                  type: 'virtual',
                }}
                compact
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Why virtual cards?</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2.5">
                  {[
                    ['One card per merchant', 'A leak on one site never exposes the rest of your money.'],
                    ['Disposable numbers', 'Burn a card after a free trial and the renewal simply fails.'],
                    ['Instant issuance', 'Live in about 30 seconds — no courier, no branch.'],
                    ['Hard limits', 'Cap online, ATM, international and contactless spend separately.'],
                  ].map(([title, detail]) => (
                    <li key={title} className="flex items-start gap-2.5">
                      <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden />
                      <span>
                        <span className="block text-xs font-semibold">{title}</span>
                        <span className="block text-2xs text-muted-foreground">{detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </TabPanel>

      {/* ---------------- Compare providers ---------------- */}
      <TabPanel id="compare" active={tab === 'compare'}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-gold-500" aria-hidden /> Virtual card providers compared
            </CardTitle>
            <CardDescription>
              Publicly advertised fees from market research, October 2026. AUB issues natively; the others are shown
              so you can compare before you route a wallet elsewhere.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-2xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 pr-3 font-semibold">Provider</th>
                    <th className="py-2.5 pr-3 font-semibold">Network</th>
                    <th className="py-2.5 pr-3 font-semibold">Issuance</th>
                    <th className="py-2.5 pr-3 font-semibold">Monthly</th>
                    <th className="py-2.5 pr-3 font-semibold">FX</th>
                    <th className="py-2.5 pr-3 font-semibold">KYC</th>
                    <th className="py-2.5 pr-3 font-semibold">Top-up</th>
                    <th className="py-2.5 pr-3 font-semibold">Speed</th>
                    <th className="py-2.5 font-semibold">Best for</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {VIRTUAL_CARD_PARTNERS.map((p) => (
                    <tr key={p.id} className={cn('transition-colors hover:bg-muted/50', p.native && 'bg-gold-500/6')}>
                      <td className="py-3 pr-3">
                        <span className="flex items-center gap-2 font-medium">
                          {p.provider}
                          {p.native ? <Badge tone="gold" size="sm">Native</Badge> : null}
                        </span>
                        <span className="block text-2xs text-muted-foreground">{p.region}</span>
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground">{p.network}</td>
                      <td className="num py-3 pr-3 font-medium">{p.issuanceFee === 0 ? 'Free' : `GHS ${p.issuanceFee}`}</td>
                      <td className="num py-3 pr-3 text-muted-foreground">{p.monthlyFee === 0 ? 'Free' : `GHS ${p.monthlyFee}`}</td>
                      <td className="num py-3 pr-3 text-muted-foreground">{p.fx.toFixed(2)}%</td>
                      <td className="py-3 pr-3 text-2xs text-muted-foreground">{p.kyc}</td>
                      <td className="py-3 pr-3 text-2xs text-muted-foreground">{p.topUp}</td>
                      <td className="py-3 pr-3 text-2xs text-muted-foreground">{p.speed}</td>
                      <td className="py-3 text-xs">{p.best}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Notice tone="warning" title="“Free” means free to hold">
                Legitimate providers charge nothing to create or hold a card, but you still fund the purchase itself. Anyone
                promising free credit is describing a loan, not a card.
              </Notice>
              <Notice tone="warning" title="No-KYC cards carry real risk">
                Verification-free issuers cannot offer chargebacks, deposit insurance or fraud recovery. Treat them as
                disposable wallets, never as a bank account.
              </Notice>
              <Notice tone="success" title="What AUB guarantees">
                Native AUB Virtual cards are issued under a Bank of Ghana licence, protected by the Ghana Deposit Protection
                Scheme, and recoverable within minutes if compromised.
              </Notice>
            </div>
          </CardContent>
        </Card>
      </TabPanel>

      {/* ---------------- Physical card ---------------- */}
      <TabPanel id="physical" active={tab === 'physical'}>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-gold-500" aria-hidden /> Order a physical card
              </CardTitle>
              <CardDescription>Delivered to a branch or your address in 3–5 working days.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {physicalRequested ? (
                <div className="rounded-2xl border border-success/30 bg-success/8 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-success">
                    <Check className="h-4 w-4" aria-hidden /> Order confirmed
                  </p>
                  <dl className="mt-2 divide-y divide-border/60 text-xs">
                    <KeyValue label="Reference" value={<span className="num">{physicalRequested.id}</span>} />
                    <KeyValue label="Card" value={CARD_PROFILES.find((p) => p.id === physicalRequested.profileId)?.name} />
                    <KeyValue label="Delivery" value={physicalRequested.delivery === 'branch' ? 'East Legon branch' : physicalRequested.address} />
                    <KeyValue label="ETA" value={physicalRequested.eta} />
                  </dl>
                </div>
              ) : null}

              <Select
                label="Card type"
                value={physicalProfile}
                onChange={(e) => setPhysicalProfile(e.target.value)}
                options={CARD_PROFILES.filter((p) => p.id !== 'aub-virtual').map((p) => ({
                  value: p.id,
                  label: `${p.name} — ${p.annualFee ? `${formatMoney(p.annualFee, { decimals: 0 })}/yr` : 'no annual fee'}`,
                }))}
              />
              <Select
                label="Delivery method"
                value={delivery}
                onChange={(e) => setDelivery(e.target.value)}
                options={[
                  { value: 'branch', label: 'Collect at a branch (free)' },
                  { value: 'courier', label: 'Courier to my address (GHS 35)' },
                ]}
              />
              {delivery === 'courier' ? (
                <Input label="Delivery address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="12 Ridgeway Close, East Legon, Accra" />
              ) : null}

              <Button className="w-full" size="lg" onClick={orderPhysical} loading={busy} disabled={delivery === 'courier' && address.trim().length < 10}>
                <Lock className="h-4 w-4" aria-hidden /> Place order
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-4">
            {CARD_PROFILES.filter((p) => p.id !== 'aub-virtual').map((p) => (
              <div key={p.id} className="surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{p.name}</p>
                    <p className="text-2xs text-muted-foreground">
                      {p.network} · {p.kind} · {p.tier}
                    </p>
                  </div>
                  <Badge tone={p.annualFee ? 'outline' : 'success'}>{p.annualFee ? `${formatMoney(p.annualFee, { decimals: 0 })}/yr` : 'Free'}</Badge>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {p.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-2xs text-muted-foreground">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-gold-500" aria-hidden />
                      {perk}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-2xs text-muted-foreground">
                  <span>FX {p.fx}%</span>
                  <span>{p.atmMonthly === -1 ? 'Unlimited' : p.atmMonthly} free ATM / month</span>
                  <span>Online limit {formatMoney(p.limits.online, { decimals: 0 })}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </TabPanel>

      {/* Limits modal */}
      <Modal
        open={limitsOpen}
        onClose={() => setLimitsOpen(false)}
        title="Set card limits"
        description="Daily ceilings. Changes apply immediately."
        footer={
          <Button className="w-full" onClick={() => setLimitsOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="space-y-5">
          {LIMITS.map((l) => (
            <div key={l.id}>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor={`limit-${l.id}`} className="text-sm font-medium">
                  {l.label}
                </label>
                <span className="num text-sm font-semibold">{formatMoney(selected?.limits?.[l.id] || 0, { decimals: 0 })}</span>
              </div>
              <input
                id={`limit-${l.id}`}
                type="range"
                min={0}
                max={l.max}
                step={500}
                value={selected?.limits?.[l.id] || 0}
                onChange={(e) => setLimit(l.id, e.target.value)}
                className="w-full accent-[#D4AF37]"
              />
              <div className="mt-1 flex justify-between text-2xs text-muted-foreground">
                <span>Blocked</span>
                <span>{formatMoney(l.max, { decimals: 0 })}</span>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Issued-card reveal */}
      <AnimatePresence>
        {justIssued ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-background/92 p-4 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
          >
            <Confetti active />
            <motion.div
              initial={{ scale: 0.94, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 24 }}
              className="surface w-full max-w-md p-6 text-center"
            >
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-success/12">
                <Sparkles className="h-6 w-6 text-success" aria-hidden />
              </span>
              <h2 className="text-lg font-semibold tracking-tight">Your card is live</h2>
              <p className="mt-1 text-sm text-muted-foreground">Add it to Apple Pay or Google Pay and start spending now.</p>

              <div className="mt-5 flex justify-center">
                <CreditCardVisual card={justIssued} compact revealed />
              </div>

              <dl className="mt-5 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1 text-left">
                <KeyValue
                  label="Card number"
                  value={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5"
                      onClick={() => {
                        copyToClipboard(formatCardNumber(justIssued.pan))
                        toast.success('Card number copied')
                      }}
                    >
                      <span className="num font-mono text-xs">{formatCardNumber(justIssued.pan)}</span>
                      <Copy className="h-3 w-3 text-muted-foreground" aria-hidden />
                    </button>
                  }
                />
                <KeyValue label="Expiry" value={<span className="num text-xs">{justIssued.expiry}</span>} />
                <KeyValue
                  label="CVV"
                  value={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5"
                      onClick={() => {
                        copyToClipboard(justIssued.cvv)
                        toast.success('CVV copied')
                      }}
                    >
                      <span className="num font-mono text-xs">{justIssued.cvv}</span>
                      <Copy className="h-3 w-3 text-muted-foreground" aria-hidden />
                    </button>
                  }
                />
              </dl>

              <Button
                className="mt-5 w-full"
                size="lg"
                onClick={() => {
                  setJustIssued(null)
                  setTab('wallet')
                }}
              >
                Add to my wallet
              </Button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <PinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onConfirm={confirmPin}
        error={pinError}
        showBiometric={biometricEnabled}
        title="Verify your identity"
        subtitle="Card details are protected behind your PIN."
      />
    </PageTransition>
  )
}

function Notice({ tone = 'warning', title, children }) {
  const tones = {
    warning: 'border-warning/30 bg-warning/8 text-warning',
    success: 'border-success/30 bg-success/8 text-success',
  }
  return (
    <div className={cn('rounded-2xl border p-4', tones[tone])}>
      <p className="flex items-center gap-2 text-xs font-semibold">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {title}
      </p>
      <p className="mt-1.5 text-2xs leading-relaxed text-muted-foreground">{children}</p>
    </div>
  )
}
