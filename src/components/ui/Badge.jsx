import { cn } from '../../lib/utils.js'

const TONES = {
  default: 'bg-secondary text-secondary-foreground border-transparent',
  navy: 'bg-navy-800/10 text-navy-800 border-navy-800/20 dark:bg-navy-400/15 dark:text-navy-100 dark:border-navy-400/25',
  gold: 'bg-gold-500/15 text-gold-700 border-gold-500/30 dark:text-gold-300',
  success: 'bg-success/12 text-success border-success/25',
  warning: 'bg-warning/15 text-warning border-warning/30',
  destructive: 'bg-destructive/12 text-destructive border-destructive/25',
  outline: 'border-border text-muted-foreground',
  info: 'bg-sky-500/12 text-sky-700 border-sky-500/25 dark:text-sky-300',
}

const SIZES = {
  sm: 'px-2 py-0.5 text-2xs',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1.5 text-sm',
}

export function Badge({ className, tone = 'default', size = 'md', children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap',
        TONES[tone],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}

/** Status pill used on transactions, loans and applications. */
export function StatusBadge({ status, className }) {
  const map = {
    completed: { tone: 'success', label: 'Completed' },
    success: { tone: 'success', label: 'Success' },
    active: { tone: 'success', label: 'Active' },
    suspended: { tone: 'destructive', label: 'Suspended' },
    rejected: { tone: 'destructive', label: 'Rejected' },
    approved: { tone: 'success', label: 'Approved' },
    verified: { tone: 'success', label: 'Verified' },
    pending: { tone: 'warning', label: 'Pending' },
    'under-review': { tone: 'warning', label: 'Under review' },
    processing: { tone: 'warning', label: 'Processing' },
    failed: { tone: 'destructive', label: 'Failed' },
    declined: { tone: 'destructive', label: 'Declined' },
    frozen: { tone: 'info', label: 'Frozen' },
    cancelled: { tone: 'outline', label: 'Cancelled' },
  }
  const conf = map[status] || { tone: 'outline', label: status }
  return (
    <Badge tone={conf.tone} className={className}>
      {conf.label}
    </Badge>
  )
}

export default Badge
