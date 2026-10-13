import { motion } from 'framer-motion'
import { cn } from '../../lib/utils.js'

/** Linear progress with an animated fill. */
export function Progress({ value = 0, max = 100, className, barClassName, tone = 'gold', label, showValue = false }) {
  const pct = Math.max(0, Math.min(100, (Number(value) / (max || 1)) * 100))
  const tones = {
    gold: 'bg-gold-gradient',
    navy: 'bg-navy-700 dark:bg-navy-400',
    success: 'bg-success',
    warning: 'bg-warning',
    destructive: 'bg-destructive',
  }
  return (
    <div className={cn('w-full', className)}>
      {label || showValue ? (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          {label ? <span className="text-muted-foreground">{label}</span> : <span />}
          {showValue ? <span className="num font-medium text-foreground">{Math.round(pct)}%</span> : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Progress'}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <motion.div
          className={cn('h-full rounded-full', tones[tone], barClassName)}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
        />
      </div>
    </div>
  )
}

/** Thin multi-step progress used across onboarding, transfer and loan flows. */
export function StepProgress({ steps = [], current = 0, className }) {
  return (
    <ol className={cn('flex items-center gap-2', className)} aria-label={`Step ${current + 1} of ${steps.length}`}>
      {steps.map((step, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={step} className="flex flex-1 items-center gap-2">
            <div className="flex-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <motion.div
                  className={cn('h-full rounded-full', done ? 'bg-success' : active ? 'bg-gold-gradient' : 'bg-transparent')}
                  initial={{ width: 0 }}
                  animate={{ width: done || active ? '100%' : '0%' }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
              </div>
              <span className={cn('mt-1.5 block truncate text-2xs', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                {step}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export default Progress
