import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowUpRight, PiggyBank, Plus, Target, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import Modal from '../../components/ui/Modal.jsx'
import Input from '../../components/ui/Input.jsx'

import { formatMoney, percent } from '../../lib/utils.js'
import { useTxStore } from '../../store/txStore.js'
import { useUserStore } from '../../store/userStore.js'

/* -------------------------------------------------------------------------- */
/*  Savings goals                                                              */
/* -------------------------------------------------------------------------- */

export function GoalsCard({ userId, className }) {
  const goals = useTxStore((s) => s.goals)
  const contribute = useTxStore((s) => s.contribute)
  const account = useUserStore((s) => s.activeAccount())
  const [target, setTarget] = useState(null)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!target || !Number(amount)) return
    setBusy(true)
    const res = await contribute(target.id, Number(amount), userId, account?.id)
    setBusy(false)
    if (res.ok) {
      toast.success('Added to goal', `${formatMoney(Number(amount))} into ${target.name}`)
      setAmount('')
      setTarget(null)
    } else {
      toast.error('Could not add funds', res.error?.message)
    }
  }

  if (!goals.length) return null

  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-4 w-4 text-gold-500" aria-hidden /> Savings goals
          </CardTitle>
          <p className="text-xs text-muted-foreground">Auto-save is running on {goals.length} goals</p>
        </div>
        <Link to="/invest">
          <Button variant="ghost" size="sm">
            Manage <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        {goals.map((goal) => (
          <div key={goal.id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="truncate text-sm font-medium">{goal.name}</span>
              <span className="num shrink-0 text-xs text-muted-foreground">
                {formatMoney(goal.saved, { decimals: 0 })} / {formatMoney(goal.target, { decimals: 0 })}
              </span>
            </div>
            <Progress value={goal.saved} max={goal.target} tone={percent(goal.saved, goal.target) >= 80 ? 'success' : 'gold'} />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-2xs text-muted-foreground">
                {percent(goal.saved, goal.target)}% · auto-saves {formatMoney(goal.autoSave, { decimals: 0 })}/month
              </span>
              <Button variant="ghost" size="sm" onClick={() => setTarget(goal)}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add
              </Button>
            </div>
          </div>
        ))}
      </CardContent>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={`Add to ${target?.name || ''}`}
        size="sm"
        footer={
          <Button className="w-full" onClick={submit} loading={busy} disabled={!Number(amount)}>
            Add {amount ? formatMoney(Number(amount)) : 'funds'}
          </Button>
        }
      >
        <Input
          label="Amount (GHS)"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
          inputMode="decimal"
          placeholder="0.00"
          autoFocus
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {[100, 500, 1000, 2500].map((v) => (
            <Button key={v} size="sm" variant="outline" onClick={() => setAmount(String(v))}>
              GHS {v.toLocaleString()}
            </Button>
          ))}
        </div>
      </Modal>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/*  Lending snapshot                                                           */
/* -------------------------------------------------------------------------- */

export function LendingCard({ loans = [], mortgages = [], className }) {
  const totalOwed = [...loans, ...mortgages].reduce((sum, l) => sum + (l.balance || 0), 0)
  const monthly = [...loans, ...mortgages].reduce((sum, l) => sum + (l.monthlyPayment || 0), 0)
  const items = [...mortgages, ...loans].slice(0, 3)

  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <PiggyBank className="h-4 w-4 text-gold-500" aria-hidden /> Credit &amp; lending
          </CardTitle>
          <p className="text-xs text-muted-foreground">{items.length} active facilities</p>
        </div>
        <Link to="/loans">
          <Button variant="ghost" size="sm">
            Borrow more <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3 rounded-2xl bg-secondary/40 p-4">
          <div>
            <p className="text-2xs uppercase tracking-wider text-muted-foreground">Total outstanding</p>
            <p className="num mt-0.5 text-lg font-semibold">{formatMoney(totalOwed, { decimals: 0 })}</p>
          </div>
          <div>
            <p className="text-2xs uppercase tracking-wider text-muted-foreground">Monthly repayments</p>
            <p className="num mt-0.5 text-lg font-semibold">{formatMoney(monthly, { decimals: 0 })}</p>
          </div>
        </div>

        {items.map((item) => {
          const paid = (item.principal - item.balance) / item.principal
          return (
            <Link
              key={item.id}
              to={mortgages.includes(item) ? '/mortgage' : '/loans'}
              className="block rounded-xl border border-border p-3 transition-colors hover:border-gold-500/40"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium">{item.productName}</span>
                <span className="num shrink-0 text-xs text-muted-foreground">{formatMoney(item.monthlyPayment, { decimals: 0 })}/mo</span>
              </div>
              <Progress value={paid * 100} max={100} className="mt-2" tone="navy" />
              <p className="mt-1 text-2xs text-muted-foreground">
                {Math.round(paid * 100)}% repaid · {formatMoney(item.balance, { decimals: 0 })} remaining
              </p>
            </Link>
          )
        })}
      </CardContent>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/*  Credit score                                                               */
/* -------------------------------------------------------------------------- */

export function CreditScoreCard({ credit, loading, className }) {
  const band = credit?.band || '—'
  const tone = band === 'Excellent' ? 'success' : band === 'Good' ? 'gold' : 'warning'
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-gold-500" aria-hidden /> Credit health
        </CardTitle>
        <span
          className={`rounded-full px-2.5 py-1 text-2xs font-semibold ${
            tone === 'success'
              ? 'bg-success/12 text-success'
              : tone === 'gold'
                ? 'bg-gold-500/15 text-gold-600 dark:text-gold-300'
                : 'bg-warning/15 text-warning'
          }`}
        >
          {band}
        </span>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="skeleton h-24 rounded-xl" aria-hidden />
        ) : (
          <>
            <div className="flex items-end gap-3">
              <p className="num text-4xl font-bold tracking-tight">{credit?.score ?? '—'}</p>
              <p className="pb-1 text-xs text-muted-foreground">out of {credit?.max || 900}</p>
            </div>
            <Progress value={credit?.score || 0} max={credit?.max || 900} className="mt-3" tone="gold" />
            <ul className="mt-4 space-y-2">
              {(credit?.factors || []).slice(0, 3).map((f) => (
                <li key={f.label} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-muted-foreground">{f.label}</span>
                  <span className={`font-medium ${f.status === 'Good' ? 'text-success' : 'text-warning'}`}>{f.status}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */
/*  FX ticker                                                                  */
/* -------------------------------------------------------------------------- */

export function FxStrip({ rates = {}, className }) {
  const rows = Object.values(rates)
  if (!rows.length) return null
  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <CardTitle>Exchange rates</CardTitle>
        <p className="text-xs text-muted-foreground">GHS reference rates · updated hourly</p>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {rows.map((rate) => (
          <motion.div key={rate.code} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-secondary/40 p-3">
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">{rate.code}</p>
            <p className="num mt-0.5 text-sm font-semibold">{rate.rate.toFixed(rate.rate < 1 ? 4 : 2)}</p>
            <p className={`num text-2xs ${rate.change >= 0 ? 'text-success' : 'text-destructive'}`}>
              {rate.change >= 0 ? '▲' : '▼'} {Math.abs(rate.change).toFixed(2)}%
            </p>
          </motion.div>
        ))}
      </CardContent>
    </Card>
  )
}
