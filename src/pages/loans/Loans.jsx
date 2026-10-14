import { ApplicationUpdates } from '../../components/lending/ApplicationUpdates.jsx'
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  Building2,
  Calculator,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  FileText,
  GraduationCap,
  HardHat,
  Info,
  Layers,
  Scale,
  Sparkles,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Tabs, { TabPanel } from '../../components/ui/Tabs.jsx'
import { Badge, StatusBadge } from '../../components/ui/Badge.jsx'
import {KeyValue} from '../../components/ui/primitives.jsx'
import { Progress, StepProgress } from '../../components/ui/Progress.jsx'
import { SuccessAnimation } from '../../components/cards/AmountKeypad.jsx'
import { useAuthStore } from '../../store/authStore.js'

import { useTxStore } from '../../store/txStore.js'
import { LOAN_PRODUCTS } from '../../lib/constants.js'
import { amortise, prequalify, submitApplication } from '../../services/api.js'
import { cn, formatDate, formatMoney, percent } from '../../lib/utils.js'

const ICONS = { Wallet, Banknote, Car, Layers, Building2, GraduationCap, HardHat }

const TABS = [
  { id: 'products', label: 'Loan products', icon: Sparkles },
  { id: 'mine', label: 'My facilities', icon: FileText },
  { id: 'compare', label: 'Compare', icon: Scale },
]

const APPLY_STEPS = ['Amount', 'Affordability', 'Documents', 'Submit']

export default function Loans() {
  const user = useAuthStore((s) => s.user)
  const loans = useTxStore((s) => s.loans)
  const [tab, setTab] = useState('products')
  const [product, setProduct] = useState(null)
  const [step, setStep] = useState(0)
  const [amount, setAmount] = useState('')
  const [term, setTerm] = useState(24)
  const [income, setIncome] = useState(String(user?.monthlyIncome || 15000))
  const [commitments, setCommitments] = useState('0')
  const [prequal, setPrequal] = useState(null)
  const [checking, setChecking] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [application, setApplication] = useState(null)
  const [consents, setConsents] = useState({ credit: false, terms: false })

  const totalOwed = loans.reduce((s, l) => s + l.balance, 0)
  const monthly = loans.reduce((s, l) => s + l.monthlyPayment, 0)

  const plan = useMemo(() => {
    if (!product || !amount) return null
    return amortise(Number(amount), product.apr, Number(term))
  }, [amount, product, term])

  const startApplication = (p) => {
    setProduct(p)
    setStep(0)
    setAmount(String(Math.round((p.min + p.max) / 2 / 1000) * 1000))
    setTerm(Math.min(p.termMax, Math.max(p.termMin, 24)))
    setPrequal(null)
    setApplication(null)
    setConsents({ credit: false, terms: false })
  }

  const runPrequal = async () => {
    setChecking(true)
    try {
      const res = await prequalify({
        productId: product.id,
        amount: Number(amount),
        termMonths: Number(term),
        monthlyIncome: Number(income) - Number(commitments),
      })
      setPrequal(res)
      if (res.eligible) {
        toast.success('Pre-qualified', `Instalment fits within AUB policy limits (${res.dti}% of income).`)
        setStep(1)
      } else {
        toast.warning('Not eligible at this amount', res.reason)
      }
    } catch (error) {
      toast.error('Pre-qualification failed', error.message)
    } finally {
      setChecking(false)
    }
  }

  const submit = async () => {
    if (!consents.credit || !consents.terms) {
      toast.error('Consent required', 'Tick both boxes to submit your application.')
      return
    }
    setSubmitting(true)
    try {
      const res = await submitApplication({
        productId: product.id,
        productName: product.name,
        amount: Number(amount),
        termMonths: Number(term),
        rate: product.apr,
        monthlyPayment: plan?.monthly,
        income: Number(income),
        userId: user.id,
      })
      setApplication(res)
      setStep(3)
    } catch (error) {
      toast.error('Submission failed', error.message)
    } finally {
      setSubmitting(false)
    }
  }

  /* ---------------- Application submitted ---------------- */
  if (application) {
    return (
      <PageTransition>
        <PageHeader title="Application submitted" />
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
              <KeyValue label="Instalment" value={formatMoney(application.monthlyPayment)} />
            </dl>

            <div className="mt-5 rounded-2xl bg-secondary/40 p-4 text-left">
              <p className="text-xs font-semibold">What happens next</p>
              <ol className="mt-2 space-y-1.5 text-2xs text-muted-foreground">
                <li>1. An administrator reviews this application in the staff demo console.</li>
                <li>2. The demo decision appears in your application updates on this browser.</li>
                <li>3. No real loan is created and no funds are disbursed.</li>
              </ol>
            </div>

            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" onClick={() => setApplication(null)}>
                Apply for another
              </Button>
              <Button onClick={() => setTab('mine')}>View my facilities</Button>
            </div>
          </CardContent>
        </Card>
      </PageTransition>
    )
  }

  /* ---------------- Application wizard ---------------- */
  if (product) {
    const Icon = ICONS[product.icon] || Wallet
    return (
      <PageTransition>
        <PageHeader
          title={`Apply — ${product.name}`}
          description={product.tagline}
          back
          actions={
            <Button variant="ghost" size="sm" onClick={() => setProduct(null)}>
              Close
            </Button>
          }
        />

        <Card className="mx-auto mb-5 max-w-2xl">
          <CardContent className="py-4">
            <StepProgress steps={APPLY_STEPS} current={step} />
          </CardContent>
        </Card>

        <AnimatePresence mode="wait">
          {step === 0 ? (
            <motion.div key="l0" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
              <Card className="mx-auto max-w-2xl">
                <CardContent className="space-y-5 pt-5">
                  <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/30 p-4">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-gradient text-gold-400">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{product.name}</p>
                      <p className="text-2xs text-muted-foreground">
                        {product.apr}% APR · {product.min.toLocaleString()}–{product.max.toLocaleString()} GHS · decisions in {product.decisionIn}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <label htmlFor="loan-amount" className="text-sm font-medium">
                        How much do you need?
                      </label>
                      <span className="num text-lg font-bold">{formatMoney(Number(amount || 0), { decimals: 0 })}</span>
                    </div>
                    <input
                      id="loan-amount"
                      type="range"
                      min={product.min}
                      max={product.max}
                      step={Math.max(500, Math.round(product.max / 200 / 500) * 500)}
                      value={amount || product.min}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full accent-[#D4AF37]"
                    />
                    <div className="mt-1 flex justify-between text-2xs text-muted-foreground">
                      <span>{formatMoney(product.min, { decimals: 0 })}</span>
                      <span>{formatMoney(product.max, { decimals: 0 })}</span>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <label htmlFor="loan-term" className="text-sm font-medium">
                        Repayment term
                      </label>
                      <span className="num text-lg font-bold">{term} months</span>
                    </div>
                    <input
                      id="loan-term"
                      type="range"
                      min={product.termMin}
                      max={product.termMax}
                      step={1}
                      value={term}
                      onChange={(e) => setTerm(e.target.value)}
                      className="w-full accent-[#D4AF37]"
                    />
                    <div className="mt-1 flex justify-between text-2xs text-muted-foreground">
                      <span>{product.termMin} mo</span>
                      <span>{product.termMax} mo ({Math.round(product.termMax / 12)} yrs)</span>
                    </div>
                  </div>

                  {plan ? (
                    <div className="grid grid-cols-3 gap-3 rounded-2xl bg-secondary/40 p-4">
                      <div>
                        <p className="text-2xs text-muted-foreground">Monthly</p>
                        <p className="num mt-0.5 text-base font-bold">{formatMoney(plan.monthly, { decimals: 0 })}</p>
                      </div>
                      <div>
                        <p className="text-2xs text-muted-foreground">Total interest</p>
                        <p className="num mt-0.5 text-base font-bold">{formatMoney(plan.totalInterest, { decimals: 0 })}</p>
                      </div>
                      <div>
                        <p className="text-2xs text-muted-foreground">Total repay</p>
                        <p className="num mt-0.5 text-base font-bold">{formatMoney(plan.total, { decimals: 0 })}</p>
                      </div>
                    </div>
                  ) : null}

                  <Button className="w-full" size="lg" onClick={runPrequal} loading={checking} disabled={!amount}>
                    Check my eligibility <ChevronRight className="h-4 w-4" aria-hidden />
                  </Button>
                  <p className="text-center text-2xs text-muted-foreground">
                    A soft check — your credit score is not affected at this stage.
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ) : null}

          {step === 1 ? (
            <motion.div key="l1" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
              <Card className="mx-auto max-w-2xl">
                <CardContent className="space-y-5 pt-5">
                  {prequal?.eligible ? (
                    <div className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/8 p-4">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
                      <div>
                        <p className="text-sm font-semibold text-success">You are pre-qualified</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{prequal.reason}</p>
                      </div>
                    </div>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Declared monthly income (GHS)"
                      value={income}
                      onChange={(e) => setIncome(e.target.value.replace(/\D/g, ''))}
                      inputMode="numeric"
                    />
                    <Input
                      label="Existing monthly commitments (GHS)"
                      value={commitments}
                      onChange={(e) => setCommitments(e.target.value.replace(/\D/g, ''))}
                      inputMode="numeric"
                      hint="Rent, other loans, school fees"
                    />
                  </div>

                  <dl className="divide-y divide-border rounded-2xl border border-border px-4 py-1">
                    <KeyValue label="Loan amount" value={formatMoney(Number(amount))} />
                    <KeyValue label="Term" value={`${term} months`} />
                    <KeyValue label="Interest rate" value={`${product.apr}% p.a. (reducing balance)`} />
                    <KeyValue label="Monthly instalment" value={<span className="font-semibold">{formatMoney(plan?.monthly)}</span>} />
                    <KeyValue label="Debt-to-income" value={<span className="font-semibold">{prequal?.dti ?? '—'}%</span>} />
                    <KeyValue label="AUB policy limit" value="45% of net income" />
                  </dl>

                  <div className="rounded-2xl bg-secondary/40 p-4">
                    <div className="flex items-baseline justify-between">
                      <p className="text-xs text-muted-foreground">Debt-to-income ratio</p>
                      <p className="num text-sm font-semibold">{prequal?.dti ?? 0}%</p>
                    </div>
                    <Progress value={prequal?.dti || 0} max={45} className="mt-2" tone={(prequal?.dti || 0) > 38 ? 'warning' : 'success'} />
                    <p className="mt-1.5 text-2xs text-muted-foreground">Staying under 30% leaves room for life&apos;s surprises.</p>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button variant="outline" size="lg" onClick={() => setStep(0)}>
                      Adjust amount
                    </Button>
                    <Button size="lg" onClick={() => setStep(2)}>
                      Continue <ChevronRight className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ) : null}

          {step === 2 ? (
            <motion.div key="l2" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
              <Card className="mx-auto max-w-2xl">
                <CardContent className="space-y-5 pt-5">
                  <div>
                    <p className="text-sm font-semibold">Documents we need</p>
                    <p className="text-2xs text-muted-foreground">Upload clear photos or PDFs. We accept Ghana Card, passport and driving licence.</p>
                  </div>

                  <ul className="space-y-2">
                    {product.docs.map((doc) => (
                      <li key={doc} className="flex items-center gap-3 rounded-xl border border-border p-3">
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="flex-1 text-sm">{doc}</span>
                        <Badge tone="success" size="sm">
                          On file
                        </Badge>
                      </li>
                    ))}
                  </ul>

                  <p className="flex items-start gap-2 rounded-xl bg-secondary/40 p-3 text-2xs text-muted-foreground">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    Documents already verified during onboarding are reused automatically. Only new or expired documents need
                    re-uploading.
                  </p>

                  <div className="space-y-2">
                    <ConsentRow
                      checked={consents.credit}
                      onChange={(v) => setConsents((c) => ({ ...c, credit: v }))}
                      label="I authorise AUB to run a credit check"
                      detail="We query the credit reference bureaux to confirm existing commitments."
                    />
                    <ConsentRow
                      checked={consents.terms}
                      onChange={(v) => setConsents((c) => ({ ...c, terms: v }))}
                      label="I accept the loan terms and conditions"
                      detail={`Fixed rate of ${product.apr}% p.a. over ${term} months, repayable by standing order.`}
                    />
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                      Back
                    </Button>
                    <Button size="lg" onClick={submit} loading={submitting}>
                      Submit application
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </PageTransition>
    )
  }

  /* ---------------- Landing ---------------- */
  return (
    <PageTransition>
      <PageHeader
        title="Loans & credit"
        description="Borrow on your terms — personal, auto, business, education and consolidation facilities."
        actions={
          loans.length ? (
            <Button size="sm" variant="outline" onClick={() => setTab('mine')}>
              My facilities
            </Button>
          ) : null
        }
      />

      <ApplicationUpdates />

      {loans.length ? (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryTile label="Total outstanding" value={formatMoney(totalOwed, { decimals: 0 })} />
          <SummaryTile label="Monthly repayments" value={formatMoney(monthly, { decimals: 0 })} />
          <SummaryTile label="Facilities" value={String(loans.length)} />
          <SummaryTile label="Credit score" value={String(user?.creditScore || '—')} tone="gold" sub="Good standing" />
        </div>
      ) : null}

      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />

      <TabPanel id="products" active={tab === 'products'}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {LOAN_PRODUCTS.map((p, i) => {
            const Icon = ICONS[p.icon] || Wallet
            const example = amortise(Math.round((p.min + p.max) / 2 / 5000) * 5000, p.apr, Math.min(p.termMax, 36))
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
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="text-right">
                    <p className="num text-lg font-bold tracking-tight">{p.apr}%</p>
                    <p className="text-2xs text-muted-foreground">APR from</p>
                  </div>
                </div>

                <h3 className="mt-3 text-base font-semibold">{p.name}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{p.tagline}</p>

                <dl className="mt-4 grid grid-cols-2 gap-2 text-2xs">
                  <div className="rounded-lg bg-secondary/50 p-2">
                    <dt className="text-muted-foreground">Amount</dt>
                    <dd className="num mt-0.5 font-semibold text-foreground">
                      {formatMoney(p.min, { decimals: 0 })}–{formatMoney(p.max, { decimals: 0 })}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-secondary/50 p-2">
                    <dt className="text-muted-foreground">Term</dt>
                    <dd className="num mt-0.5 font-semibold text-foreground">
                      {p.termMin}–{p.termMax} mo
                    </dd>
                  </div>
                  <div className="rounded-lg bg-secondary/50 p-2">
                    <dt className="text-muted-foreground">Decision</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">{p.decisionIn}</dd>
                  </div>
                  <div className="rounded-lg bg-secondary/50 p-2">
                    <dt className="text-muted-foreground">Collateral</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">{p.collateral}</dd>
                  </div>
                </dl>

                <p className="mt-3 rounded-lg bg-gold-500/8 p-2.5 text-2xs text-muted-foreground">
                  Example: {formatMoney(Math.round((p.min + p.max) / 2 / 5000) * 5000, { decimals: 0 })} over{' '}
                  {Math.min(p.termMax, 36)} months ≈{' '}
                  <span className="num font-semibold text-foreground">{formatMoney(example.monthly, { decimals: 0 })}/mo</span>
                </p>

                <ul className="mt-3 space-y-1">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-1.5 text-2xs text-muted-foreground">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-gold-500" aria-hidden />
                      {h}
                    </li>
                  ))}
                </ul>

                <Button className="mt-4 w-full" onClick={() => startApplication(p)}>
                  Apply now <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </motion.article>
            )
          })}
        </div>
      </TabPanel>

      <TabPanel id="mine" active={tab === 'mine'}>
        {loans.length ? (
          <div className="space-y-4">
            {loans.map((loan) => {
              const paidPercent = percent(loan.principal - loan.balance, loan.principal)
              return (
                <Card key={loan.id}>
                  <CardHeader className="flex-row items-start justify-between space-y-0">
                    <div>
                      <CardTitle>{loan.productName}</CardTitle>
                      <CardDescription>
                        {formatMoney(loan.principal, { decimals: 0 })} over {loan.termMonths} months at {loan.rate}% p.a.
                      </CardDescription>
                    </div>
                    <StatusBadge status={loan.status} />
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Progress value={paidPercent} max={100} label="Repaid" showValue tone="gold" />
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <MiniStat label="Monthly" value={formatMoney(loan.monthlyPayment, { decimals: 0 })} />
                      <MiniStat label="Outstanding" value={formatMoney(loan.balance, { decimals: 0 })} />
                      <MiniStat label="Paid to date" value={formatMoney(loan.paidToDate, { decimals: 0 })} />
                      <MiniStat label="Next due" value={formatDate(loan.nextDue, { day: '2-digit', month: 'short' })} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => toast.info('Early settlement', 'No penalty. Your payoff figure is valid for 14 days.')}>
                        Settle early
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => toast.success('Payment made', `${formatMoney(loan.monthlyPayment)} debited from AUB Current.`)}>
                        Pay instalment
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toast.info('Schedule', 'Your full amortisation schedule has been emailed.')}>
                        View schedule
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        ) : (
          <EmptyLoanState onApply={() => setTab('products')} />
        )}
      </TabPanel>

      <TabPanel id="compare" active={tab === 'compare'}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-gold-500" aria-hidden /> Side-by-side comparison
            </CardTitle>
            <CardDescription>Rates, terms and collateral for every AUB lending product.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-2xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 pr-3 font-semibold">Product</th>
                    <th className="py-2.5 pr-3 font-semibold">APR</th>
                    <th className="py-2.5 pr-3 font-semibold">Amount</th>
                    <th className="py-2.5 pr-3 font-semibold">Term</th>
                    <th className="py-2.5 pr-3 font-semibold">Collateral</th>
                    <th className="py-2.5 pr-3 font-semibold">Decision</th>
                    <th className="py-2.5 font-semibold">Documents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {LOAN_PRODUCTS.map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-muted/50">
                      <td className="py-3 pr-3">
                        <span className="font-medium">{p.name}</span>
                        <span className="block text-2xs text-muted-foreground">{p.tagline}</span>
                      </td>
                      <td className="num py-3 pr-3 font-semibold text-gold-600 dark:text-gold-400">{p.apr}%</td>
                      <td className="num py-3 pr-3 text-2xs text-muted-foreground">
                        {formatMoney(p.min, { decimals: 0 })}–{formatMoney(p.max, { decimals: 0 })}
                      </td>
                      <td className="num py-3 pr-3 text-2xs text-muted-foreground">
                        {p.termMin}–{p.termMax} mo
                      </td>
                      <td className="py-3 pr-3 text-2xs text-muted-foreground">{p.collateral}</td>
                      <td className="py-3 pr-3 text-2xs text-muted-foreground">{p.decisionIn}</td>
                      <td className="py-3 text-2xs text-muted-foreground">{p.docs.join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Tip title="Compare the total, not the rate">
                A lower APR over a longer term can still cost more. Always look at total interest before you commit.
              </Tip>
              <Tip title="Consolidation usually wins">
                Rolling scattered debt into one facility cut our customers&apos; average rate by 7.4 points last quarter.
              </Tip>
              <Tip title="Never borrow for consumption">
                Credit is for assets and income-generating needs. For everyday cash flow, use the 0% salary advance instead.
              </Tip>
            </div>
          </CardContent>
        </Card>
      </TabPanel>
    </PageTransition>
  )
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-3">
      <p className="text-2xs text-muted-foreground">{label}</p>
      <p className="num mt-0.5 text-sm font-semibold">{value}</p>
    </div>
  )
}

function SummaryTile({ label, value, tone = 'default', sub }) {
  const tones = { default: 'text-foreground', gold: 'text-gold-600 dark:text-gold-400' }
  return (
    <div className="surface p-4">
      <p className="text-2xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn('num mt-1 text-lg font-bold tracking-tight', tones[tone])}>{value}</p>
      {sub ? <p className="mt-0.5 text-2xs text-muted-foreground">{sub}</p> : null}
    </div>
  )
}

function ConsentRow({ checked, onChange, label, detail }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#D4AF37]" />
      <span>
        <span className="block text-xs font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-2xs text-muted-foreground">{detail}</span>
      </span>
    </label>
  )
}

function Tip({ title, children }) {
  return (
    <div className="rounded-2xl border border-border bg-secondary/30 p-4">
      <p className="flex items-center gap-2 text-xs font-semibold">
        <BadgeCheck className="h-3.5 w-3.5 text-gold-500" aria-hidden />
        {title}
      </p>
      <p className="mt-1.5 text-2xs leading-relaxed text-muted-foreground">{children}</p>
    </div>
  )
}

function EmptyLoanState({ onApply }) {
  return (
    <div className="surface flex flex-col items-center px-6 py-14 text-center">
      <span className="relative mb-4">
        <span className="absolute inset-0 animate-pulse-ring rounded-full bg-gold-500/20" aria-hidden />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
          <Calculator className="h-7 w-7 text-muted-foreground" aria-hidden />
        </span>
      </span>
      <h3 className="text-base font-semibold">No active facilities</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        You have no loans with AUB. Pre-qualification takes about ten minutes and does not affect your credit score.
      </p>
      <Button className="mt-5" onClick={onApply}>
        Explore loan products <ArrowRight className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  )
}
