import { forwardRef } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils.js'
import { useHaptics } from '../../hooks/useHaptics.js'

const VARIANTS = {
  primary:
    'bg-navy-800 text-white hover:bg-navy-700 active:bg-navy-900 dark:bg-gold-500 dark:text-navy-950 dark:hover:bg-gold-400 shadow-soft',
  gold: 'bg-gold-gradient text-navy-900 hover:brightness-105 shadow-gold font-semibold',
  outline: 'border border-border bg-transparent hover:bg-muted text-foreground',
  ghost: 'hover:bg-muted text-foreground',
  subtle: 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
  destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
  success: 'bg-success text-success-foreground hover:brightness-110',
  link: 'text-primary underline-offset-4 hover:underline dark:text-gold-400 px-0 h-auto',
}

const SIZES = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-13 py-3.5 px-6 text-base gap-2 rounded-2xl',
  icon: 'h-10 w-10 rounded-xl',
  'icon-sm': 'h-8 w-8 rounded-lg',
}

/**
 * Primary interactive element. Every press emits a haptic tick and honours
 * `loading` / `disabled` consistently across the app.
 */
export const Button = forwardRef(function Button(
  { className, variant = 'primary', size = 'md', loading = false, disabled, children, haptic = 'tap', onClick, type = 'button', ...props },
  ref,
) {
  const vibrate = useHaptics()
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={(event) => {
        if (disabled || loading) return
        vibrate(haptic)
        onClick?.(event)
      }}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap font-medium transition-all duration-150 select-none',
        'active:scale-[.985] disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
})

export default Button
