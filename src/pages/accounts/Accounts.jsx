import {useState} from 'react'
import { motion } from 'framer-motion'
import {ArrowUpRight, Check, Copy, Download, Eye, EyeOff, Landmark, PiggyBank, Plus, Sparkles, TrendingUp, Wallet} from 'lucide-react'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import {CardContent} from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import Modal from '../../components/ui/Modal.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { KeyValue, StatTile } from '../../components/ui/primitives.jsx'


import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { useUiStore } from '../../store/uiStore.js'
import { openAccount, buildStatementHtml, printStatement } from '../../services/api.js'
import { ACCOUNT_TYPES } from '../../lib/constants.js'
import {cn, copyToClipboard, formatMoney, formatDate} from '../../lib/utils.js'

const TYPE_ICON = {
  checking: Wallet,
  savings: PiggyBank,
  business: Landmark,
  domiciliary: TrendingUp,
  youth: Sparkles,
}

export default function Accounts() {
  const user = useAuthStore((s) => s.user)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccountId = useUserStore((s) => s.activeAccountId)
  const setActiveAccount = useUserStore((s) => s.setActiveAccount)
  const addAccount = useUserStore((s) => s.addAccount)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])
  const hidden = useUiStore((s) => s.balanceHidden)
  const toggleBalance = useUiStore((s) => s.toggleBalance)

  const [openType, setOpenType] = useState(null)
  const [busy, setBusy] = useState(false)
  const [funding, setFunding] = useState('')

  const totalGHS = accounts.filter((a) => a.currency === 'GHS').reduce((s, a) => s + a.balance, 0)
  const totalUSD = accounts.filter((a) => a.currency === 'USD').reduce((s, a) => s + a.balance, 0)
  const interest = accounts.reduce((s, a) => s + (a.interestAccrued || 0), 0)

  const available = ACCOUNT_TYPES.filter((t) => !accounts.some((a) => a.type === t.kind))

  const create = async () => {
    if (!openType) return
    setBusy(true)
    try {
      const account = await openAccount(user.id, openType.id)
      addAccount({ ...account, name: openType.name, apy: openType.apy })
      toast.success('Account opened', `${openType.name} · ${account.number}`)
      setOpenType(null)
      setFunding('')
    } catch (error) {
      toast.error('Could not open account', error.message)
    } finally {
      setBusy(false)
    }
  }

  const statement = (account) => {
    const rows = ledger.filter((t) => t.accountId === account.id)
    const html = buildStatementHtml({ user, account, rows, rangeLabel: 'Full history' })
    const res = printStatement(html, `aub-${account.type}-statement.html`)
    toast[res.printed ? 'success' : 'info'](
      res.printed ? 'Statement ready' : 'Pop-up blocked',
      res.printed ? 'Choose “Save as PDF” in the print dialog.' : 'A printable file was downloaded instead.',
    )
  }

  return (
    <PageTransition>
      <PageHeader
        title="Accounts"
        description="Every AUB account you hold, with live balances and one-tap statements."
        actions={
          <Button size="sm" onClick={() => setOpenType(available[0] || ACCOUNT_TYPES[0])} disabled={!available.length}>
            <Plus className="h-4 w-4" aria-hidden /> Open account
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Total (GHS)" value={hidden ? '••••••' : formatMoney(totalGHS, { decimals: 0 })} sub={`${accounts.length} accounts`} />
        <StatTile label="Foreign currency" value={hidden ? '••••••' : `$${totalUSD.toLocaleString('en-GH', { maximumFractionDigits: 0 })}`} sub="USD wallets" />
        <StatTile label="Interest earned" value={hidden ? '••••••' : formatMoney(interest)} tone="gold" sub="Year to date" />
        <StatTile
          label="Savings rate"
          value={`${accounts.some((a) => a.type === 'savings') ? Math.round((accounts.find((a) => a.type === 'savings')?.balance / (totalGHS || 1)) * 100) : 0}%`}
          sub="Share of GHS held in savings"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {accounts.map((account, i) => {
          const Icon = TYPE_ICON[account.type] || Wallet
          const meta = ACCOUNT_TYPES.find((t) => t.kind === account.type)
          const isActive = account.id === activeAccountId
          const monthTx = ledger.filter(
            (t) => t.accountId === account.id && Date.now() - new Date(t.createdAt).getTime() < 30 * 86_400_000,
          )
          const inflow = monthTx.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
          const outflow = monthTx.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0)

          return (
            <motion.article
              key={account.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className={cn('surface overflow-hidden', isActive && 'ring-1 ring-gold-500/50')}
            >
              <div className={cn('relative overflow-hidden bg-gradient-to-br p-5 text-white', meta?.accent || 'from-navy-700 to-navy-900')}>
                <div className="grain pointer-events-none absolute inset-0 opacity-30" aria-hidden />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{account.name}</p>
                      <p className="num text-2xs text-white/70">{account.number}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isActive ? <Badge tone="gold" size="sm">Primary</Badge> : null}
                    {account.apy ? <Badge size="sm" className="border-white/25 bg-white/15 text-white">{account.apy}% p.a.</Badge> : null}
                  </div>
                </div>

                <p className="num relative mt-5 text-3xl font-bold tracking-tight">
                  {hidden ? '••••••' : formatMoney(account.balance, { currency: account.currency })}
                </p>
                <p className="relative mt-1 text-2xs text-white/70">
                  Available {hidden ? '••••••' : formatMoney(account.available, { currency: account.currency })} · opened{' '}
                  {formatDate(account.openedAt, { month: 'short', year: 'numeric' })}
                </p>
              </div>

              <CardContent className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-secondary/40 p-3">
                    <p className="text-2xs text-muted-foreground">In (30d)</p>
                    <p className="num mt-0.5 text-sm font-semibold text-success">{hidden ? '••••' : formatMoney(inflow, { decimals: 0 })}</p>
                  </div>
                  <div className="rounded-xl bg-secondary/40 p-3">
                    <p className="text-2xs text-muted-foreground">Out (30d)</p>
                    <p className="num mt-0.5 text-sm font-semibold">{hidden ? '••••' : formatMoney(outflow, { decimals: 0 })}</p>
                  </div>
                </div>

                {meta ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {meta.features.slice(0, 3).map((f) => (
                      <li key={f} className="rounded-full bg-secondary px-2.5 py-1 text-2xs text-muted-foreground">
                        {f}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {!isActive ? (
                    <Button size="sm" variant="outline" onClick={() => setActiveAccount(account.id)}>
                      <Check className="h-3.5 w-3.5" aria-hidden /> Set as primary
                    </Button>
                  ) : null}
                  <Button size="sm" variant="ghost" onClick={toggleBalance}>
                    {hidden ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
                    {hidden ? 'Show' : 'Hide'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      copyToClipboard(account.number)
                      toast.success('Account number copied')
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden /> Copy
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => statement(account)}>
                    <Download className="h-3.5 w-3.5" aria-hidden /> Statement
                  </Button>
                  <Link to="/transfer" className="ml-auto">
                    <Button size="sm">
                      Transfer <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </motion.article>
          )
        })}
      </div>

      {/* Product catalogue */}
      <section className="mt-8">
        <h2 className="mb-1 text-lg font-semibold tracking-tight">Account types</h2>
        <p className="mb-4 text-sm text-muted-foreground">Open another product in under a minute — no branch visit required.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACCOUNT_TYPES.map((type) => {
            const Icon = TYPE_ICON[type.kind] || Wallet
            const owned = accounts.some((a) => a.type === type.kind)
            return (
              <article key={type.id} className="surface flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white', type.accent)}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  {owned ? <Badge tone="success" size="sm">Owned</Badge> : null}
                </div>
                <h3 className="mt-3 text-sm font-semibold">{type.name}</h3>
                <p className="mt-1 flex-1 text-2xs leading-relaxed text-muted-foreground">{type.blurb}</p>
                <dl className="mt-3 space-y-1 text-2xs text-muted-foreground">
                  <div className="flex justify-between gap-2">
                    <dt>Interest</dt>
                    <dd className="font-medium text-foreground">{type.apy ? `${type.apy}% p.a.` : 'None'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Monthly fee</dt>
                    <dd className="font-medium text-foreground">{type.fee ? formatMoney(type.fee, { decimals: 0 }) : 'Free'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Minimum</dt>
                    <dd className="font-medium text-foreground">{type.minBalance ? formatMoney(type.minBalance, { decimals: 0 }) : 'None'}</dd>
                  </div>
                </dl>
                <ul className="mt-3 space-y-1">
                  {type.features.slice(0, 3).map((f) => (
                    <li key={f} className="flex items-start gap-1.5 text-2xs text-muted-foreground">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-gold-500" aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-4 w-full"
                  size="sm"
                  variant={owned ? 'outline' : 'primary'}
                  disabled={owned}
                  onClick={() => setOpenType(type)}
                >
                  {owned ? 'Already open' : `Open ${type.name}`}
                </Button>
              </article>
            )
          })}
        </div>
      </section>

      <Modal
        open={Boolean(openType)}
        onClose={() => setOpenType(null)}
        title={`Open ${openType?.name || ''}`}
        description={openType?.blurb}
        footer={
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={() => setOpenType(null)}>
              Cancel
            </Button>
            <Button onClick={create} loading={busy}>
              Open account
            </Button>
          </div>
        }
      >
        {openType ? (
          <div className="space-y-4">
            <dl className="divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1">
              <KeyValue label="Interest rate" value={openType.apy ? `${openType.apy}% p.a.` : 'None'} />
              <KeyValue label="Monthly fee" value={openType.fee ? formatMoney(openType.fee) : 'Free'} />
              <KeyValue label="Minimum balance" value={openType.minBalance ? formatMoney(openType.minBalance) : 'None'} />
            </dl>

            <Input
              label="Initial deposit (optional)"
              value={funding}
              onChange={(e) => setFunding(e.target.value.replace(/[^\d.]/g, ''))}
              inputMode="decimal"
              placeholder="0.00"
              hint="You can fund the account any time after opening."
            />

            <ul className="space-y-1.5">
              {openType.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-500" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Modal>
    </PageTransition>
  )
}
