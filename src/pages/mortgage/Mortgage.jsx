import { ApplicationUpdates } from '../../components/lending/ApplicationUpdates.jsx'
import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {AreaChart as AreaChartIcon, ArrowRight, Building, Calculator, Check, Home, Info, Percent, Scale, Wallet} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Modal from '../../components/ui/Modal.jsx'
import {StatusBadge} from '../../components/ui/Badge.jsx'
import { KeyValue, Select, StatTile } from '../../components/ui/primitives.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import { SuccessAnimation } from '../../components/cards/AmountKeypad.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useTxStore } from '../../store/txStore.js'
import { MORTGAGE_PRODUCTS } from '../../lib/constants.js'
import { mortgageMonthly, estimateAffordability } from '../../services/api.js'
import { cn, formatCompact, formatDate, formatMoney, percent } from '../../lib/utils.js'

export default function Mortgage() {
  const user = useAuthStore((s) => s.user)
  const mortgages = useTxStore((s) => s.mortgages)

  const [price, setPrice] = useState(1800000)
  const [depositPct, setDepositPct] = useState(20)
  const [years, setYears] = useState(20)
  const [productId, setProductId] = useState('standard')
  const [income, setIncome] = useState(String(user?.monthlyIncome || 15000))
  const [commitments, setCommitments] = useState('0')
  const [affordability, setAffordability] = useState(null)
  const [checking, setChecking] = useState(false)
  const [application, setApplication] = useState(null)
  const [showSchedule, setShowSchedule] = useState(false)

  const product = MORTGAGE_PRODUCTS.find((p) => p.id === productId) || MORTGAGE_PRODUCTS[0]

  const plan = useMemo(() => {
    const deposit = (Number(price) * depositPct) / 100
    const principal = Math.max(0, Number(price) - deposit)
    const amort = mortgageMonthly(principal, product.apr, Number(years))
    const stampDuty = Number(price) * 0.0075
    const legalFees = Math.max(3500, Number(price) * 0.01)
    const valuation = 2500
    return {
      deposit,
      principal,
      ...amort,
      upfront: deposit + stampDuty + legalFees + valuation,
      stampDuty,
      legalFees,
      valuation,
      ltv: Number(price) ? Math.round((principal / Number(price)) * 100) : 0,
    }
  }, [depositPct, price, product.apr, years])

  const chartData = useMemo(() => {
    const rows = []
    let balance = plan.principal
    const r = product.apr / 100 / 12
    for (let i = 1; i <= Number(years); i++) {
      const yearInterest = balance * r * 12 * 0.98
      const yearPrincipal = plan.monthly * 12 - yearInterest
      balance = Math.max(0, balance - yearPrincipal)
      rows.push({
        year: `Yr ${i}`,
        principal: Number(yearPrincipal.toFixed(0)),
        interest: Number(yearInterest.toFixed(0)),
        balance: Number(balance.toFixed(0)),
      })
    }
    return rows
  }, [plan.monthly, plan.principal, product.apr, years])

  const runAffordability = async () => {
    setChecking(true)
    try {
      const res = await estimateAffordability({
        monthlyIncome: Number(income),
        existingCommitments: Number(commitments),
        rate: product.apr,
        years: Number(years),
        depositPct,
      })
      setAffordability(res)
      if (res.purchasePrice < Number(price)) {
        toast.warning('Stretching a little', `At this income you could comfortably borrow about ${formatMoney(res.principal, { decimals: 0 })}.`)
      } else {
        toast.success('Comfortably affordable', 'Your instalment sits within the 45% income threshold.')
      }
    } catch (error) {
      toast.error('Could not estimate', error.message)
    } finally {
      setChecking(false)
    }
  }

  const apply = async () => {
    const { submitApplication } = await import('../../services/api.js')
    try {
      const res = await submitApplication({
        product: 'mortgage',
        productId: product.id,
        productName: product.name,
        amount: plan.principal,
        propertyPrice: Number(price),
        deposit: plan.deposit,
        termYears: Number(years),
        rate: product.apr,
        monthlyPayment: plan.monthly,
        userId: user.id,
      })
      setApplication(res)
    } catch (error) {
      toast.error('Application failed', error.message)
    }
  }

  if (application) {
    return (
      <PageTransition>
        <PageHeader title="Mortgage application submitted" />
        <Card className="mx-auto max-w-lg">
          <CardContent className="py-8 text-center">
            <SuccessAnimation label="Application received" />
            <p className="mt-1 text-sm text-muted-foreground">
              {application.productName} · {formatMoney(application.amount, { decimals: 0 })}
            </p>
            <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1 text-left">
              <KeyValue label="Reference" value={<span className="num font-mono text-xs">{application.reference}</span>} />
              <KeyValue label="Status" value={<StatusBadge status={application.status} />} />
              <KeyValue label="Decision by" value={formatDate(application.decisionBy, { weekday: 'short', day: '2-digit', month: 'short' })} />
              <KeyValue label="Monthly instalment" value={formatMoney(application.monthlyPayment)} />
            </dl>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => setApplication(null)}>
                Adjust the plan
              </Button>
              <Button onClick={() => toast.info('Relationship manager', 'Kwesi Asante will call you within one business day.')}>
                Book a consultation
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
        title="Mortgage & home finance"
        description="Buy, build, complete or refinance — with rates from 14.9% and terms up to 30 years."
        actions={
          mortgages.length ? (
            <Button size="sm" variant="outline" onClick={() => document.getElementById('mine')?.scrollIntoView({ behavior: 'smooth' })}>
              My mortgage
            </Button>
          ) : null
        }
      />

      <ApplicationUpdates mortgage />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
        {/* Calculator */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-gold-500" aria-hidden /> Mortgage calculator
            </CardTitle>
            <CardDescription>Move the sliders — the numbers update instantly.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <Slider
              id="price"
              label="Property price"
              value={price}
              min={200000}
              max={10000000}
              step={50000}
              onChange={setPrice}
              format={(v) => formatMoney(v, { decimals: 0 })}
            />
            <Slider
              id="deposit"
              label="Deposit"
              value={depositPct}
              min={product.minDeposit}
              max={60}
              step={5}
              onChange={setDepositPct}
              format={(v) => `${v}% · ${formatMoney((price * v) / 100, { decimals: 0 })}`}
            />
            <Slider
              id="years"
              label="Term"
              value={years}
              min={5}
              max={product.maxTerm}
              step={1}
              onChange={setYears}
              format={(v) => `${v} years (${v * 12} instalments)`}
            />

            <Select
              label="Mortgage product"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value)
                const next = MORTGAGE_PRODUCTS.find((p) => p.id === e.target.value)
                setDepositPct((d) => Math.max(d, next.minDeposit))
                setYears((y) => Math.min(y, next.maxTerm))
              }}
              options={MORTGAGE_PRODUCTS.map((p) => ({ value: p.id, label: `${p.name} — ${p.apr}% · up to ${p.ltv}% LTV` }))}
              hint={product.blurb}
            />

            <div className="rounded-2xl bg-navy-gradient p-5 text-white">
              <p className="text-2xs uppercase tracking-[0.18em] text-white/65">Your monthly instalment</p>
              <p className="num mt-1 text-4xl font-bold tracking-tight">{formatMoney(plan.monthly, { decimals: 0 })}</p>
              <p className="mt-1 text-2xs text-white/70">
                {formatMoney(plan.principal, { decimals: 0 })} borrowed at {product.apr}% over {years} years
              </p>
            </div>

            <dl className="divide-y divide-border rounded-2xl border border-border px-4 py-1">
              <KeyValue label="Deposit" value={formatMoney(plan.deposit, { decimals: 0 })} />
              <KeyValue label="Loan to value" value={`${plan.ltv}% (max ${product.ltv}%)`} />
              <KeyValue label="Stamp duty (0.75%)" value={formatMoney(plan.stampDuty, { decimals: 0 })} />
              <KeyValue label="Legal & valuation" value={formatMoney(plan.legalFees + plan.valuation, { decimals: 0 })} />
              <KeyValue label="Cash needed up front" value={<span className="font-semibold">{formatMoney(plan.upfront, { decimals: 0 })}</span>} />
              <KeyValue label="Total interest" value={formatMoney(plan.totalInterest, { decimals: 0 })} />
              <KeyValue label="Total repayable" value={<span className="font-semibold">{formatMoney(plan.total, { decimals: 0 })}</span>} />
            </dl>

            {plan.ltv > product.ltv ? (
              <p className="flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-2xs text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                {plan.ltv}% LTV exceeds the {product.ltv}% maximum for {product.name}. Increase your deposit or switch product.
              </p>
            ) : null}

            <Button className="w-full" size="lg" onClick={apply} disabled={plan.ltv > product.ltv}>
              Start application <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
            <Button className="w-full" variant="outline" onClick={() => setShowSchedule(true)}>
              View amortisation schedule
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-5">
          {/* Affordability */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-gold-500" aria-hidden /> How much can I borrow?
              </CardTitle>
              <CardDescription>AUB lends up to 45% of your net monthly income towards housing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Monthly income (GHS)" value={income} onChange={(e) => setIncome(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
                <Input label="Monthly commitments (GHS)" value={commitments} onChange={(e) => setCommitments(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
              </div>
              <Button variant="outline" onClick={runAffordability} loading={checking}>
                <Scale className="h-4 w-4" aria-hidden /> Calculate my budget
              </Button>

              {affordability ? (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <StatTile label="Max instalment" value={formatMoney(affordability.monthly, { decimals: 0 })} />
                  <StatTile label="Borrow up to" value={formatMoney(affordability.principal, { decimals: 0 })} tone="gold" />
                  <StatTile label="Property value" value={formatMoney(affordability.purchasePrice, { decimals: 0 })} />
                  <StatTile label="Deposit needed" value={formatMoney(affordability.deposit, { decimals: 0 })} />
                </motion.div>
              ) : null}
            </CardContent>
          </Card>

          {/* Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AreaChartIcon className="h-4 w-4 text-gold-500" aria-hidden /> How the balance falls
              </CardTitle>
              <CardDescription>Early years are interest-heavy. Extra payments cut the tail dramatically.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mtgBalance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#D4AF37" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#D4AF37" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" opacity={0.12} />
                    <XAxis dataKey="year" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'currentColor' }} opacity={0.6} interval="preserveStartEnd" />
                    <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: 'currentColor' }} opacity={0.6} width={44} />
                    <Tooltip
                      formatter={(value, name) => [formatMoney(value, { decimals: 0 }), name === 'balance' ? 'Balance' : name]}
                      contentStyle={{ borderRadius: 12, border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="balance" stroke="#D4AF37" strokeWidth={2.5} fill="url(#mtgBalance)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Products */}
          <section>
            <h2 className="mb-1 text-lg font-semibold tracking-tight">Mortgage products</h2>
            <p className="mb-4 text-sm text-muted-foreground">Pick the structure that fits your plans.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {MORTGAGE_PRODUCTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProductId(p.id)
                    setDepositPct((d) => Math.max(d, p.minDeposit))
                    setYears((y) => Math.min(y, p.maxTerm))
                  }}
                  aria-pressed={productId === p.id}
                  className={cn(
                    'rounded-2xl border p-4 text-left transition-all',
                    productId === p.id ? 'border-gold-500 bg-gold-500/8 shadow-soft' : 'border-border bg-card hover:border-foreground/25',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-gradient text-gold-400">
                      <Home className="h-4 w-4" aria-hidden />
                    </span>
                    {productId === p.id ? <Check className="h-4 w-4 text-gold-500" aria-hidden /> : null}
                  </div>
                  <p className="mt-2.5 text-sm font-semibold">{p.name}</p>
                  <p className="mt-1 text-2xs leading-relaxed text-muted-foreground">{p.blurb}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-2xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Percent className="h-3 w-3" aria-hidden /> {p.apr}%
                    </span>
                    <span className="flex items-center gap-1">
                      <Building className="h-3 w-3" aria-hidden /> up to {p.ltv}% LTV
                    </span>
                    <span>{p.maxTerm} yr max</span>
                    <span>{p.minDeposit}% deposit</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Process */}
          <Card>
            <CardHeader>
              <CardTitle>How the process works</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-4">
                {[
                  ['Pre-approval', 'Apply online with your income details. We issue an in-principle offer within 48 hours.'],
                  ['Valuation', 'Our panel surveyor values the property and confirms the land title is clean.'],
                  ['Legal & offer', 'Solicitors run searches; you sign the formal mortgage offer.'],
                  ['Disbursement', 'We pay the seller or contractor directly and you start repaying the following month.'],
                ].map(([title, detail], i) => (
                  <li key={title} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold-500/15 text-xs font-bold text-gold-600 dark:text-gold-400">
                      {i + 1}
                    </span>
                    <span>
                      <span className="block text-sm font-medium">{title}</span>
                      <span className="mt-0.5 block text-2xs leading-relaxed text-muted-foreground">{detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Existing mortgage */}
      {mortgages.length ? (
        <section id="mine" className="mt-8 scroll-mt-24">
          <h2 className="mb-4 text-lg font-semibold tracking-tight">My mortgage</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {mortgages.map((m) => {
              const paidPercent = percent(m.principal - m.balance, m.principal)
              return (
                <Card key={m.id}>
                  <CardHeader className="flex-row items-start justify-between space-y-0">
                    <div>
                      <CardTitle>{m.property}</CardTitle>
                      <CardDescription>
                        {m.productName} · {formatMoney(m.valuation, { decimals: 0 })} valuation at {m.ltv}% LTV
                      </CardDescription>
                    </div>
                    <StatusBadge status={m.status} />
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Progress value={paidPercent} max={100} label="Repaid" showValue tone="gold" />
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Stat label="Monthly" value={formatMoney(m.monthlyPayment, { decimals: 0 })} />
                      <Stat label="Outstanding" value={formatMoney(m.balance, { decimals: 0 })} />
                      <Stat label="Rate" value={`${m.rate}% p.a.`} />
                      <Stat label="Next due" value={formatDate(m.nextDue, { day: '2-digit', month: 'short' })} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => toast.success('Payment made', `${formatMoney(m.monthlyPayment)} scheduled for the ${new Date(m.nextDue).getDate()}.`)}>
                        Pay instalment
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => toast.info('Top-up', 'You have GHS 215,000 of releasable equity on this property.')}>
                        Release equity
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toast.info('Remortgage', 'Current market rates start at 14.9% — switching could save you GHS 2,140/month.')}>
                        Check remortgage
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>
      ) : null}

      <Modal open={showSchedule} onClose={() => setShowSchedule(false)} title="Amortisation schedule" size="lg" description={`${formatMoney(plan.monthly)} per month for ${years} years`}>
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-card">
              <tr className="border-b border-border text-left text-2xs uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-2 font-semibold">Month</th>
                <th className="py-2 pr-2 text-right font-semibold">Payment</th>
                <th className="py-2 pr-2 text-right font-semibold">Principal</th>
                <th className="py-2 pr-2 text-right font-semibold">Interest</th>
                <th className="py-2 text-right font-semibold">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {plan.schedule.slice(0, 120).map((row) => (
                <tr key={row.month}>
                  <td className="num py-1.5 pr-2">{row.month}</td>
                  <td className="num py-1.5 pr-2 text-right">{formatMoney(row.payment)}</td>
                  <td className="num py-1.5 pr-2 text-right text-success">{formatMoney(row.principal)}</td>
                  <td className="num py-1.5 pr-2 text-right text-muted-foreground">{formatMoney(row.interest)}</td>
                  <td className="num py-1.5 text-right font-medium">{formatMoney(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {plan.schedule.length > 120 ? (
            <p className="mt-3 text-2xs text-muted-foreground">Showing the first 120 of {plan.schedule.length} instalments.</p>
          ) : null}
        </div>
      </Modal>
    </PageTransition>
  )
}

function Slider({ id, label, value, min, max, step, onChange, format }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="num text-sm font-bold">{format(Number(value))}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#D4AF37]"
      />
      <div className="mt-1 flex justify-between text-2xs text-muted-foreground">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-3">
      <p className="text-2xs text-muted-foreground">{label}</p>
      <p className="num mt-0.5 text-sm font-semibold">{value}</p>
    </div>
  )
}
