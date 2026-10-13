import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle2, Clock3, Copy, Flag, RefreshCw, Share2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'
import Avatar from '../ui/Avatar.jsx'
import { Badge, StatusBadge } from '../ui/Badge.jsx'
import { KeyValue } from '../ui/primitives.jsx'
import { CATEGORY_ICON, CATEGORY_LABEL } from '../cards/TransactionRow.jsx'
import { cn, copyToClipboard, formatDate, formatMoney, formatTime, maskAccount } from '../../lib/utils.js'

/**
 * Full transaction receipt.
 * Actions: Repeat · Share receipt (Web Share API with clipboard fallback) · Report issue.
 */
export function TransactionDetailModal({ tx, open, onClose, onRepeat, onReport }) {
  const navigate = useNavigate()
  const [reporting, setReporting] = useState(false)

  if (!tx) return null
  const incoming = tx.amount > 0
  const Icon = CATEGORY_ICON[tx.category] || CheckCircle2

  const statusIcon =
    tx.status === 'completed' ? CheckCircle2 : tx.status === 'pending' ? Clock3 : XCircle
  const StatusIcon = statusIcon

  const share = async () => {
    const text = [
      'AUB Flash — Payment receipt',
      `Amount: ${formatMoney(Math.abs(tx.amount))} ${incoming ? 'received' : 'sent'}`,
      `${incoming ? 'From' : 'To'}: ${tx.counterparty || tx.merchant}`,
      `Date: ${formatDate(tx.createdAt)} at ${formatTime(tx.createdAt)}`,
      `Reference: ${tx.reference}`,
      `Status: ${tx.status}`,
    ].join('\n')

    if (navigator.share) {
      try {
        await navigator.share({ title: 'AUB Flash receipt', text })
        return
      } catch {
        /* user cancelled — fall through to clipboard */
      }
    }
    await copyToClipboard(text)
    toast.success('Receipt copied to clipboard')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transaction details"
      size="md"
      footer={
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onRepeat?.(tx)
              onClose?.()
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Repeat
          </Button>
          <Button variant="outline" size="sm" onClick={share}>
            <Share2 className="h-3.5 w-3.5" aria-hidden /> Share
          </Button>
          <Button variant="outline" size="sm" onClick={() => setReporting((r) => !r)}>
            <Flag className="h-3.5 w-3.5" aria-hidden /> Report
          </Button>
        </div>
      }
    >
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        {/* Header */}
        <div className="flex flex-col items-center pb-5 text-center">
          <div
            className={cn(
              'flex h-14 w-14 items-center justify-center rounded-full',
              tx.status === 'completed'
                ? incoming
                  ? 'bg-success/12 text-success'
                  : 'bg-secondary text-foreground'
                : tx.status === 'pending'
                  ? 'bg-warning/15 text-warning'
                  : 'bg-destructive/12 text-destructive',
            )}
          >
            <StatusIcon className="h-7 w-7" aria-hidden />
          </div>
          <p className={cn('num mt-3 text-3xl font-bold tracking-tight', incoming ? 'text-success' : 'text-foreground')}>
            {incoming ? '+' : '−'}
            {formatMoney(Math.abs(tx.amount))}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {tx.merchant || tx.counterparty}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <StatusBadge status={tx.status} />
            <Badge tone="outline">{CATEGORY_LABEL[tx.category] || tx.category}</Badge>
          </div>
        </div>

        {/* Parties */}
        <div className="grid gap-2 sm:grid-cols-2">
          <PartyCard
            label={incoming ? 'From' : 'From'}
            name={tx.senderName || 'You'}
            account={tx.senderAccount}
            icon={Icon}
            highlight={!incoming}
          />
          <PartyCard
            label="To"
            name={tx.receiverName || tx.counterparty}
            account={tx.receiverAccount}
            icon={Icon}
            highlight={incoming}
          />
        </div>

        {/* Meta */}
        <dl className="mt-4 divide-y divide-border rounded-2xl border border-border bg-secondary/30 px-4 py-1">
          <KeyValue label="Date" value={formatDate(tx.createdAt, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })} />
          <KeyValue label="Time" value={formatTime(tx.createdAt)} />
          <KeyValue
            label="Reference"
            value={
              <button
                type="button"
                className="inline-flex items-center gap-1.5"
                onClick={() => {
                  copyToClipboard(tx.reference)
                  toast.success('Reference copied')
                }}
              >
                <span className="num font-mono text-xs">{tx.reference}</span>
                <Copy className="h-3 w-3 text-muted-foreground" aria-hidden />
              </button>
            }
          />
          <KeyValue label="Channel" value={tx.channel || 'Mobile app'} />
          {tx.fee ? <KeyValue label="Fee" value={formatMoney(tx.fee)} /> : null}
          <KeyValue label="Balance after" value={formatMoney(tx.balanceAfter)} />
          {tx.note ? <KeyValue label="Note" value={tx.note} /> : null}
          {tx.token ? <KeyValue label="Prepaid token" value={<span className="num font-mono text-xs">{tx.token}</span>} /> : null}
        </dl>

        {/* Report issue */}
        {reporting ? (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-4 overflow-hidden">
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
              <p className="text-sm font-medium text-foreground">Report a problem with this transaction</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Our disputes desk reviews reports within 24 hours. Funds under dispute are provisionally credited.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {['Not mine', 'Wrong amount', 'Duplicate charge', 'Service not delivered'].map((reason) => (
                  <Button
                    key={reason}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onReport?.(tx, reason)
                      setReporting(false)
                      toast.success('Dispute opened', `Reference ${tx.reference} — reason: ${reason}`)
                    }}
                  >
                    {reason}
                  </Button>
                ))}
              </div>
            </div>
          </motion.div>
        ) : null}

        <div className="mt-5 flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClose?.()
              navigate('/transactions')
            }}
          >
            View all transactions
          </Button>
        </div>
      </motion.div>
    </Modal>
  )
}

function PartyCard({ label, name, account, icon: Icon, highlight }) {
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl border p-3', highlight ? 'border-gold-500/40 bg-gold-500/5' : 'border-border bg-secondary/30')}>
      <Avatar name={name} icon={Icon} size="sm" />
      <div className="min-w-0">
        <p className="text-2xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        {account ? <p className="num truncate text-2xs text-muted-foreground">{maskAccount(account, 4)}</p> : null}
      </div>
    </div>
  )
}

export default TransactionDetailModal
