import { motion } from 'framer-motion'
import { cn } from '../../lib/utils.js'
import { useHaptics } from '../../hooks/useHaptics.js'

/* -------------------------------------------------------------------------- */
/*  SegmentedControl                                                           */
/* -------------------------------------------------------------------------- */

export function SegmentedControl({ options = [], value, onChange, className, size = 'md', ariaLabel }) {
  const haptic = useHaptics()
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('relative inline-flex rounded-xl bg-secondary/70 p-1', className)}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              haptic('select')
              onChange?.(opt.value)
            }}
            className={cn(
              'relative z-10 rounded-lg font-medium transition-colors',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active ? (
              <motion.span
                layoutId={`seg-${options.map((o) => o.value).join('-')}`}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 -z-10 rounded-lg bg-card shadow-soft dark:bg-navy-700/70"
              />
            ) : null}
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Switch                                                                     */
/* -------------------------------------------------------------------------- */

export function Switch({ checked, onChange, label, description, disabled, id, className }) {
  const haptic = useHaptics()
  const control = (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return
        haptic('press')
        onChange?.(!checked)
      }}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50',
        checked ? 'bg-gold-500' : 'bg-muted-foreground/35',
        className,
      )}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 620, damping: 34 }}
        className={cn('inline-block h-5 w-5 rounded-full bg-white shadow', checked ? 'ml-[22px]' : 'ml-0.5')}
      />
    </button>
  )

  if (!label && !description) return control

  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <div className="min-w-0">
        {label ? <p className="text-sm font-medium text-foreground">{label}</p> : null}
        {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
      </div>
      {control}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Select                                                                     */
/* -------------------------------------------------------------------------- */

export function Select({ label, error, hint, options = [], className, containerClassName, placeholder, id, ...props }) {
  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      {label ? (
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
      ) : null}
      <select
        id={id}
        className={cn(
          'h-11 w-full appearance-none rounded-xl border bg-background bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat px-3.5 pr-9 text-sm text-foreground',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
          error ? 'border-destructive/70' : 'border-input',
          className,
        )}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23808d9b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
        {...props}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
      {!error && hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Chip                                                                       */
/* -------------------------------------------------------------------------- */

export function Chip({ active, onClick, children, className, icon: Icon }) {
  const haptic = useHaptics()
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        haptic('select')
        onClick?.()
      }}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95',
        active
          ? 'border-gold-500/60 bg-gold-500/15 text-gold-700 dark:text-gold-300'
          : 'border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground',
        className,
      )}
    >
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
      {children}
    </button>
  )
}

/* -------------------------------------------------------------------------- */
/*  EmptyState                                                                 */
/* -------------------------------------------------------------------------- */

export function EmptyState({ icon: Icon, title, description, action, className, illustration }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {illustration ||
        (Icon ? (
          <div className="relative mb-4">
            <span className="absolute inset-0 animate-pulse-ring rounded-full bg-gold-500/20" aria-hidden />
            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
              <Icon className="h-7 w-7 text-muted-foreground" aria-hidden />
            </span>
          </div>
        ) : null)}
      {title ? <h3 className="text-base font-semibold text-foreground">{title}</h3> : null}
      {description ? <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  StatTile                                                                   */
/* -------------------------------------------------------------------------- */

export function StatTile({ label, value, sub, tone = 'default', className, icon: Icon }) {
  const tones = {
    default: 'text-foreground',
    success: 'text-success',
    destructive: 'text-destructive',
    gold: 'text-gold-600 dark:text-gold-400',
  }
  return (
    <div className={cn('surface p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {Icon ? <Icon className="h-4 w-4 text-muted-foreground" aria-hidden /> : null}
      </div>
      <p className={cn('num mt-1.5 text-lg font-semibold tracking-tight', tones[tone])}>{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Divider / SectionHeader / KeyValue                                         */
/* -------------------------------------------------------------------------- */

export function Divider({ className, label }) {
  if (!label) return <hr className={cn('border-border', className)} />
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <hr className="flex-1 border-border" />
      <span className="text-2xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
      <hr className="flex-1 border-border" />
    </div>
  )
}

export function SectionHeader({ title, description, action, className }) {
  return (
    <div className={cn('mb-3 flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function KeyValue({ label, value, className, mono = false, align = 'start' }) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-4 py-2',
        align === 'center' && 'items-center',
        className,
      )}
    >
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('text-sm font-medium text-foreground', mono && 'num font-mono text-xs')}>{value}</dd>
    </div>
  )
}
