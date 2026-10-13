import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { cn, formatCompact, formatMoney } from '../../lib/utils.js'
import { Skeleton } from '../ui/Skeleton.jsx'
import { EmptyState } from '../ui/primitives.jsx'
import { PieChart as PieIcon } from 'lucide-react'

const GOLD = '#D4AF37'
const NAVY = '#0B2A4A'
const PIE_COLORS = ['#D4AF37', '#2C5C92', '#16A34A', '#DC2626', '#7C3AED', '#0EA5E9', '#F59E0B', '#64748B']

/**
 * Spending trend. `type` toggles between bar and area; `range` switches the
 * bucketing between weekly (7 days) and monthly (12 months).
 */
export function SpendingChart({ data = [], type = 'bar', range = 'weekly', loading = false, className, height = 220 }) {
  const total = useMemo(() => data.reduce((sum, d) => sum + (d.spend || 0), 0), [data])
  const peak = useMemo(() => data.reduce((max, d) => Math.max(max, d.spend || 0), 0), [data])

  if (loading) return <Skeleton className={cn('rounded-2xl', className)} style={{ height }} />

  if (!data.length || total === 0) {
    return (
      <EmptyState
        icon={PieIcon}
        title="No spending in this period"
        description="Transactions you make will show up here as an insight chart."
        className={className}
      />
    )
  }

  const axisStroke = 'currentColor'

  return (
    <div className={cn('w-full', className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {type === 'area' ? (
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="aubArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={GOLD} stopOpacity={0.45} />
                <stop offset="100%" stopColor={GOLD} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" opacity={0.12} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: axisStroke }} opacity={0.6} />
            <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: axisStroke }} opacity={0.6} width={44} />
            <Tooltip content={<ChartTooltip total={total} peak={peak} range={range} />} cursor={{ stroke: GOLD, strokeWidth: 1, strokeDasharray: '4 4' }} />
            <Area type="monotone" dataKey="spend" stroke={GOLD} strokeWidth={2.5} fill="url(#aubArea)" activeDot={{ r: 4, fill: GOLD, stroke: NAVY }} />
          </AreaChart>
        ) : (
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" opacity={0.12} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: axisStroke }} opacity={0.6} />
            <YAxis tickFormatter={formatCompact} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: axisStroke }} opacity={0.6} width={44} />
            <Tooltip content={<ChartTooltip total={total} peak={peak} range={range} />} cursor={{ fill: 'currentColor', opacity: 0.06 }} />
            <Bar dataKey="spend" radius={[8, 8, 3, 3]} maxBarSize={38}>
              {data.map((entry, _i) => (
                <Cell key={entry.label} fill={entry.spend === peak ? GOLD : NAVY} fillOpacity={entry.spend === peak ? 1 : 0.32} />
              ))}
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}

function ChartTooltip({ active, payload, label, total, _peak, range }) {
  if (!active || !payload?.length) return null
  const value = payload[0]?.value || 0
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 shadow-lift">
      <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="num text-sm font-semibold text-foreground">{formatMoney(value)}</p>
      <p className="mt-0.5 text-2xs text-muted-foreground">
        {total ? `${Math.round((value / total) * 100)}% of ${range} spend` : '—'}
      </p>
    </div>
  )
}

/** Category donut with a legend and totals. */
export function CategoryBreakdown({ totals = {}, className, loading = false }) {
  const rows = useMemo(
    () =>
      Object.entries(totals)
        .map(([key, value]) => ({ key, value: Number(value) }))
        .filter((r) => r.value > 0)
        .sort((a, b) => b.value - a.value),
    [totals],
  )
  const total = rows.reduce((sum, r) => sum + r.value, 0)

  if (loading) return <Skeleton className={cn('h-64 rounded-2xl', className)} />
  if (!rows.length) {
    return <EmptyState icon={PieIcon} title="Nothing to categorise yet" description="Spend across bills, food and travel will appear here." className={className} />
  }

  return (
    <div className={cn('grid gap-4 sm:grid-cols-[180px_1fr]', className)}>
      <div className="h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="key" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">
              {rows.map((entry, i) => (
                <Cell key={entry.key} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatMoney(value)}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid hsl(var(--border))',
                background: 'hsl(var(--card))',
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="flex flex-col justify-center gap-2">
        {rows.slice(0, 6).map((row, i) => (
          <li key={row.key} className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} aria-hidden />
            <span className="flex-1 truncate text-xs capitalize text-muted-foreground">{row.key}</span>
            <span className="num text-xs font-medium text-foreground">{formatMoney(row.value, { decimals: 0 })}</span>
            <span className="num w-9 text-right text-2xs text-muted-foreground">{Math.round((row.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default SpendingChart
