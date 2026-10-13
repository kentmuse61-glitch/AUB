import { memo } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Clock, XCircle } from 'lucide-react'
import { cn, formatMoney, formatTime } from '../../lib/utils.js'
import Avatar from '../ui/Avatar.jsx'
import { CATEGORY_ICON, CATEGORY_LABEL } from './transactionMeta.js'

/* Re-exported for consumers that reach these maps through the row component. */
export { CATEGORY_ICON, CATEGORY_LABEL }

/** Single ledger row: avatar, title, category tag, signed amount, status. */
export const TransactionRow = memo(function TransactionRow({ tx, onClick, index = 0, compact = false, showCategory = true }) {
  const Icon = CATEGORY_ICON[tx.category] || ArrowLeftRight
  const incoming = tx.amount > 0

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.022, 0.35), duration: 0.28, ease: 'easeOut' }}
      onClick={onClick}
      className={cn(
        'group flex w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-muted/70',
        compact ? 'py-2' : 'py-2.5',
      )}
    >
      <Avatar name={tx.counterparty || tx.merchant} icon={Icon} size={compact ? 'sm' : 'md'} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {tx.merchant || tx.counterparty}
          {tx.status === 'pending' ? (
            <span className="ml-2 inline-flex items-center gap-1 text-2xs font-medium text-warning">
              <Clock className="h-3 w-3" aria-hidden /> Pending
            </span>
          ) : null}
          {tx.status === 'failed' ? (
            <span className="ml-2 inline-flex items-center gap-1 text-2xs font-medium text-destructive">
              <XCircle className="h-3 w-3" aria-hidden /> Failed
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          <span>{formatTime(tx.createdAt)}</span>
          {showCategory && tx.category ? (
            <>
              <span aria-hidden>·</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-2xs font-medium text-secondary-foreground">
                {CATEGORY_LABEL[tx.category] || tx.category}
              </span>
            </>
          ) : null}
          {tx.channel ? (
            <>
              <span aria-hidden>·</span>
              <span className="truncate">{tx.channel}</span>
            </>
          ) : null}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p
          className={cn(
            'num text-sm font-semibold tabular-nums',
            incoming ? 'text-success' : 'text-foreground',
            tx.status === 'failed' && 'text-muted-foreground line-through',
          )}
        >
          {incoming ? '+' : '−'}
          {formatMoney(Math.abs(tx.amount), { decimals: 2 })}
        </p>
        {tx._optimistic ? <p className="text-2xs text-warning">Syncing…</p> : null}
        <ArrowUpRight
          className="ml-auto mt-0.5 h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      </div>
    </motion.button>
  )
})

/** Incoming-money variant used on request/deposit confirmations. */
export function IncomingRow({ name, amount, sub }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <Avatar name={name} icon={ArrowDownLeft} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
      </div>
      <p className="num text-sm font-semibold text-success">+{formatMoney(amount)}</p>
    </div>
  )
}

export default TransactionRow
