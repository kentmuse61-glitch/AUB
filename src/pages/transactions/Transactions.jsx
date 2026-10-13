import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {CalendarDays, Download, FileText, Filter, RefreshCw, Search, X} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import TransactionRow from '../../components/cards/TransactionRow.jsx'
import TransactionDetailModal from '../../components/modals/TransactionDetailModal.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Card, CardContent } from '../../components/ui/Card.jsx'
import Input from '../../components/ui/Input.jsx'
import { ListSkeleton } from '../../components/ui/Skeleton.jsx'
import { Chip, EmptyState, Select } from '../../components/ui/primitives.jsx'
import { useAuthStore } from '../../store/authStore.js'
import { useUserStore } from '../../store/userStore.js'
import { useTxStore } from '../../store/txStore.js'
import { usePullToRefresh } from '../../hooks/usePullToRefresh.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import { useNow } from '../../hooks/useNow.js'
import { fetchTransactions, buildStatementHtml, printStatement } from '../../services/api.js'
import { TRANSACTION_CATEGORIES } from '../../lib/constants.js'
import {dayLabel, downloadBlob, formatDate, formatMoney, toCsv} from '../../lib/utils.js'

const FILTERS = [
  { id: 'all', label: 'All' },
  ...TRANSACTION_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
]

const RANGES = [
  { id: 'all', label: 'All time' },
  { id: '7', label: 'Last 7 days' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 3 months' },
  { id: '365', label: 'Last year' },
  { id: 'custom', label: 'Custom range' },
]

export default function Transactions() {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const accounts = useUserStore((s) => s.accounts)
  const activeAccount = useUserStore((s) => s.activeAccount())
  const setActiveAccount = useUserStore((s) => s.setActiveAccount)
  const ledger = useTxStore((s) => s.byUser[user?.id] || [])

  const [query, setQuery] = useState(params.get('q') || '')
  const debouncedQuery = useDebounce(query, 280)
  const [category, setCategory] = useState('all')
  const [range, setRange] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [selected, setSelected] = useState(null)
  const [exporting, setExporting] = useState(false)
  const sentinel = useRef(null)

  const now = useNow()
  const dates = useMemo(() => {
    if (range === 'custom') return { from, to }
    if (range === 'all') return { from: '', to: '' }
    const d = new Date(now)
    d.setDate(d.getDate() - Number(range))
    return { from: d.toISOString().slice(0, 10), to: '' }
  }, [from, now, range, to])

  /* Local ledger is the read model; the mock API adds pagination + latency. */
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    refetch,
  } = useInfiniteQuery({
    queryKey: ['transactions', user?.id, activeAccount?.id, debouncedQuery, category, dates.from, dates.to],
    queryFn: ({ pageParam = 1 }) =>
      fetchTransactions(user.id, {
        accountId: activeAccount?.id === 'all' ? undefined : activeAccount?.id,
        category,
        query: debouncedQuery,
        from: dates.from || undefined,
        to: dates.to || undefined,
        page: pageParam,
        pageSize: 20,
      }),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    initialPageParam: 1,
    enabled: Boolean(user?.id),
  })

  // Merge optimistic local entries that the mock API does not know about.
  const localOnly = useMemo(() => {
    const remoteIds = new Set((data?.pages || []).flatMap((p) => p.items.map((t) => t.id)))
    return ledger.filter(
      (t) =>
        !remoteIds.has(t.id) &&
        (!activeAccount || activeAccount.id === 'all' || t.accountId === activeAccount.id) &&
        (category === 'all' || t.category === category) &&
        (!debouncedQuery || JSON.stringify(t).toLowerCase().includes(debouncedQuery.toLowerCase())) &&
        (!dates.from || new Date(t.createdAt) >= new Date(dates.from)) &&
        (!dates.to || new Date(t.createdAt) <= new Date(`${dates.to}T23:59:59`)),
    )
  }, [activeAccount, category, data?.pages, dates.from, dates.to, debouncedQuery, ledger])

  const rows = useMemo(() => {
    const remote = (data?.pages || []).flatMap((p) => p.items)
    return [...localOnly, ...remote]
  }, [data?.pages, localOnly])

  const grouped = useMemo(() => {
    const map = new Map()
    rows.forEach((tx) => {
      const key = dayLabel(tx.createdAt)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(tx)
    })
    return [...map.entries()]
  }, [rows])

  const totals = useMemo(() => {
    const inflow = rows.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
    const outflow = rows.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0)
    return { inflow, outflow, net: inflow - outflow, count: rows.length }
  }, [rows])

  /* Infinite scroll */
  useEffect(() => {
    const node = sentinel.current
    if (!node || !hasNextPage) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isFetchingNextPage) fetchNextPage()
      },
      { rootMargin: '320px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['transactions'] })
    await refetch()
    toast.success('Statement refreshed')
  }, [queryClient, refetch])

  const { distance, refreshing, threshold, triggerRefresh } = usePullToRefresh(refresh)

  /* ---------------- exports ---------------- */
  const exportCsv = () => {
    if (!rows.length) {
      toast.error('Nothing to export', 'No transactions match the current filters.')
      return
    }
    setExporting(true)
    const blob = toCsv(rows, [
      { label: 'Date', value: (t) => new Date(t.createdAt).toISOString() },
      { label: 'Description', value: (t) => t.merchant || t.counterparty },
      { label: 'Category', value: (t) => t.category },
      { label: 'Reference', value: (t) => t.reference },
      { label: 'Status', value: (t) => t.status },
      { label: 'Amount', value: (t) => t.amount.toFixed(2) },
      { label: 'Currency', value: (t) => t.currency || 'GHS' },
      { label: 'Balance', value: (t) => (t.balanceAfter || 0).toFixed(2) },
    ])
    downloadBlob(`aub-statement-${new Date().toISOString().slice(0, 10)}.csv`, blob)
    setExporting(false)
    toast.success('CSV exported', `${rows.length} rows downloaded`)
  }

  const exportPdf = () => {
    if (!rows.length) {
      toast.error('Nothing to export', 'No transactions match the current filters.')
      return
    }
    setExporting(true)
    const html = buildStatementHtml({
      user,
      account: activeAccount,
      rows,
      rangeLabel: range === 'custom' ? `${from || '…'} → ${to || 'today'}` : (RANGES.find((r) => r.id === range)?.label ?? 'All time'),
    })
    const res = printStatement(html, `aub-statement-${new Date().toISOString().slice(0, 10)}.html`)
    setExporting(false)
    toast[res.printed ? 'success' : 'info'](
      res.printed ? 'Statement ready' : 'Pop-up blocked',
      res.printed ? 'Choose “Save as PDF” in the print dialog.' : 'A printable file was downloaded instead.',
    )
  }

  const repeat = (tx) => {
    setSelected(null)
    toast.info('Repeat transfer', 'Opening the transfer flow with these details pre-filled.')
    window.location.href = `/transfer?amount=${Math.abs(tx.amount)}&note=${encodeURIComponent(tx.note || '')}`
  }

  const clearFilters = () => {
    setCategory('all')
    setRange('all')
    setQuery('')
    setFrom('')
    setTo('')
    setParams({})
  }

  const activeFilterCount = [category !== 'all', range !== 'all', Boolean(query)].filter(Boolean).length

  return (
    <PageTransition>
      <PageHeader
        title="Transactions"
        description="Every debit and credit across your AUB accounts, searchable and exportable."
        back
        actions={
          <>
            <Button variant="outline" size="sm" onClick={triggerRefresh} loading={refreshing}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} loading={exporting}>
              <Download className="h-3.5 w-3.5" aria-hidden /> CSV
            </Button>
            <Button size="sm" onClick={exportPdf}>
              <FileText className="h-3.5 w-3.5" aria-hidden /> PDF statement
            </Button>
          </>
        }
      />

      {/* Touch pull indicator */}
      <div className="pointer-events-none relative h-0 lg:hidden">
        <motion.div
          animate={{ opacity: distance > 8 || refreshing ? 1 : 0, y: distance > 8 || refreshing ? 8 : -20 }}
          className="absolute inset-x-0 top-0 flex justify-center"
        >
          <span className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-2xs font-medium shadow-soft">
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
            {refreshing ? 'Refreshing…' : distance >= threshold ? 'Release to refresh' : 'Pull to refresh'}
          </span>
        </motion.div>
      </div>

      {/* Summary */}
      <div className="mb-4 grid grid-cols-3 gap-3">
        <SummaryTile label="Money in" value={formatMoney(totals.inflow, { decimals: 0 })} tone="success" />
        <SummaryTile label="Money out" value={formatMoney(totals.outflow, { decimals: 0 })} />
        <SummaryTile label="Net" value={formatMoney(totals.net, { decimals: 0 })} tone={totals.net >= 0 ? 'success' : 'destructive'} />
      </div>

      {/* Controls */}
      <Card className="mb-4">
        <CardContent className="space-y-3 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[220px] flex-1">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search merchant, reference, category…"
                icon={Search}
                aria-label="Search transactions"
                rightSlot={
                  query ? (
                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="rounded p-1 text-muted-foreground hover:text-foreground">
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null
                }
              />
            </div>
            <Select
              aria-label="Account"
              value={activeAccount?.id || 'all'}
              onChange={(e) => setActiveAccount(e.target.value)}
              containerClassName="w-full sm:w-52"
              options={[
                { value: 'all', label: 'All accounts' },
                ...accounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.number.slice(-4)}` })),
              ]}
            />
            <Button variant={showFilters ? 'primary' : 'outline'} size="md" onClick={() => setShowFilters((v) => !v)}>
              <Filter className="h-4 w-4" aria-hidden /> Filters
              {activeFilterCount ? <span className="num ml-1 rounded-full bg-gold-500 px-1.5 text-2xs text-navy-900">{activeFilterCount}</span> : null}
            </Button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {FILTERS.map((f) => (
              <Chip key={f.id} active={category === f.id} onClick={() => setCategory(f.id)}>
                {f.label}
              </Chip>
            ))}
          </div>

          {showFilters ? (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
              <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-[200px_1fr]">
                <Select
                  label="Period"
                  value={range}
                  onChange={(e) => setRange(e.target.value)}
                  options={RANGES.map((r) => ({ value: r.id, label: r.label }))}
                />
                {range === 'custom' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                    <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} min={from} />
                  </div>
                ) : (
                  <p className="flex items-end gap-2 pb-2 text-xs text-muted-foreground">
                    <CalendarDays className="h-4 w-4" aria-hidden />
                    {dates.from ? `Showing from ${formatDate(dates.from)} onwards` : 'Showing your full history'}
                  </p>
                )}
              </div>
              {activeFilterCount ? (
                <Button variant="ghost" size="sm" className="mt-2" onClick={clearFilters}>
                  <X className="h-3.5 w-3.5" aria-hidden /> Clear all filters
                </Button>
              ) : null}
            </motion.div>
          ) : null}
        </CardContent>
      </Card>

      {/* Ledger */}
      <Card>
        <CardContent className="pt-5">
          {isLoading ? (
            <ListSkeleton rows={8} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No transactions match"
              description="Try a different search term, widen the date range, or clear your filters."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">
              {grouped.map(([label, items]) => {
                const dayIn = items.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
                const dayOut = items.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0)
                return (
                  <section key={label}>
                    <div className="sticky top-16 z-10 -mx-2 mb-1 flex items-center justify-between gap-3 bg-card/95 px-2 py-2 backdrop-blur">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</h3>
                      <p className="num text-2xs text-muted-foreground">
                        {dayIn ? <span className="text-success">+{formatMoney(dayIn, { decimals: 0 })}</span> : null}
                        {dayIn && dayOut ? <span className="mx-1.5">·</span> : null}
                        {dayOut ? <span>−{formatMoney(dayOut, { decimals: 0 })}</span> : null}
                      </p>
                    </div>
                    <ul className="-mx-2 divide-y divide-border/60">
                      {items.map((tx, i) => (
                        <li key={tx.id}>
                          <TransactionRow tx={tx} index={i} onClick={() => setSelected(tx)} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}

              <div ref={sentinel} className="h-4" aria-hidden />
              {isFetchingNextPage ? <ListSkeleton rows={3} /> : null}
              {!hasNextPage && rows.length > 20 ? (
                <p className="pt-2 text-center text-2xs text-muted-foreground">
                  End of statement · {rows.length} entries
                </p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <TransactionDetailModal
        tx={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        onRepeat={repeat}
        onReport={(tx, reason) => toast.info('Dispute logged', `${tx.reference} — ${reason}`)}
      />
    </PageTransition>
  )
}

function SummaryTile({ label, value, tone = 'default' }) {
  const tones = { default: 'text-foreground', success: 'text-success', destructive: 'text-destructive' }
  return (
    <div className="surface p-3.5">
      <p className="text-2xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`num mt-1 text-base font-semibold tracking-tight sm:text-lg ${tones[tone]}`}>{value}</p>
    </div>
  )
}
