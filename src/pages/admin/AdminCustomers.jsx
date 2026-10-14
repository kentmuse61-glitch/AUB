import { useMemo, useState } from 'react'
import { Search, ShieldCheck, ShieldX, UserCheck, UserX, Eye } from 'lucide-react'
import { useAdminData } from '../../hooks/useAdmin.js'
import { cn, formatDate, formatMoney, maskEmail, maskPhone } from '../../lib/utils.js'
import { Avatar } from '../../components/ui/Avatar.jsx'
import { Badge, StatusBadge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Input } from '../../components/ui/Input.jsx'
import { Modal } from '../../components/ui/Modal.jsx'
import { adminCard, ReasonDialog } from './AdminShared.jsx'

export default function AdminCustomers() {
  const { data, execute, busy } = useAdminData()
  const [query, setQuery] = useState('')
  const [viewing, setViewing] = useState(null)
  const [request, setRequest] = useState(null)
  const balances = useMemo(() => data.accounts.reduce((map, a) => ({ ...map, [a.userId]: (map[a.userId] || 0) + (a.currency === 'GHS' ? a.balance : 0) }), {}), [data.accounts])
  const customers = data.customers.filter((u) => [u.fullName, u.email, u.ghanaCard, u.phone].some((v) => String(v || '').toLowerCase().includes(query.toLowerCase())))
  const queue = data.customers.filter((u) => u.kycStatus === 'pending' || u.pendingTier)
  const profile = data.customers.find((u) => u.id === viewing)

  const approve = (u) => execute('kyc.approved', { userId: u.id })
  const reject = (u) => setRequest({ type: 'kyc.rejected', payload: { userId: u.id }, title: 'Reject KYC request', target: u.fullName, description: 'A reason is required. An upgrade rejection does not remove an existing verified tier.', confirmLabel: 'Reject request' })
  const suspend = (u) => setRequest({ type: 'customer.suspended', payload: { userId: u.id }, title: 'Suspend customer access', target: u.fullName, description: 'The customer will be prevented from signing in to this browser’s demo until access is restored.', confirmLabel: 'Suspend customer' })
  const review = async (u) => {
    const result = await execute('customer.viewed', { target: u.fullName }, { quiet: true })
    if (result.ok) setViewing(u.id)
  }
  return (
    <div className="min-w-0 space-y-5">
      <section className={adminCard} aria-label="KYC approval queue">
        <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">KYC approval queue</h2><Badge tone={queue.length ? 'warning' : 'success'} size="sm">{queue.length} waiting</Badge></div>
        <p className="mt-1 text-2xs text-muted-foreground">Review supplied demo information. No Ghana Card registry or document verification service is connected.</p>
        {!queue.length ? <p className="mt-3 rounded-xl bg-secondary/60 px-3 py-2.5 text-xs text-muted-foreground">Queue clear — every identity check has a decision.</p> : (
          <ul className="mt-3 space-y-2">{queue.map((u) => (
            <li key={u.id} data-testid={`kyc-${u.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3 py-3">
              <div className="flex min-w-0 items-center gap-3"><Avatar name={u.fullName} size="sm" seed={u.avatarHue} /><div className="min-w-0"><p className="truncate text-xs font-semibold">{u.fullName}</p><p className="text-2xs text-muted-foreground">{u.pendingTier ? `Tier ${u.pendingTier} upgrade request` : 'New account — Tier 1 identity review'} · {maskEmail(u.email)}</p></div></div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => review(u)}><Eye className="h-3.5 w-3.5" aria-hidden /> Review</Button>
                <Button size="sm" disabled={busy} onClick={() => approve(u)}><UserCheck className="h-3.5 w-3.5" aria-hidden /> Approve</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => reject(u)}><UserX className="h-3.5 w-3.5" aria-hidden /> Reject</Button>
              </div>
            </li>
          ))}</ul>
        )}
      </section>
      <section className={adminCard} aria-label="Customer directory">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-semibold">Customer directory <span className="text-2xs text-muted-foreground">({customers.length})</span></h2><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email or Ghana Card" icon={Search} containerClassName="w-full sm:w-64" aria-label="Search customers" /></div>
        <div className="mt-3 max-w-full overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead><tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">{['Customer', 'KYC', 'Risk', 'GHS deposits', 'Access', 'Controls'].map((title) => <th key={title} className="py-2 pr-3 font-semibold last:pr-0">{title}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">{customers.map((u) => (
              <tr key={u.id} data-testid={`customer-${u.id}`} className={cn(u.status === 'suspended' && 'bg-destructive/5')}>
                <td className="py-3 pr-3"><p className="font-semibold">{u.fullName}</p><p className="text-2xs text-muted-foreground">{maskEmail(u.email)}</p></td>
                <td className="py-3 pr-3"><Badge tone="navy" size="sm">Tier {u.kycTier}</Badge><p className="mt-1 text-2xs text-muted-foreground">{u.kycStatus}</p></td>
                <td className="py-3 pr-3"><Badge tone={u.riskTier === 'Low' ? 'success' : 'warning'} size="sm">{u.riskTier || 'Not assessed'}</Badge></td>
                <td className="num whitespace-nowrap py-3 pr-3 font-medium">{formatMoney(balances[u.id] || 0, { decimals: 0 })}</td>
                <td className="py-3 pr-3"><StatusBadge status={u.status} /></td>
                <td className="py-3"><div className="flex gap-1.5"><Button size="sm" variant="ghost" disabled={busy} onClick={() => review(u)}><Eye className="h-3.5 w-3.5" aria-hidden /> Details</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => u.status === 'suspended' ? execute('customer.restored', { userId: u.id }) : suspend(u)}>{u.status === 'suspended' ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> : <ShieldX className="h-3.5 w-3.5" aria-hidden />}{u.status === 'suspended' ? 'Restore' : 'Suspend'}</Button></div></td>
              </tr>
            ))}</tbody>
          </table>
          {!customers.length ? <p className="py-6 text-center text-xs text-muted-foreground">No customer matches your search.</p> : null}
        </div>
      </section>
      <Modal open={Boolean(profile)} onClose={() => setViewing(null)} title="Customer review" description="Sample identity information. Viewing is recorded in local staff history." size="md">
        {profile ? <div className="space-y-3"><p className="font-semibold">{profile.fullName}</p><dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">{[
          ['Ghana Card', profile.ghanaCard], ['Date of birth', profile.dob], ['Email', profile.email], ['Phone', maskPhone(profile.phone)], ['City / region', `${profile.city || '—'} · ${profile.region || '—'}`], ['Occupation', profile.occupation || 'Not supplied'], ['Monthly income', formatMoney(profile.monthlyIncome || 0)], ['Demo credit score', profile.creditScore || 'Not assessed'], ['Opened', formatDate(profile.createdAt)], ['KYC status', `${profile.kycStatus} · Tier ${profile.kycTier}`],
        ].map(([label, value]) => <div key={label}><dt className="text-2xs text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words font-medium">{value || 'Not supplied'}</dd></div>)}</dl>{profile.kycStatus === 'pending' || profile.pendingTier ? <div className="flex gap-2 border-t border-border pt-3"><Button size="sm" disabled={busy} onClick={() => approve(profile)}>Approve KYC</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => { setViewing(null); reject(profile) }}>Reject KYC</Button></div> : null}</div> : null}
      </Modal>
      {request ? <ReasonDialog key={request.type + request.target} request={request} busy={busy} onClose={() => setRequest(null)} onConfirm={async (reason) => { const result = await execute(request.type, { ...request.payload, reason }); if (result.ok) setRequest(null) }} /> : null}
    </div>
  )
}
