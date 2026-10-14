import { useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useAdminData } from '../../hooks/useAdmin.js'
import { amortise } from '../../services/api.js'
import { formatMoney, relativeTime } from '../../lib/utils.js'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Progress } from '../../components/ui/Progress.jsx'
import { adminCard, ReasonDialog } from './AdminShared.jsx'

export default function AdminCredit() {
  const { data, execute, busy } = useAdminData()
  const [request, setRequest] = useState(null)
  const [filter, setFilter] = useState('all')
  const applications = data.applications.filter((a) => filter === 'all' || (filter === 'open' ? ['pending', 'review', 'under-review'].includes(a.status) : a.status === filter))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-semibold">Loan & mortgage pipeline</h2><div className="flex flex-wrap gap-1.5" aria-label="Filter credit applications">{['all', 'open', 'approved', 'declined'].map((value) => <Button key={value} size="sm" variant={filter === value ? 'primary' : 'ghost'} onClick={() => setFilter(value)} aria-pressed={filter === value}>{value[0].toUpperCase() + value.slice(1)}</Button>)}</div></div>
      <p className="text-2xs text-muted-foreground">Sample assessments only. An approval records a demo decision; it does not create a legal agreement or disburse funds.</p>
      <div className="grid gap-3 lg:grid-cols-2">{applications.map((a) => {
        const plan = amortise(a.amount, a.rate, a.termMonths)
        const open = ['pending', 'review', 'under-review'].includes(a.status)
        return (
          <article key={a.id} className={adminCard} data-testid={`application-${a.id}`}>
            <header className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-sm font-semibold">{a.product}</h3><p className="text-2xs text-muted-foreground">{a.customer} · {relativeTime(a.submittedAt)}</p></div><Badge tone={a.status === 'approved' ? 'success' : a.status === 'declined' ? 'destructive' : a.status === 'review' ? 'info' : 'warning'} size="sm">{a.status}</Badge></header>
            <p className="mt-2 text-xs text-muted-foreground">{a.purpose}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">{[
              ['Amount', formatMoney(a.amount, { decimals: 0 })], ['Term', `${a.termMonths} mo`], ['APR', `${a.rate}%`], ['Monthly', formatMoney(plan.monthly, { decimals: 0 })],
            ].map(([label, value]) => <div key={label}><dt className="text-2xs text-muted-foreground">{label}</dt><dd className="num mt-0.5 font-semibold">{value}</dd></div>)}</dl>
            {typeof a.dti === 'number' ? <div className="mt-3"><div className="flex justify-between gap-2 text-2xs text-muted-foreground"><span>Debt-to-income (sample)</span><span className="num font-semibold">{Math.round(a.dti * 100)}% · policy 45%</span></div><Progress value={Math.min(a.dti / 0.45, 1) * 100} className="mt-1" /></div> : <p className="mt-3 text-2xs text-warning">Affordability information must be reviewed.</p>}
            {open ? <footer className="mt-4 flex gap-2"><Button size="sm" disabled={busy} onClick={() => execute('credit.approved', { applicationId: a.id })}><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Approve</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setRequest({ type: 'credit.declined', payload: { applicationId: a.id }, title: 'Decline application', target: `${a.product} · ${a.customer}`, description: 'The customer can see this reason in their local demo application status.', confirmLabel: 'Decline application' })}><XCircle className="h-3.5 w-3.5" aria-hidden /> Decline</Button></footer> : <p className="mt-3 text-2xs text-muted-foreground">{a.decision ? `Decided ${relativeTime(a.decision.at)} — ${a.decision.reason}` : 'Historical sample decision'}</p>}
          </article>
        )
      })}</div>
      {!applications.length ? <p className={`${adminCard} text-xs text-muted-foreground`}>No applications match this filter.</p> : null}
      {request ? <ReasonDialog request={request} busy={busy} onClose={() => setRequest(null)} onConfirm={async (reason) => { const result = await execute(request.type, { ...request.payload, reason }); if (result.ok) setRequest(null) }} /> : null}
    </div>
  )
}
