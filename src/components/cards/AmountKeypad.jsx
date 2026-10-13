import {useEffect, useState} from 'react'
import { motion } from 'framer-motion'
import { Delete, Plus, Minus } from 'lucide-react'
import { cn, formatMoney } from '../../lib/utils.js'
import { useHaptics } from '../../hooks/useHaptics.js'

/**
 * Amount entry with a numeric keypad.
 * Value is held as a string so trailing zeros and the decimal point behave the
 * way a payment keypad should ("100." stays "100." while typing).
 */
export function AmountKeypad({
  value,
  onChange,
  currency = 'GHS',
  max,
  _min = 0.01,
  quickAmounts = [50, 100, 500, 1000],
  onQuickAmount,
  disabled,
  label = 'Amount',
  hint,
  error,
}) {
  const haptic = useHaptics()
  const numeric = Number(value || 0)

  const press = (key) => {
    if (disabled) return
    haptic('tap')
    let next = value || ''
    if (key === '.') {
      if (next.includes('.')) return
      next = next === '' ? '0.' : `${next}.`
    } else if (key === 'del') {
      next = next.slice(0, -1)
    } else {
      if (next.replace('.', '').length >= 9) return
      next = next === '0' && key !== '.' ? key : next + key
    }
    onChange?.(next)
  }

  const adjust = (delta) => {
    if (disabled) return
    haptic('select')
    const next = Math.max(0, Number((numeric + delta).toFixed(2)))
    onChange?.(next ? String(next) : '')
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del']

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="w-full text-center">
        <p className="text-2xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
        <div className="mt-2 flex items-baseline justify-center gap-2">
          <span className="text-lg font-medium text-muted-foreground">{currency}</span>
          <motion.span
            key={value}
            initial={{ opacity: 0.6, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            className={cn(
              'num text-4xl font-bold tracking-tight tabular-nums sm:text-5xl',
              error ? 'text-destructive' : 'text-foreground',
            )}
          >
            {value ? Number(value).toLocaleString('en-GH', { minimumFractionDigits: value.includes('.') ? value.split('.')[1].length : 0 }) : '0'}
          </motion.span>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-xs font-medium text-destructive">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
        ) : null}
      </div>

      {quickAmounts?.length ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {quickAmounts.map((amount) => (
            <button
              key={amount}
              type="button"
              disabled={disabled}
              onClick={() => {
                haptic('select')
                if (onQuickAmount) onQuickAmount(amount)
                else onChange?.(String(amount))
              }}
              className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-gold-500/50 disabled:opacity-50"
            >
              +{amount.toLocaleString()}
            </button>
          ))}
          <button
            type="button"
            disabled={disabled}
            onClick={() => adjust(-100)}
            aria-label="Subtract 100"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => adjust(100)}
            aria-label="Add 100"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="grid w-full max-w-[300px] grid-cols-3 gap-2.5">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => press(key)}
            aria-label={key === 'del' ? 'Delete' : key === '.' ? 'Decimal point' : `Digit ${key}`}
            className="flex h-14 items-center justify-center rounded-2xl border border-border bg-card text-lg font-medium text-foreground transition-all hover:border-foreground/25 hover:bg-muted active:scale-95 disabled:opacity-50"
          >
            {key === 'del' ? <Delete className="h-5 w-5" aria-hidden /> : <span className="num">{key}</span>}
          </button>
        ))}
      </div>

      {max ? <p className="text-2xs text-muted-foreground">Maximum per transfer {formatMoney(max)}</p> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Success animation                                                          */
/* -------------------------------------------------------------------------- */

export function SuccessAnimation({ size = 96, label = 'Payment successful' }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label}>
        <motion.circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="hsl(var(--success))"
          strokeWidth="3"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          strokeDasharray="276"
          strokeDashoffset="0"
          style={{ rotate: -90, transformOrigin: 'center' }}
        />
        <motion.circle
          cx="50"
          cy="50"
          r="36"
          fill="hsl(var(--success) / 0.12)"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.25, type: 'spring', stiffness: 260, damping: 18 }}
          style={{ transformOrigin: 'center' }}
        />
        <motion.path
          d="M32 51.5 L45 64 L70 38"
          fill="none"
          stroke="hsl(var(--success))"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: 0.45, duration: 0.35, ease: 'easeOut' }}
        />
      </svg>
      <p className="text-lg font-semibold tracking-tight">{label}</p>
    </div>
  )
}

/** Processing spinner with staged status copy. */
export function ProcessingAnimation({ stages = [], intervalMs = 750 }) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setIndex((i) => Math.min(i + 1, stages.length - 1)), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs, stages.length])

  return (
    <div className="flex flex-col items-center gap-4 py-4">
      <div className="relative h-16 w-16">
        <span className="absolute inset-0 animate-pulse-ring rounded-full bg-gold-500/25" aria-hidden />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold-500/30">
          <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-gold-500 border-t-transparent" aria-hidden />
        </span>
      </div>
      <motion.p key={index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-sm font-medium">
        {stages[index] || stages[stages.length - 1]}
      </motion.p>
    </div>
  )
}

export default AmountKeypad
