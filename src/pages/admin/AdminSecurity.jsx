import { useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { seedAdminControls } from '../../services/mockData.js'
import { useAdminData } from '../../hooks/useAdmin.js'
import { cn, relativeTime } from '../../lib/utils.js'
import { downloadCsv } from '../../lib/exportCsv.js'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Input } from '../../components/ui/Input.jsx'
import { adminCard } from './AdminShared.jsx'

export default function AdminSecurity() {
  const { data, execute, busy } = useAdminData()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(40)
  const rows = useMemo(() => {
    const names = Object.fromEntries(data.customers.map((u) => [u.id, u.fullName]))
    const bank = data.securityEvents.map((e) => ({ id: e.id, at: e.at, who: names[e.userId] || 'Demo customer', label: e.label, detail: `${e.device || 'This device'} · ${e.ip || '—'}`, result: e.result || 'success', source: 'customer' }))
    const admin = data.audit.map((a) => ({ id: a.id, at: a.at, who: a.actorName || 'AUB Admin', label: a.action, detail: `${a.target}${a.meta?.reason ? ` · ${a.meta.reason}` : ''}`, result: 'recorded', source: 'staff' }))
    return [...admin, ...bank].filter((r) => (filter === 'all' || r.source === filter) && [r.label, r.detail, r.who].some((v) => String(v).toLowerCase().includes(query.toLowerCase()))).sort((a, b) => new Date(b.at) - new Date(a.at))
  }, [data, filter, query])
  const exportCsv = async () => {
    const result = await execute('audit.export', { target: 'Filtered local demo audit', rows: rows.length }, { quiet: true })
    if (result.ok) downloadCsv('aub-audit-trail.csv', ['Timestamp', 'Actor', 'Event', 'Detail', 'Result', 'Source'], rows.map((r) => [r.at, r.who, r.label, r.detail, r.result, r.source]))
  }
  return (
    <div className="min-w-0 space-y-5">
      <h2 className="sr-only">Security and audit oversight</h2>
      <div className="grid gap-3 lg:grid-cols-3">{seedAdminControls.map((group) => (
        <div key={group.pillar} className={adminCard}><h3 className="text-xs font-bold uppercase tracking-wide text-gold-600 dark:text-gold-400">{group.pillar}</h3><ul className="mt-3 space-y-3">{group.items.map((item) => <li key={item.label}><div className="flex flex-wrap items-center justify-between gap-1"><p className="text-xs font-semibold">{item.label}</p><Badge size="sm" tone={item.state === 'Required' ? 'warning' : item.state === 'Demo' ? 'info' : 'success'}>{item.state}</Badge></div><p className="mt-1 text-2xs text-muted-foreground">{item.detail}</p></li>)}</ul></div>
      ))}</div>
      <section className={adminCard} aria-label="Audit trail">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-semibold">Security & staff audit trail</h2><Button size="sm" variant="outline" disabled={busy || !rows.length} onClick={exportCsv}><Download className="h-3.5 w-3.5" aria-hidden /> Export audit CSV</Button></div>
        <p className="mt-1 text-2xs text-muted-foreground">Retains the latest 1,000 staff events in this browser. This local history can be edited or cleared and is not a compliance-grade audit log.</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-1.5" aria-label="Audit source">{['all', 'staff', 'customer'].map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setLimit(40) }} className={cn('rounded-full px-3 py-1.5 text-2xs font-semibold capitalize', filter === value ? 'bg-navy-800 text-white' : 'bg-secondary text-muted-foreground')}>{value}</button>)}</div><Input value={query} onChange={(e) => { setQuery(e.target.value); setLimit(40) }} icon={Search} aria-label="Search audit" placeholder="Event, actor or reason" containerClassName="w-full sm:w-64" /></div>
        <ul className="mt-3 divide-y divide-border">{rows.slice(0, limit).map((r) => <li key={`${r.source}-${r.id}`} className="flex flex-wrap items-start justify-between gap-2 py-3"><div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold">{r.label} <span className="font-normal text-muted-foreground">· {r.who}</span></p><p className="mt-0.5 break-words text-2xs text-muted-foreground">{r.detail}</p></div><div className="flex shrink-0 items-center gap-2"><Badge tone={r.source === 'staff' ? 'gold' : 'default'} size="sm">{r.source}</Badge><time title={new Date(r.at).toLocaleString('en-GB')} dateTime={r.at} className="text-2xs text-muted-foreground">{relativeTime(r.at)}</time></div></li>)}</ul>
        {!rows.length ? <p className="py-6 text-xs text-muted-foreground">No events match this filter.</p> : null}
        {rows.length > limit ? <Button size="sm" variant="outline" className="mt-3" onClick={() => setLimit((n) => n + 40)}>Load 40 more events</Button> : null}
        <p className="mt-3 text-2xs text-muted-foreground">{Math.min(limit, rows.length)} of {rows.length} matching events. Dates shown in your local timezone.</p>
      </section>
    </div>
  )
}
