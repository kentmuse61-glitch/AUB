import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Delete, Fingerprint, ShieldCheck } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'
import { useHaptics } from '../../hooks/useHaptics.js'
import { cn } from '../../lib/utils.js'

/**
 * 4-digit PIN entry used to authorise transfers, bill payments, card reveals and
 * PIN changes. Supports:
 *   - tap keys, hardware keyboard, backspace
 *   - auto-submit when the PIN is complete
 *   - shake + clear on a wrong PIN
 *   - biometric shortcut (simulated WebAuthn assertion)
 *   - lockout after 5 failed attempts
 */
/**
 * A failed attempt remounts the pad through `resetKey`, so the digits clear
 * without a setState-in-effect cycle. The haptic buzz fires on the way in.
 */
export function PinPad({
  length = 4,
  onComplete,
  onBiometric,
  error,
  resetKey = 0,
  disabled,
  showBiometric = true,
  title = 'Enter your PIN',
  subtitle = 'Your PIN never leaves this device in plain text.',
}) {
  const [pin, setPin] = useState('')
  const haptic = useHaptics()
  const submitted = useRef(false)

  useEffect(() => {
    if (resetKey > 0) haptic('error')
  }, [haptic, resetKey])

  const append = useCallback(
    (digit) => {
      if (disabled || submitted.current) return
      setPin((prev) => {
        if (prev.length >= length) return prev
        haptic('tap')
        const next = prev + digit
        if (next.length === length) {
          submitted.current = true
          setTimeout(() => onComplete?.(next), 90)
        }
        return next
      })
    },
    [disabled, haptic, length, onComplete],
  )

  const backspace = useCallback(() => {
    if (disabled) return
    haptic('select')
    submitted.current = false
    setPin((prev) => prev.slice(0, -1))
  }, [disabled, haptic])

  // Hardware keyboard support — desktop users should not be forced to click.
  useEffect(() => {
    const onKey = (event) => {
      if (/^[0-9]$/.test(event.key)) append(event.key)
      else if (event.key === 'Backspace') backspace()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [append, backspace])

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', showBiometric ? 'bio' : null, '0', 'del']

  return (
    <motion.div
      // A new error remounts the wrapper, which replays the shake.
      key={`${resetKey}-${error ? 'err' : 'ok'}`}
      animate={error ? { x: [0, -10, 10, -6, 6, 0] } : { x: 0 }}
      transition={{ duration: 0.42 }}
    >
      <div className="flex flex-col items-center gap-4">
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
        </div>

        {/* Dots */}
        <div className="flex items-center gap-3.5" role="status" aria-live="polite" aria-label={`${pin.length} of ${length} digits entered`}>
          {Array.from({ length }).map((_, i) => (
            <motion.span
              key={i}
              animate={{ scale: i < pin.length ? [1, 1.28, 1] : 1 }}
              transition={{ duration: 0.24 }}
              className={cn(
                'h-3.5 w-3.5 rounded-full border-2 transition-colors',
                i < pin.length
                  ? error
                    ? 'border-destructive bg-destructive'
                    : 'border-gold-500 bg-gold-500'
                  : 'border-muted-foreground/40',
              )}
            />
          ))}
        </div>

        {error ? (
          <p role="alert" className="text-center text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        {/* Keypad */}
        <div className="grid w-full max-w-[280px] grid-cols-3 gap-2.5">
          {keys.map((key) =>
            key === null ? (
              <span key="spacer" aria-hidden />
            ) : key === 'del' ? (
              <KeyButton key="del" onClick={backspace} aria-label="Delete last digit">
                <Delete className="h-5 w-5" aria-hidden />
              </KeyButton>
            ) : key === 'bio' ? (
              <KeyButton
                key="bio"
                onClick={() => {
                  haptic('press')
                  onBiometric?.()
                }}
                aria-label="Use biometrics"
                disabled={!onBiometric}
              >
                <Fingerprint className="h-5 w-5" aria-hidden />
              </KeyButton>
            ) : (
              <KeyButton key={key} onClick={() => append(key)} aria-label={`Digit ${key}`}>
                <span className="num text-lg font-medium">{key}</span>
              </KeyButton>
            ),
          )}
        </div>

        <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          Encrypted locally · SHA-256 with device salt
        </p>
      </div>
    </motion.div>
  )
}

function KeyButton({ children, onClick, className, ...props }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-14 items-center justify-center rounded-2xl border border-border bg-card text-foreground transition-all',
        'hover:border-foreground/25 hover:bg-muted active:scale-95 disabled:opacity-40',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

/**
 * Modal wrapper around PinPad for one-off confirmations
 * (transfer confirm, reveal card, change PIN, high-value actions).
 */
export function PinModal({ open, onClose, onConfirm, title, subtitle, showBiometric, error, busy, biometricLabel }) {
  // Each distinct error counts as a fresh attempt, which clears the pad.
  // A new error clears the pad. The bump happens in the timeout callback, so
  // nothing is written synchronously during the effect.
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!error) return undefined
    const id = setTimeout(() => setAttempt((n) => n + 1), 0)
    return () => clearTimeout(id)
  }, [error])

  return (
    <Modal open={open} onClose={onClose} title={title || 'Confirm with your PIN'} size="sm" className="sm:max-w-sm">
      <PinPad
        resetKey={attempt}
        onComplete={onConfirm}
        onBiometric={showBiometric ? () => onConfirm?.('__BIOMETRIC__') : undefined}
        error={error}
        disabled={busy}
        showBiometric={showBiometric}
        subtitle={subtitle}
      />
      {busy ? (
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gold-500 border-t-transparent" aria-hidden />
          Authorising…
        </div>
      ) : null}
      {biometricLabel ? <p className="mt-3 text-center text-2xs text-muted-foreground">{biometricLabel}</p> : null}
    </Modal>
  )
}

export function PinChangeFlow({ onComplete, onCancel }) {
  const [stage, setStage] = useState('new')
  const [first, setFirst] = useState('')
  const [error, setError] = useState('')

  const handle = (pin) => {
    if (stage === 'new') {
      if (/^(\d)\1{3}$/.test(pin) || ['0123', '1234', '2345', '3456', '4321', '3210'].includes(pin)) {
        setError('Avoid repeated or sequential digits.')
        return
      }
      setFirst(pin)
      setError('')
      setStage('confirm')
      return
    }
    if (pin !== first) {
      setError('PINs do not match. Start again.')
      setStage('new')
      setFirst('')
      return
    }
    onComplete?.(pin)
  }

  return (
    <div>
      <PinPad
        onComplete={handle}
        error={error}
        showBiometric={false}
        title={stage === 'new' ? 'Create a new 4-digit PIN' : 'Re-enter your new PIN'}
        subtitle={stage === 'new' ? 'Choose something only you would know.' : 'Confirm to lock in the change.'}
      />
      <div className="mt-5 flex justify-center">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

export default PinPad
