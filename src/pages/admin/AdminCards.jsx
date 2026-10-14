import { useState } from 'react'
import { Ban, Eye, Snowflake, Sun } from 'lucide-react'
import { useAdminData } from '../../hooks/useAdmin.js'
import { formatMoney, cn } from '../../lib/utils.js'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Modal } from '../../components/ui/Modal.jsx'
import { adminCard, ReasonDialog } from './AdminShared.jsx'

export default function AdminCards() {
  const { data, execute, busy } = useAdminData()
  const [viewing, setViewing] = useState(null)
  const [request, setRequest] = useState(null)
  const current = data.cards.find((c) => c.id === viewing)
  const review = async (c) => {
    const result = await execute('card.viewed', { target: `${c.customer} — card ••${c.last4}` }, { quiet: true })
    if (result.ok) setViewing(c.id)
  }
  return (
    <section className={adminCard} aria-label="Card controls">
      <h2 className="text-sm font-semibold">Issued cards — all demo customers</h2>
      <p className="mt-1 text-2xs text-muted-foreground">Staff can manage card status. Full PAN and CVV are not exposed here. Customer-generated demo cards appear in this list.</p>
      <div className="mt-4 max-w-full overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs">
        <thead><tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">{['Holder', 'Card', 'Last four', 'Status', 'Controls'].map((label) => <th key={label} className="py-2 pr-3 font-semibold">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">{data.cards.map((c) => (
          <tr key={c.id} data-testid={`card-${c.id}`} className={cn(c.status === 'cancelled' && 'opacity-60')}>
            <td className="py-3 pr-3 font-medium">{c.customer}</td>
            <td className="py-3 pr-3"><Badge tone={c.type === 'virtual' ? 'info' : 'navy'} size="sm">{c.type}</Badge><p className="mt-1 text-2xs text-muted-foreground">{c.network} · {c.label || c.tier}</p></td>
            <td className="num py-3 pr-3">•••• {c.last4}</td>
            <td className="py-3 pr-3"><Badge tone={c.status === 'active' ? 'success' : c.status === 'frozen' ? 'info' : 'destructive'} size="sm">{c.status}</Badge></td>
            <td className="py-3"><div className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => review(c)}><Eye className="h-3.5 w-3.5" aria-hidden /> Details</Button>
              {c.status !== 'cancelled' ? <><Button size="sm" variant="ghost" disabled={busy} onClick={() => execute(c.status === 'frozen' ? 'card.active' : 'card.frozen', { cardId: c.id })}>{c.status === 'frozen' ? <Sun className="h-3.5 w-3.5" aria-hidden /> : <Snowflake className="h-3.5 w-3.5" aria-hidden />}{c.status === 'frozen' ? 'Unfreeze' : 'Freeze'}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setRequest({ type: 'card.cancelled', payload: { cardId: c.id }, title: 'Cancel demo card', target: `${c.customer} · ••${c.last4}`, description: 'Cancellation cannot be undone in this demo. It will also appear in the customer card view.', confirmLabel: 'Cancel card' })}><Ban className="h-3.5 w-3.5" aria-hidden /> Cancel</Button></> : null}
            </div></td>
          </tr>
        ))}</tbody>
      </table></div>
      {!data.cards.length ? <p className="py-8 text-center text-xs text-muted-foreground">No cards have been issued.</p> : null}
      <Modal open={Boolean(current)} onClose={() => setViewing(null)} title="Card oversight details" description="Only non-secret card metadata is available to staff." size="sm">
        {current ? <dl className="space-y-2 text-xs">{[
          ['Holder', current.customer], ['Card', `${current.network} · ${current.type}`], ['Last four', `•••• ${current.last4}`], ['Expiry', current.expiry], ['Status', current.status], ['Credit limit', current.creditLimit ? formatMoney(current.creditLimit) : 'Not applicable'],
        ].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-border pb-2"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium">{value || '—'}</dd></div>)}<div><dt className="mb-1 text-muted-foreground">Channel controls</dt><dd className="flex flex-wrap gap-1.5">{Object.entries(current.controls || {}).map(([key, value]) => <Badge key={key} size="sm" tone={value ? 'success' : 'outline'}>{key} {value ? 'on' : 'off'}</Badge>)}</dd></div></dl> : null}
      </Modal>
      {request ? <ReasonDialog request={request} busy={busy} onClose={() => setRequest(null)} onConfirm={async (reason) => { const result = await execute(request.type, { ...request.payload, reason }); if (result.ok) setRequest(null) }} /> : null}
    </section>
  )
}
