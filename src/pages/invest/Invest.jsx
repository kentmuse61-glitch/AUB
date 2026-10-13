import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {ArrowUpRight, CalendarClock, Coins, LineChart, PiggyBank, Plus, Shield} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Modal from '../../components/ui/Modal.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { KeyValue, SegmentedControl, Select, StatTile } from '../../components/ui/primitives.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import { SuccessAnimation } from '../../components/cards/AmountKeypad.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { INVESTMENT_PRODUCTS } from '../../lib/constants.js'
import { cn, formatDate, formatMoney, percent } from '../../lib/utils.js'
import { useNow } from '../../hooks/useNow.js'

const RISK_TONE = { Low: 'success', Sovereign: 'info', Medium: 'warning', High: 'destructive' }

export default function Invest() {
  const user = useAuthStore((s) => s.user)
  const investments = useTxStore((s) => s.investments)
  const goals = useTxStore((s) => s.goals)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccount = useUserStore((s) => s.activeAccount())
  const invest = useTxStore((s) => s.invest)
  const contribute = useTxStore((s) => s.contribute)

  const [tab, setTab] = useState('products')
  const [product, setProduct] = useState(null)
  const [amount, setAmount] = useState('')
  const [fromId, setFromId] = useState(activeAccount?.id)
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [goalTarget, setGoalTarget] = useState(null)
  const [goalAmount, setGoalAmount] = useState('')

  const source = accounts.find((a) => a.id === fromId) || activeAccount
  const invested = investments.reduce((s, i) => s + i.principal, 0)
  const accrued = investments.reduce((s, i) => s + (i.accrued || 0), 0)
  const projected = investments.reduce((s, i) => s + i.principal * (i.rate / 100), 0)

  const now = useNow()
  const projectedValue = useMemo(() => {
    return investments.map((inv) => {
      if (!inv.maturity) return { ...inv, currentValue: inv.principal + (inv.accrued || 0), daysLeft: null }
      const maturity = new Date(inv.maturity).getTime()
      const daysLeft = Math.max(0, Math.ceil((maturity - now) / 86_400_000))
      const totalInterest = inv.principal * (inv.rate / 100)
      const elapsedRatio = inv.principal && daysLeft !== null ? Math.max(0, Math.min(1, 1 - daysLeft / 365)) : 1
      return { ...inv, daysLeft, currentValue: inv.principal + totalInterest * elapsedRatio }
    })
  }, [investments, now])

  const buy = async () => {
    if (!product || !Number(amount)) return
    if (Number(amount) > (source?.available || 0)) {
      toast.error('Insufficient funds', `Only ${formatMoney(source?.available || 0)} available in ${source?.name}.`)
      return
    }
    setBusy(true)
    const res = await invest({
      userId: user.id,
      accountId: source.id,
      productId: product.id,
      name: product.name,
      principal: Number(amount),
      rate: product.rate,
      termDays: product.term,
    })
    setBusy(false)
    if (!res.ok) {
      toast.error('Purchase failed', res.error?.message)
      return
    }
    setReceipt({ ...res.investment, product })
    setProduct(null)
    setAmount('')
  }

  if (receipt) {
    return (
      <PageTransition>
        <PageHeader title="Investment placed" />
        <Card className="mx-auto max-w-lg">
          <CardContent className="py-8 text-center">
            <SuccessAnimation label={`${formatMoney(receipt.principal, { decimals: 0 })} invested`} />
            <p className="mt-1 text-sm text-muted-foreground">{receipt.name}</p>
            <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1 text-left">
              <KeyValue label="Reference" value={<span className="num font-mono text-xs">{receipt.reference}</span>} />
              <KeyValue label="Rate" value={`${receipt.rate}% p.a.`} />
              <KeyValue label="Matures" value={receipt.maturity ? formatDate(receipt.maturity, { day: '2-digit', month: 'short', year: 'numeric' }) : 'Open-ended'} />
              <KeyValue label="Expected interest" value={formatMoney((receipt.principal * receipt.rate) / 100)} />
              <KeyValue label="Debited from" value={`${source?.name} · ${source?.number.slice(-4)}`} />
            </dl>
            <Button className="mt-6 w-full" size="lg" onClick={() => setReceipt(null)}>
              Back to investments
            </Button>
          </CardContent>
        </Card>
      </PageTransition>
    )
  }

  return (
    <PageTransition>
      <PageHeader
        title="Invest & save"
        description="Treasury bills, fixed deposits, money market funds and savings goals — all from GHS 200."
        back
        actions={
          <Button size="sm" onClick={() => setTab('products')}>
            <Plus className="h-4 w-4" aria-hidden /> New investment
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Invested" value={formatMoney(invested, { decimals: 0 })} sub={`${investments.length} positions`} />
        <StatTile label="Interest earned" value={formatMoney(accrued)} tone="gold" sub="Year to date" />
        <StatTile label="Projected annual" value={formatMoney(projected, { decimals: 0 })} sub="At current rates" />
        <StatTile
          label="Current value"
          value={formatMoney(projectedValue.reduce((s, i) => s + i.currentValue, 0), { decimals: 0 })}
          sub="Including accrual"
        />
      </div>

      <SegmentedControl
        ariaLabel="Section"
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'products', label: 'Products' },
          { value: 'portfolio', label: `My portfolio${investments.length ? ` (${investments.length})` : ''}` },
          { value: 'goals', label: `Goals${goals.length ? ` (${goals.length})` : ''}` },
        ]}
      />

      {tab === 'products' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {INVESTMENT_PRODUCTS.map((p, i) => {
            const example = (10000 * p.rate) / 100
            return (
              <motion.article
                key={p.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="surface flex flex-col p-5 transition-shadow hover:shadow-lift"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-gradient text-gold-400">
                    {p.risk === 'Sovereign' ? <Shield className="h-5 w-5" aria-hidden /> : p.term ? <CalendarClock className="h-5 w-5" aria-hidden /> : <LineChart className="h-5 w-5" aria-hidden />}
                  </span>
                  <Badge tone={RISK_TONE[p.risk] || 'outline'}>{p.risk} risk</Badge>
                </div>

                <h3 className="mt-3 text-base font-semibold">{p.name}</h3>
                <p className="mt-1 flex-1 text-2xs leading-relaxed text-muted-foreground">
                  {p.term
                    ? `Locked for ${p.term} days. Interest is credited at maturity and rolled over automatically unless you opt out.`
                    : 'Open-ended. Withdraw any business day with no penalty and no lock-in period.'}
                </p>

                <div className="mt-4 flex items-end justify-between">
                  <div>
                    <p className="num text-3xl font-bold tracking-tight text-gold-600 dark:text-gold-400">{p.rate}%</p>
                    <p className="text-2xs text-muted-foreground">per annum</p>
                  </div>
                  <div className="text-right text-2xs text-muted-foreground">
                    <p>Minimum</p>
                    <p className="num font-semibold text-foreground">{formatMoney(p.min, { decimals: 0 })}</p>
                  </div>
                </div>

                <p className="mt-3 rounded-lg bg-gold-500/8 p-2.5 text-2xs text-muted-foreground">
                  GHS 10,000 would earn about{' '}
                  <span className="num font-semibold text-foreground">{formatMoney(example, { decimals: 0 })}</span> a year
                </p>

                <Button
                  className="mt-4 w-full"
                  onClick={() => {
                    setProduct(p)
                    setAmount(String(Math.max(p.min, 10000)))
                  }}
                >
                  Invest now <ArrowUpRight className="h-4 w-4" aria-hidden />
                </Button>
              </motion.article>
            )
          })}
        </div>
      ) : null}

      {tab === 'portfolio' ? (
        investments.length ? (
          <div className="space-y-4">
            {projectedValue.map((inv) => (
              <Card key={inv.id}>
                <CardHeader className="flex-row items-start justify-between space-y-0">
                  <div>
                    <CardTitle>{inv.name}</CardTitle>
                    <CardDescription>
                      Placed {inv.createdAt ? formatDate(inv.createdAt, { day: '2-digit', month: 'short', year: 'numeric' }) : '—'} ·{' '}
                      {inv.rate}% p.a.
                    </CardDescription>
                  </div>
                  <Badge tone={inv.status === 'active' ? 'success' : 'outline'}>{inv.status === 'active' ? 'Active' : inv.status}</Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <MiniStat label="Principal" value={formatMoney(inv.principal, { decimals: 0 })} />
                    <MiniStat label="Current value" value={formatMoney(inv.currentValue, { decimals: 0 })} tone="success" />
                    <MiniStat label="Accrued" value={formatMoney(inv.accrued || 0, { decimals: 0 })} />
                    <MiniStat label={inv.maturity ? 'Matures in' : 'Type'} value={inv.daysLeft !== null ? `${inv.daysLeft} days` : 'Open-ended'} />
                  </div>
                  {inv.maturity ? (
                    <Progress
                      value={Math.max(0, 100 - percent(inv.daysLeft || 0, 365))}
                      max={100}
                      label="Term elapsed"
                      showValue
                      tone="gold"
                    />
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toast.info('Top up', `Add to ${inv.name} at the same ${inv.rate}% rate.`)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden /> Top up
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        inv.maturity
                          ? toast.warning('Early withdrawal', 'Breaking a fixed term forfeits accrued interest on this position.')
                          : toast.success('Redeemed', `${formatMoney(inv.currentValue, { decimals: 0 })} returned to ${source?.name}.`)
                      }
                    >
                      Redeem
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Empty title="No investments yet" description="Start with a 91-day Treasury Bill from GHS 500 — the safest place to park spare cash.">
            <Button onClick={() => setTab('products')}>Browse products</Button>
          </Empty>
        )
      ) : null}

      {tab === 'goals' ? (
        goals.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {goals.map((goal) => (
              <Card key={goal.id}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${goal.color}22`, color: goal.color }}>
                      <PiggyBank className="h-5 w-5" aria-hidden />
                    </span>
                    <Badge tone={percent(goal.saved, goal.target) >= 80 ? 'success' : 'outline'}>{percent(goal.saved, goal.target)}%</Badge>
                  </div>
                  <h3 className="text-sm font-semibold">{goal.name}</h3>
                  <Progress value={goal.saved} max={goal.target} tone="gold" />
                  <p className="num text-2xs text-muted-foreground">
                    {formatMoney(goal.saved, { decimals: 0 })} of {formatMoney(goal.target, { decimals: 0 })} · target{' '}
                    {formatDate(goal.deadline, { month: 'short', year: 'numeric' })}
                  </p>
                  <p className="text-2xs text-muted-foreground">Auto-saves {formatMoney(goal.autoSave, { decimals: 0 })} every month</p>
                  <Button className="w-full" size="sm" onClick={() => setGoalTarget(goal)}>
                    <Plus className="h-3.5 w-3.5" aria-hidden /> Add funds
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Empty title="No goals yet" description="Create a goal and AUB Flash will round up your spending and auto-save the difference." />
        )
      ) : null}

      {/* Buy modal */}
      <Modal
        open={Boolean(product)}
        onClose={() => setProduct(null)}
        title={`Invest in ${product?.name || ''}`}
        size="sm"
        footer={
          <Button className="w-full" onClick={buy} loading={busy} disabled={!Number(amount) || Number(amount) < (product?.min || 0)}>
            Confirm {amount ? formatMoney(Number(amount), { decimals: 0 }) : 'investment'}
          </Button>
        }
      >
        {product ? (
          <div className="space-y-4">
            <Select
              label="Fund from"
              value={source?.id}
              onChange={(e) => setFromId(e.target.value)}
              options={accounts.map((a) => ({ value: a.id, label: `${a.name} · ${formatMoney(a.balance, { decimals: 0 })}` }))}
            />
            <Input
              label="Amount (GHS)"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
              inputMode="decimal"
              hint={`Minimum ${formatMoney(product.min, { decimals: 0 })}`}
              error={Number(amount) && Number(amount) < product.min ? `Minimum is ${formatMoney(product.min, { decimals: 0 })}` : ''}
            />
            <div className="flex flex-wrap gap-2">
              {[product.min, 10000, 25000, 50000].filter((v, i, arr) => arr.indexOf(v) === i).map((v) => (
                <Button key={v} size="sm" variant="outline" onClick={() => setAmount(String(v))}>
                  {formatMoney(v, { decimals: 0 })}
                </Button>
              ))}
            </div>
            <dl className="divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1">
              <KeyValue label="Rate" value={`${product.rate}% p.a.`} />
              <KeyValue label="Term" value={product.term ? `${product.term} days` : 'Open-ended'} />
              <KeyValue label="Expected interest" value={formatMoney(((Number(amount) || 0) * product.rate) / 100)} />
              <KeyValue label="Risk" value={<Badge tone={RISK_TONE[product.risk]}>{product.risk}</Badge>} />
            </dl>
          </div>
        ) : null}
      </Modal>

      {/* Goal contribution */}
      <Modal
        open={Boolean(goalTarget)}
        onClose={() => setGoalTarget(null)}
        title={`Add to ${goalTarget?.name || ''}`}
        size="sm"
        footer={
          <Button
            className="w-full"
            loading={busy}
            disabled={!Number(goalAmount)}
            onClick={async () => {
              setBusy(true)
              const res = await contribute(goalTarget.id, Number(goalAmount), user.id, source?.id)
              setBusy(false)
              if (res.ok) {
                toast.success('Added to goal', `${formatMoney(Number(goalAmount))} into ${goalTarget.name}`)
                setGoalTarget(null)
                setGoalAmount('')
              } else {
                toast.error('Could not add funds', res.error?.message)
              }
            }}
          >
            Add {goalAmount ? formatMoney(Number(goalAmount), { decimals: 0 }) : 'funds'}
          </Button>
        }
      >
        <Input
          label="Amount (GHS)"
          value={goalAmount}
          onChange={(e) => setGoalAmount(e.target.value.replace(/[^\d.]/g, ''))}
          inputMode="decimal"
          autoFocus
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {[100, 500, 1000, 5000].map((v) => (
            <Button key={v} size="sm" variant="outline" onClick={() => setGoalAmount(String(v))}>
              {formatMoney(v, { decimals: 0 })}
            </Button>
          ))}
        </div>
      </Modal>
    </PageTransition>
  )
}

function MiniStat({ label, value, tone }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-3">
      <p className="text-2xs text-muted-foreground">{label}</p>
      <p className={cn('num mt-0.5 text-sm font-semibold', tone === 'success' && 'text-success')}>{value}</p>
    </div>
  )
}

function Empty({ title, description, children }) {
  return (
    <div className="surface flex flex-col items-center px-6 py-14 text-center">
      <span className="relative mb-4">
        <span className="absolute inset-0 animate-pulse-ring rounded-full bg-gold-500/20" aria-hidden />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
          <Coins className="h-7 w-7 text-muted-foreground" aria-hidden />
        </span>
      </span>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  )
}
