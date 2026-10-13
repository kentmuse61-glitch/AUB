import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  ChevronRight,
  CreditCard,
  HandCoins,
  Landmark,
  PiggyBank,
  Receipt,
  RefreshCw,
  ScanLine,
} from 'lucide-react'
import { toast } from 'sonner'

import BalanceCard, { MiniBalanceCard } from '../../components/cards/BalanceCard.jsx'
import TransactionRow from '../../components/cards/TransactionRow.jsx'
import SpendingChart, { CategoryBreakdown } from '../../components/cards/SpendingChart.jsx'
import TransactionDetailModal from '../../components/modals/TransactionDetailModal.jsx'
import { AddMoneyModal, RequestMoneyModal, QrModal, ScanQrModal } from '../../components/modals/QuickModals.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.jsx'
import { DashboardSkeleton } from '../../components/ui/Skeleton.jsx'
import { SectionHeader, SegmentedControl, StatTile } from '../../components/ui/primitives.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { GoalsCard, LendingCard, CreditScoreCard, FxStrip } from './cards.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { useUiStore } from '../../store/uiStore.js'
import { usePullToRefresh } from '../../hooks/usePullToRefresh.js'
import { useNow } from '../../hooks/useNow.js'
import { fetchSpendingAnalytics, fetchFxRates } from '../../services/api.js'
import { formatMoney, formatDate, sum } from '../../lib/utils.js'
import { PageTransition } from '../../components/layout/PageHeader.jsx'
import { RoutePhoto } from '../../components/ui/Photo.jsx'

const RANGE_LABEL = { weekly: 'This week', monthly: 'Last 12 months' }

export default function Dashboard() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccount = useUserStore((s) => s.activeAccount())
  const setActiveAccount = useUserStore((s) => s.setActiveAccount)
  const loadAccounts = useUserStore((s) => s.loadAccounts)
  const loadCreditScore = useUserStore((s) => s.loadCreditScore)
  const credit = useUserStore((s) => s.credit)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])
  const loans = useTxStore((s) => s.loans)
  const mortgages = useTxStore((s) => s.mortgages)
  const deposit = useTxStore((s) => s.deposit)
  const request = useTxStore((s) => s.request)
  const hidden = useUiStore((s) => s.balanceHidden)
  const toggleBalance = useUiStore((s) => s.toggleBalance)

  const [range, setRange] = useState('weekly')
  const [chartType, setChartType] = useState('bar')
  const [selected, setSelected] = useState(null)
  const [addOpen, setAddOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)

  const refresh = useCallback(async () => {
    await loadAccounts(user?.id, { force: true })
    await loadCreditScore(user?.id)
    await queryClient.invalidateQueries({ queryKey: ['spending', user?.id] })
    useUiStore.getState().markSynced()
    toast.success('Balances refreshed')
  }, [loadAccounts, loadCreditScore, queryClient, user?.id])

  const { distance, refreshing, threshold, triggerRefresh } = usePullToRefresh(refresh)

  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ['spending', user?.id, range],
    queryFn: () => fetchSpendingAnalytics(user.id, range),
    enabled: Boolean(user?.id),
  })

  const { data: fxRates } = useQuery({
    queryKey: ['fx'],
    queryFn: fetchFxRates,
    staleTime: 5 * 60_000,
  })

  const recent = useMemo(() => ledger.slice(0, 10), [ledger])

  const now = useNow()
  const stats = useMemo(() => {
    const window = ledger.filter((t) => now - new Date(t.createdAt).getTime() < 30 * 86_400_000)
    const inflow = sum(window.filter((t) => t.amount > 0).map((t) => t.amount))
    const outflow = sum(window.filter((t) => t.amount < 0).map((t) => -t.amount))
    const savings = accounts.filter((a) => a.type === 'savings').reduce((s, a) => s + a.balance, 0)
    const interest = accounts.reduce((s, a) => s + (a.interestAccrued || 0), 0)
    return { inflow, outflow, savings, interest, net: inflow - outflow }
  }, [accounts, ledger, now])

  const totalGHS = accounts.filter((a) => a.currency === 'GHS').reduce((s, a) => s + a.balance, 0)
  const loading = !accounts.length

  if (loading) return <DashboardSkeleton />

  const quickActions = [
    { id: 'add', label: 'Add Money', icon: () => <Plus />, onClick: () => setAddOpen(true) },
    { id: 'transfer', label: 'Transfer', icon: () => <ArrowUpRight className="h-4 w-4" />, onClick: () => navigate('/transfer') },
    { id: 'bill', label: 'Pay Bill', icon: () => <Receipt className="h-4 w-4" />, onClick: () => navigate('/bills') },
    { id: 'statement', label: 'Statement', icon: () => <Receipt className="h-4 w-4" />, onClick: () => navigate('/transactions') },
  ]

  return (
    <PageTransition className="space-y-6">
      {/* Pull-to-refresh indicator (touch devices) */}
      <div className="pointer-events-none flex h-0 items-center justify-center overflow-visible lg:hidden">
        <motion.div
          animate={{ opacity: distance > 8 || refreshing ? 1 : 0, y: distance > 8 || refreshing ? 12 : -20 }}
          className="absolute -top-2 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-2xs font-medium shadow-soft"
        >
          <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
          {refreshing ? 'Refreshing…' : distance >= threshold ? 'Release to refresh' : 'Pull to refresh'}
        </motion.div>
      </div>

      {/* Greeting + hero */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">{greeting(now)}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {user?.fullName?.split(' ').slice(0, 2).join(' ') || 'there'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Total across {accounts.length} accounts ·{' '}
              <span className="num font-medium text-foreground">{hidden ? '••••••' : formatMoney(totalGHS)}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={triggerRefresh} loading={refreshing}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
            </Button>
            <Button size="sm" onClick={() => navigate('/transfer')}>
              Send money
            </Button>
          </div>
        </div>

        {/* Brand photography — the dashboard is the one page without a PageHeader. */}
        <RoutePhoto />

        <BalanceCard
          account={activeAccount}
          balance={activeAccount?.balance || 0}
          currency={activeAccount?.currency}
          hidden={hidden}
          onToggleHidden={toggleBalance}
          apy={activeAccount?.apy || 0}
          actions={quickActions}
          secondary={
            activeAccount?.apy
              ? `Earned ${formatMoney(activeAccount.interestAccrued || 0)} in interest this year`
              : `Updated ${formatDate(now, { day: '2-digit', month: 'short' })}`
          }
        />

        {accounts.length > 1 ? (
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {accounts.map((account) => (
              <MiniBalanceCard
                key={account.id}
                account={account}
                hidden={hidden}
                active={account.id === activeAccount?.id}
                onClick={() => setActiveAccount(account.id)}
              />
            ))}
          </div>
        ) : null}
      </section>

      {/* Stat row */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Money in (30d)" value={hidden ? '••••' : formatMoney(stats.inflow, { decimals: 0 })} tone="success" sub="Across all accounts" />
        <StatTile label="Money out (30d)" value={hidden ? '••••' : formatMoney(stats.outflow, { decimals: 0 })} sub="Spending & transfers" />
        <StatTile label="Savings balance" value={hidden ? '••••' : formatMoney(stats.savings, { decimals: 0 })} tone="gold" sub="12.5% p.a. credited daily" />
        <StatTile label="Interest earned" value={hidden ? '••••' : formatMoney(stats.interest)} sub="Year to date" />
      </section>

      {/* Quick actions */}
      <section>
        <SectionHeader title="Quick actions" description="The things you do most, one tap away" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <ActionTile to="/transfer" label="Transfer to AUB" icon={PiggyBank} />
          <ActionTile to="/transfer?mode=other" label="Other bank" icon={Landmark} />
          <ActionTile to="/airtime" label="Buy airtime" icon={HandCoins} />
          <ActionTile to="/bills" label="Pay a bill" icon={Receipt} />
          <ActionTile label="Request money" icon={ArrowUpRight} onClick={() => setRequestOpen(true)} />
          <ActionTile label="Scan QR" icon={ScanLine} onClick={() => setScanOpen(true)} />
        </div>
      </section>

      {/* Insights */}
      <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Spending insights</CardTitle>
              <p className="text-xs text-muted-foreground">
                {analytics ? `${formatMoney(sum(analytics.series.map((s) => s.spend)), { decimals: 0 })} ${RANGE_LABEL[range].toLowerCase()}` : 'Loading…'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                ariaLabel="Chart type"
                size="sm"
                value={chartType}
                onChange={setChartType}
                options={[
                  { value: 'bar', label: 'Bars' },
                  { value: 'area', label: 'Area' },
                ]}
              />
              <SegmentedControl
                ariaLabel="Date range"
                size="sm"
                value={range}
                onChange={setRange}
                options={[
                  { value: 'weekly', label: 'Week' },
                  { value: 'monthly', label: 'Month' },
                ]}
              />
            </div>
          </CardHeader>
          <CardContent>
            <SpendingChart data={analytics?.series || []} type={chartType} range={range} loading={analyticsLoading} height={240} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>By category</CardTitle>
            <p className="text-xs text-muted-foreground">Where the money actually goes</p>
          </CardHeader>
          <CardContent>
            <CategoryBreakdown totals={analytics?.categoryTotals || {}} loading={analyticsLoading} />
          </CardContent>
        </Card>
      </section>

      {/* Transactions + side rail */}
      <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent transactions</CardTitle>
              <p className="text-xs text-muted-foreground">Latest activity across your accounts</p>
            </div>
            <Link to="/transactions">
              <Button variant="ghost" size="sm">
                See all <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {recent.length ? (
              <ul className="-mx-2 divide-y divide-border/60">
                {recent.map((tx, i) => (
                  <li key={tx.id}>
                    <TransactionRow tx={tx} index={i} onClick={() => setSelected(tx)} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Receipt}
                title="No transactions yet"
                description="Make your first transfer or bill payment and it will appear here instantly."
                action={
                  <Button onClick={() => navigate('/transfer')}>
                    Send money <ArrowUpRight className="h-4 w-4" aria-hidden />
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-gold-500" aria-hidden /> Your cards
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CardStrip userId={user?.id} />
              <Button variant="outline" className="mt-3 w-full" onClick={() => navigate('/cards?action=new')}>
                Issue a virtual card
              </Button>
            </CardContent>
          </Card>

          <GoalsCard userId={user?.id} />
          <CreditScoreCard credit={credit} loading={!credit} />
        </div>
      </section>

      <LendingCard loans={loans} mortgages={mortgages} />
      <FxStrip rates={fxRates || {}} />

      {/* Overlays */}
      <TransactionDetailModal tx={selected} open={Boolean(selected)} onClose={() => setSelected(null)} />
      <AddMoneyModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        account={activeAccount}
        onConfirm={(payload) => deposit({ userId: user.id, ...payload })}
      />
      <RequestMoneyModal open={requestOpen} onClose={() => setRequestOpen(false)} account={activeAccount} onConfirm={(payload) => request({ userId: user.id, ...payload })} />
      <QrModal open={qrOpen} onClose={() => setQrOpen(false)} user={user} account={activeAccount} />
      <ScanQrModal open={scanOpen} onClose={() => setScanOpen(false)} />
    </PageTransition>
  )
}

/* -------------------------------------------------------------------------- */

function ActionTile({ to, label, icon: Icon, onClick }) {
  const inner = (
    <motion.span
      whileTap={{ scale: 0.96 }}
      className="flex h-full flex-col items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-gold-500/45 hover:shadow-soft"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-navy-700 dark:text-gold-400">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="text-sm font-medium leading-tight text-foreground">{label}</span>
    </motion.span>
  )
  return to ? (
    <Link to={to} className="block h-full">
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className="block h-full w-full">
      {inner}
    </button>
  )
}

function CardStrip({ _userId }) {
  const cards = useTxStore((s) => s.cards)
  if (!cards.length) return <p className="text-xs text-muted-foreground">No cards issued yet.</p>
  return (
    <ul className="space-y-2">
      {cards.slice(0, 3).map((card) => (
        <li key={card.id} className="flex items-center justify-between gap-3 rounded-xl bg-secondary/40 p-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium">{card.label || `${card.tier} ${card.network}`}</p>
            <p className="num text-2xs text-muted-foreground">•••• {card.last4}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium ${
              card.frozen ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300' : 'bg-success/12 text-success'
            }`}
          >
            {card.frozen ? 'Frozen' : 'Active'}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Plus() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

function greeting(now = Date.now()) {
  const h = new Date(now).getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}
