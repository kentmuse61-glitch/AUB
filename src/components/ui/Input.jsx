import { forwardRef, useId, useState } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { cn } from '../../lib/utils.js'

const base =
  'w-full rounded-xl border bg-background px-3.5 text-sm text-foreground transition-colors placeholder:text-muted-foreground/70 ' +
  'disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60'

/** Text / email / tel / date field with label, hint and inline error. */
export const Input = forwardRef(function Input(
  { className, label, error, hint, icon: Icon, rightSlot, type = 'text', id, containerClassName, ...props },
  ref,
) {
  const autoId = useId()
  const fieldId = id || autoId
  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      {label ? (
        <label htmlFor={fieldId} className="text-sm font-medium text-foreground">
          {label}
        </label>
      ) : null}
      <div className="relative">
        {Icon ? <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden /> : null}
        <input
          ref={ref}
          id={fieldId}
          type={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          className={cn(
            base,
            'h-11',
            Icon && 'pl-9',
            rightSlot && 'pr-10',
            error ? 'border-destructive/70 focus-visible:ring-destructive/40' : 'border-input',
            className,
          )}
          {...props}
        />
        {rightSlot ? <div className="absolute right-2 top-1/2 -translate-y-1/2">{rightSlot}</div> : null}
      </div>
      {error ? (
        <p id={`${fieldId}-error`} role="alert" className="flex items-center gap-1 text-xs font-medium text-destructive">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
})

/** Password / PIN field with a reveal toggle. */
export const PasswordInput = forwardRef(function PasswordInput({ className, label, error, hint, ...props }, ref) {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      ref={ref}
      type={visible ? 'text' : 'password'}
      label={label}
      error={error}
      hint={hint}
      className={className}
      rightSlot={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide value' : 'Show value'}
          className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      }
      {...props}
    />
  )
})

export function Label({ className, htmlFor, children, ...props }) {
  return (
    <label htmlFor={htmlFor} className={cn('text-sm font-medium text-foreground', className)} {...props}>
      {children}
    </label>
  )
}

export default Input
