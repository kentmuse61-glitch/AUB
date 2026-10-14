import { useBankStore } from '../../store/bankStore.js'
import { useAdminStore } from '../../store/adminStore.js'
import { useAuthStore } from '../../store/authStore.js'
import { Badge } from '../ui/Badge.jsx'
import { formatMoney } from '../../lib/utils.js'

/** Customer and staff views share the same local demo application decisions. */
export function ApplicationUpdates({ mortgage = false }) {
  const userId = useAuthStore((s) => s.user?.id)
  const applications = useBankStore((s) => s.applications)
  const decisions = useAdminStore((s) => s.creditDecisions)
  const mine = applications.filter((a) => a.userId === userId && /mortgage|home/i.test(a.product) === mortgage)
  if (!mine.length) return null
  return (
    <section className="mb-5 rounded-2xl border border-border bg-card p-4" aria-label="My application updates">
      <h2 className="text-sm font-semibold">My application updates</h2>
      <p className="mt-1 text-2xs text-muted-foreground">Staff decisions from this browser’s demo. Approvals do not disburse real funds.</p>
      <ul className="mt-3 divide-y divide-border">{mine.map((a) => {
        const decision = decisions[a.id]
        const status = decision?.decision || a.status
        return <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid={`customer-application-${a.id}`}><div className="min-w-0"><p className="text-xs font-semibold">{a.product} · {formatMoney(a.amount, { decimals: 0 })}</p>{decision?.reason ? <p className="mt-1 text-2xs text-muted-foreground">{decision.reason}</p> : null}</div><Badge tone={status === 'approved' ? 'success' : status === 'declined' ? 'destructive' : 'warning'} size="sm">{status}</Badge></li>
      })}</ul>
    </section>
  )
}
