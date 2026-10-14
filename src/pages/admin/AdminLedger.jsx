import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Eye, Flag, Search, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAdminData } from '../../hooks/useAdmin.js'
import { cn, formatDate, formatMoney, maskAccount } from '../../lib/utils.js'
import { downloadCsv } from '../../lib/exportCsv.js'
import { Badge, StatusBadge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Input } from '../../components/ui/Input.jsx'
import { Select } from '../../components/ui/primitives.jsx'
import { Modal } from '../../components/ui/Modal.jsx'
import { adminCard, ReasonDialog } from './AdminShared.jsx'

const PAGE_SIZE = 20
export default function AdminLedger() {
  const { data, execute, busy } = useAdminData()
  const [params] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [userFilter, setUserFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState(null)
  const [request, setRequest] = useState(null)
  const rows = useMemo(() => data.ledger.filter((t) =>
    (userFilter === 'all' || t.userId === userFilter)
    && (statusFilter === 'all' || (statusFilter === 'flagged' ? t.flag?.status === 'flagged' : t.status === statusFilter))
    && (!from || t.createdAt.slice(0, 10) >= from)
    && (!to || t.createdAt.slice(0, 10) <= to)
    && [t.counterparty, t.merchant, t.reference, t.customer, t.category].some((v) => String(v || '').toLowerCase().includes(query.toLowerCase())),
  ), [data.ledger, userFilter, statusFilter, from, to, query])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages)
  const shown = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const transaction = data.ledger.find((t) => t.id === viewing)
  const updateFilter = (setter, value) => { setter(value); setPage(1) }
  const review = async (t) => {
    const result = await execute('ledger.viewed', { target: t.reference || t.id }, { quiet: true })
    if (result.ok) setViewing(t.id)
  }
  const flag = (t) => setRequest({ type: t.flag?.status === 'flagged' ? 'ledger.resolved' : 'ledger.flagged', payload: { transactionId: t.id }, target: `${t.reference} · ${t.customer}`, title: t.flag?.status === 'flagged' ? 'Resolve transaction review' : 'Flag transaction for review', description: 'This adds a review note. It does not alter the original amount, status or account balance.', confirmLabel: t.flag?.status === 'flagged' ? 'Resolve review' : 'Flag transaction', tone: 'primary' })
  const exportCsv = async () => {
    const result = await execute('ledger.export', { target: 'Filtered staff ledger', rows: rows.length }, { quiet: true })
    if (!result.ok) return
    downloadCsv('aub-ledger-oversight.csv', ['Date', 'Customer', 'Counterparty', 'Category', 'Currency', 'Amount', 'Status', 'Reference', 'Review'], rows.map((t) => [new Date(t.createdAt).toISOString(), t.customer, t.counterparty || t.merchant, t.category, t.currency, t.amount, t.status, t.reference || t.id, t.flag?.status || '']))
  }
  return (
    <section className={adminCard} aria-label="Ledger oversight">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Full demo ledger</h2><p className="mt-1 text-2xs text-muted-foreground">Posted amounts are read-only. Detail views, exports and review flags are recorded.</p></div><Button size="sm" variant="outline" disabled={busy || !rows.length} onClick={exportCsv}><Download className="h-3.5 w-3.5" aria-hidden /> Export CSV</Button></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Input label="Search ledger" value={query} onChange={(e) => updateFilter(setQuery, e.target.value)} placeholder="Customer, reference or payee" icon={Search} />
        <Select id="admin-ledger-customer" label="Customer" value={userFilter} onChange={(e) => updateFilter(setUserFilter, e.target.value)} options={[{ value: 'all', label: 'All customers' }, ...data.customers.map((u) => ({ value: u.id, label: u.fullName }))]} />
        <Select id="admin-ledger-status" label="Status / review" value={statusFilter} onChange={(e) => updateFilter(setStatusFilter, e.target.value)} options={['all', 'completed', 'pending', 'failed', 'flagged'].map((value) => ({ value, label: value === 'all' ? 'All statuses' : value[0].toUpperCase() + value.slice(1) }))} />
        <Input label="From date" type="date" value={from} onChange={(e) => updateFilter(setFrom, e.target.value)} />
        <Input label="To date" type="date" value={to} min={from || undefined} onChange={(e) => updateFilter(setTo, e.target.value)} />
      </div>
      <div className="mt-4 max-w-full overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-xs"><thead><tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">{['Date', 'Customer / payee', 'Account', 'Amount', 'Status', 'Review', 'Controls'].map((label) => <th key={label} className="py-2 pr-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">{shown.map((t) => <tr key={t.id} data-testid={`ledger-${t.id}`}>
            <td className="num whitespace-nowrap py-3 pr-3 text-muted-foreground">{formatDate(t.createdAt)}</td>
            <td className="max-w-[210px] py-3 pr-3"><p className="truncate font-medium">{t.customer}</p><p className="truncate text-2xs text-muted-foreground">{t.counterparty || t.merchant}</p></td>
            <td className="num py-3 pr-3 text-2xs text-muted-foreground">{maskAccount(t.senderAccount || t.receiverAccount || '')}</td>
            <td className={cn('num whitespace-nowrap py-3 pr-3 text-right font-semibold', t.amount > 0 && 'text-success')}>{formatMoney(t.amount, { currency: t.currency || 'GHS', sign: true })}</td>
            <td className="py-3 pr-3"><StatusBadge status={t.status} /></td>
            <td className="py-3 pr-3">{t.flag ? <Badge size="sm" tone={t.flag.status === 'flagged' ? 'warning' : 'success'}>{t.flag.status}</Badge> : <span className="text-muted-foreground">—</span>}</td>
            <td className="py-3"><div className="flex gap-1"><Button size="sm" variant="ghost" disabled={busy} onClick={() => review(t)} aria-label={`View transaction ${t.reference}`}><Eye className="h-3.5 w-3.5" aria-hidden /> View</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => flag(t)}><Flag className="h-3.5 w-3.5" aria-hidden /> {t.flag?.status === 'flagged' ? 'Resolve' : 'Flag'}</Button></div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length ? <p className="py-8 text-center text-xs text-muted-foreground">No entries match these filters.</p> : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"><p className="text-2xs text-muted-foreground">{rows.length ? `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, rows.length)}` : '0'} of {rows.length} entries · Page {currentPage}/{pages}</p><div className="flex gap-2"><Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} aria-label="Previous ledger page"><ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Previous</Button><Button size="sm" variant="outline" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)} aria-label="Next ledger page">Next <ChevronRight className="h-3.5 w-3.5" aria-hidden /></Button></div></div>
      <Modal open={Boolean(transaction)} onClose={() => setViewing(null)} title="Ledger entry review" description="Original posting details. This is a simulated transaction, not evidence of real funds." size="md">
        {transaction ? <div className="space-y-4"><p className="num text-xl font-bold">{formatMoney(transaction.amount, { sign: true })}</p><dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">{[
          ['Customer', transaction.customer], ['Reference', transaction.reference], ['Counterparty', transaction.counterparty], ['Posted', new Date(transaction.createdAt).toLocaleString('en-GB')], ['Sender account', transaction.senderAccount || 'Not supplied'], ['Receiver account', transaction.receiverAccount || 'Not supplied'], ['Channel', transaction.channel], ['Original status', transaction.status], ['Review status', transaction.flag?.status || 'Not flagged'], ['Review note', transaction.flag?.reason || 'None'],
        ].map(([label, value]) => <div key={label}><dt className="text-2xs text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words font-medium">{value}</dd></div>)}</dl><Button size="sm" variant="outline" disabled={busy} onClick={() => { setViewing(null); flag(transaction) }}>{transaction.flag?.status === 'flagged' ? 'Resolve review' : 'Flag for review'}</Button></div> : null}
      </Modal>
      {request ? <ReasonDialog request={request} busy={busy} onClose={() => setRequest(null)} onConfirm={async (reason) => { const result = await execute(request.type, { ...request.payload, reason }); if (result.ok) setRequest(null) }} /> : null}
    </section>
  )
}
