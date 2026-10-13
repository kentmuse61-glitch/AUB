import { forwardRef } from 'react'
import { motion } from 'framer-motion'
import { cn } from '../../lib/utils.js'
import { useHaptics } from '../../hooks/useHaptics.js'

/**
 * Controlled tab strip with a sliding indicator.
 * `tabs` → [{ id, label, icon?, badge? }]
 */
export const Tabs = forwardRef(function Tabs({ tabs = [], value, onChange, className, size = 'md', variant = 'pill' }, ref) {
  const haptic = useHaptics()
  return (
    <div
      ref={ref}
      role="tablist"
      aria-orientation="horizontal"
      className={cn(
        'relative flex gap-1 overflow-x-auto no-scrollbar',
        variant === 'pill' && 'rounded-xl bg-secondary/70 p-1',
        variant === 'underline' && 'border-b border-border',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === value
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={`panel-${tab.id}`}
            onClick={() => {
              haptic('select')
              onChange?.(tab.id)
            }}
            className={cn(
              'relative z-10 flex shrink-0 items-center justify-center gap-1.5 font-medium transition-colors',
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
              variant === 'underline' && 'rounded-none',
              'rounded-lg',
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active && variant === 'pill' ? (
              <motion.span
                layoutId={`tab-pill-${tabs.map((t) => t.id).join('')}`}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-lg bg-card shadow-soft dark:bg-navy-700/60"
              />
            ) : null}
            {active && variant === 'underline' ? (
              <motion.span
                layoutId={`tab-line-${tabs.map((t) => t.id).join('')}`}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-x-2 -bottom-px -z-10 h-0.5 rounded-full bg-gold-500"
              />
            ) : null}
            {Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
            {tab.label}
            {tab.badge ? (
              <span className="ml-0.5 rounded-full bg-gold-500/20 px-1.5 text-2xs font-semibold text-gold-700 dark:text-gold-300">
                {tab.badge}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
})

export function TabPanel({ id, active, className, children }) {
  if (!active) return null
  return (
    <div id={`panel-${id}`} role="tabpanel" className={cn('animate-fade-in', className)}>
      {children}
    </div>
  )
}

export default Tabs
