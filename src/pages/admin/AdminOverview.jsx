import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BadgeCheck, Clock3, Landmark, Users, ArrowUpRight } from 'lucide-react'
import { useAdminData } from '../../hooks/useAdmin.js'
import { useNow } from '../../hooks/useNow.js'
import { formatCompact, formatMoney, relativeTime, sum } from '../../lib/utils.js'
import { Badge } from '../../components/ui/Badge.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { adminCard } from './AdminShared.jsx'

export default function AdminOverview() {
  const { data } = useAdminData()
  const now = useNow()
  const stats = useMemo(() => {
    const { customers, accounts, ledger, applications, audit } = data
    const deposits = sum(accounts.filter((a) => a.currency === 'GHS').map((a) => a.balance))
    const month = ledger.filter((t) => new Date(t.createdAt).getTime() >= now - 30 * 864e5 && t.status === 'completed')
    const volume = sum(month.map((t) => Math.abs(t.amount)))
    const pendingKyc = customers.filter((u) => u.kycStatus === 'pending' || u.pendingTier).length
    const pendingCredit = applications.filter((a) => ['pending', 'review', 'under-review'].includes(a.status)).length
    const days = [...Array(30)].map((_, i) => {
      const day = new Date(now - (29 - i) * 864e5)
      const dayRows = month.filter((t) => new Date(t.createdAt).toDateString() === day.toDateString())
      return { day: day.getDate(), volume: sum(dayRows.map((t) => Math.abs(t.amount))) }
    })
    return { customers: customers.length, deposits, volume, pendingKyc, pendingCredit, audit: audit.length, days }
  }, [data, now])
  const kpis = [
    { icon: Users, label: 'Customers', value: String(stats.customers), sub: `${stats.pendingKyc} awaiting KYC review`, to: '/admin/customers' },
    { icon: Landmark, label: 'Demo deposits (GHS)', value: formatCompact(stats.deposits), sub: 'Customer accounts; USD excluded', to: '/admin/ledger' },
    { icon: Clock3, label: '30-day settled volume', value: formatCompact(stats.volume), sub: `${stats.pendingCredit} applications need a decision`, to: '/admin/credit' },
    { icon: BadgeCheck, label: 'Staff audit events', value: String(stats.audit), sub: 'Local history; not tamper-proof', to: '/admin/security' },
  ]
  return (
    <div className="min-w-0 space-y-5">
      <h2 className="sr-only">Administration overview</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ icon: Icon, label, value, sub, to }) => (
          <Link key={label} to={to} className={`${adminCard} transition-colors hover:border-gold-500/50`}>
            <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-muted-foreground">{label}</p><Icon className="h-4 w-4 shrink-0 text-gold-500" aria-hidden /></div>
            <p className="num mt-2 text-2xl font-bold tracking-tight">{value}</p>
            <p className="mt-1 text-2xs text-muted-foreground">{sub}</p>
          </Link>
        ))}
      </div>
      <div className={adminCard}>
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">Ledger volume — last 30 days</h2><Badge tone="navy" size="sm">Settled demo entries</Badge></div>
        <div className="mt-3 h-44 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats.days} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
              <defs><linearGradient id="adminVol" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#D4AF37" stopOpacity={0.35} /><stop offset="100%" stopColor="#D4AF37" stopOpacity={0.02} /></linearGradient></defs>
              <XAxis dataKey="day" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} interval={4} />
              <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />
              <Tooltip formatter={(v) => [formatMoney(Number(v)), 'Volume']} contentStyle={{ borderRadius: 12, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', fontSize: 12 }} />
              <Area isAnimationActive={false} type="monotone" dataKey="volume" stroke="#D4AF37" strokeWidth={2} fill="url(#adminVol)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className={adminCard}>
        <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">Recent staff activity</h2><Link to="/admin/security" className="flex items-center gap-1 text-2xs font-semibold text-gold-600 dark:text-gold-400">View audit<ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link></div>
        {!data.audit.length ? <EmptyState icon={BadgeCheck} title="No staff actions yet" description="Review KYC, decide an application or freeze a card. Your action will appear here." /> : (
          <ul className="mt-3 divide-y divide-border">{data.audit.slice(0, 8).map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0"><p className="truncate text-xs font-semibold"><code className="num rounded bg-secondary px-1 py-0.5 text-2xs">{a.action}</code> {a.target}</p><p className="text-2xs text-muted-foreground">{a.actorName || 'AUB Admin'}</p></div>
              <span className="shrink-0 text-2xs text-muted-foreground">{relativeTime(a.at)}</span>
            </li>
          ))}</ul>
        )}
      </div>
    </div>
  )
}
