import { memo } from 'react'
import { motion } from 'framer-motion'
import { Copy, Eye, EyeOff, Plus, Receipt, Send, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { cn, copyToClipboard, formatMoney, maskAccount } from '../../lib/utils.js'
import { useCountUp } from '../../hooks/useCountUp.js'

/**
 * Hero balance card — glassmorphism over a navy→deep-blue gradient.
 * Balance animates with a count-up whenever it changes; the eye toggle masks
 * both the figure and the account number.
 */
export function BalanceCard({
  account,
  balance,
  hidden,
  onToggleHidden,
  actions,
  className,
  currency = 'GHS',
  label,
  secondary,
  apy,
  animate = true,
}) {
  const animated = useCountUp(balance, { duration: 1000, decimals: 2, enabled: animate })
  const display = hidden ? '••••••' : formatMoney(animated, { currency })

  const quickActions = actions || [
    { id: 'add', label: 'Add Money', icon: Plus, to: '/add-money' },
    { id: 'transfer', label: 'Transfer', icon: Send, to: '/transfer' },
    { id: 'bills', label: 'Pay Bill', icon: Receipt, to: '/bills' },
    { id: 'statement', label: 'Statement', icon: Receipt, to: '/transactions' },
  ]

  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 210, damping: 26 }}
      className={cn('relative overflow-hidden rounded-3xl bg-navy-gradient text-white shadow-lift', className)}
    >
      {/* decorative layers */}
      <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-gold-500/20 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl" aria-hidden />
      <div className="grain pointer-events-none absolute inset-0 opacity-40" aria-hidden />
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden>
        <defs>
          <pattern id="aub-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0v28" fill="none" stroke="white" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#aub-grid)" />
      </svg>

      <div className="relative p-5 sm:p-7">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-2xs font-semibold uppercase tracking-[0.18em] backdrop-blur">
                <Sparkles className="h-3 w-3 text-gold-400" aria-hidden />
                {label || account?.name || 'AUB Account'}
              </span>
              {apy ? (
                <span className="rounded-full bg-gold-500/20 px-2.5 py-1 text-2xs font-semibold text-gold-200 backdrop-blur">
                  {apy}% p.a.
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                copyToClipboard(account?.number || '')
                toast.success('Account number copied')
              }}
              className="group mt-3 flex items-center gap-2 text-left"
              aria-label={`Copy account number ${account?.number}`}
            >
              <span className="num text-xs text-white/70 transition-colors group-hover:text-white">
                {hidden ? maskAccount(account?.number) : account?.number}
              </span>
              <Copy className="h-3.5 w-3.5 text-white/50 transition-colors group-hover:text-gold-400" aria-hidden />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleHidden}
            aria-label={hidden ? 'Show balance' : 'Hide balance'}
            aria-pressed={hidden}
            className="rounded-xl bg-white/10 p-2.5 backdrop-blur transition-colors hover:bg-white/20"
          >
            {hidden ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        </header>

        <div className="mt-6">
          <p className="text-2xs font-medium uppercase tracking-[0.2em] text-white/60">Available balance</p>
          <p className="num mt-1 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl" aria-live="polite">
            {display}
          </p>
          {secondary ? <p className="mt-1.5 text-xs text-white/65">{secondary}</p> : null}
        </div>

        <div className="mt-7 grid grid-cols-4 gap-2 sm:gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon
            return (
              <motion.button
                key={action.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={action.onClick}
                className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/10 px-2 py-3 backdrop-blur transition-colors hover:bg-white/20"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-gradient text-navy-900">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-2xs font-medium text-white/90">{action.label}</span>
              </motion.button>
            )
          })}
        </div>
      </div>
    </motion.section>
  )
}

/** Compact variant for account switcher rows and secondary accounts. */
export const MiniBalanceCard = memo(function MiniBalanceCard({ account, hidden, onClick, active }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex min-w-[190px] shrink-0 flex-col rounded-2xl border p-4 text-left transition-all',
        active
          ? 'border-gold-500/60 bg-gold-500/10 shadow-gold'
          : 'border-border bg-card hover:border-foreground/20',
      )}
    >
      <span className="text-xs font-medium text-muted-foreground">{account.name}</span>
      <span className="num mt-1 text-lg font-semibold tracking-tight text-foreground">
        {hidden ? '••••••' : formatMoney(account.balance, { currency: account.currency })}
      </span>
      <span className="num mt-0.5 text-2xs text-muted-foreground">{maskAccount(account.number)}</span>
    </button>
  )
})

export default BalanceCard
