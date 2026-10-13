import { useState } from 'react'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Lock, Snowflake, Wifi } from 'lucide-react'
import { cn, formatCardNumber, maskCardNumber } from '../../lib/utils.js'
import { deterministicPan, generateCvv, seededRandom } from '../../lib/crypto.js'
import { CARD_PROFILES } from '../../lib/constants.js'

/**
 * Physical-looking card with a 3D flip.
 * The PAN is derived deterministically from the card id so a given card always
 * shows the same number — it is never a real, issuer-assigned PAN.
 */
export function CreditCardVisual({
  card,
  flipped = false,
  onFlip,
  revealed = false,
  onToggleReveal,
  className,
  compact = false,
  selectable = false,
  selected = false,
  onClick,
}) {
  const [localFlipped, setLocalFlipped] = useState(false)
  const isFlipped = onFlip ? flipped : localFlipped
  const toggle = () => (onFlip ? onFlip(!flipped) : setLocalFlipped((f) => !f))

  const profile = CARD_PROFILES.find((p) => p.id === card?.profileId) || CARD_PROFILES[3]
  const seed = seededRandom(
    String(card?.id || 'aub').split('').reduce((a, c) => a + c.charCodeAt(0), 0) || 7,
  )
  const fullPan = card?.pan || deterministicPan(String(card?.id || 'aub-card'), card?.network || 'Visa')
  const cvv = card?.cvv || generateCvv(seed)
  const holder = card?.holder || 'AUB CARDHOLDER'
  const expiry = card?.expiry || '12/29'
  const frozen = Boolean(card?.frozen)

  return (
    <div
      className={cn('group/card [perspective:1600px]', compact ? 'w-full max-w-[300px]' : 'w-full max-w-[400px]', className)}
      style={selectable ? undefined : { cursor: onFlip || onClick ? 'pointer' : 'default' }}
    >
      <motion.button
        type="button"
        onClick={() => {
          if (onClick) onClick()
          else toggle()
        }}
        aria-label={selectable ? `Select ${profile.name}` : 'Flip card'}
        animate={{ rotateY: isFlipped ? 180 : 0, rotateZ: selected ? 0 : 0 }}
        transition={{ type: 'spring', stiffness: 190, damping: 24 }}
        style={{ transformStyle: 'preserve-3d' }}
        className={cn(
          'relative aspect-[1.586] w-full text-left [transform-style:preserve-3d]',
          selectable && 'rounded-3xl outline-offset-4',
          selected && 'ring-2 ring-gold-500',
        )}
      >
        {/* ---------------- FRONT ---------------- */}
        <div
          className={cn(
            'grain absolute inset-0 overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lift [backface-visibility:hidden]',
            profile.color,
          )}
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-gold-500/20 blur-3xl" aria-hidden />

          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-white/70">AUB Flash</p>
                <p className="mt-0.5 text-sm font-semibold tracking-wide">{profile.name}</p>
              </div>
              <div className="flex items-center gap-2">
                {frozen ? (
                  <span className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-2xs font-medium backdrop-blur">
                    <Snowflake className="h-3 w-3" aria-hidden /> Frozen
                  </span>
                ) : null}
                {card?.type === 'virtual' ? (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-2xs font-medium backdrop-blur">Virtual</span>
                ) : null}
                <NetworkMark network={card?.network || profile.network} />
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center gap-2">
                {/* Chip */}
                <span
                  className="h-7 w-9 rounded-md bg-gradient-to-br from-yellow-200/90 via-yellow-400/70 to-yellow-600/80 shadow-inner"
                  aria-hidden
                />
                {card?.controls?.contactless !== false ? <Wifi className="h-4 w-4 rotate-90 text-white/70" aria-hidden /> : null}
              </div>

              <p className="num text-[19px] font-medium tracking-[0.16em] text-white sm:text-xl">
                {revealed ? formatCardNumber(fullPan) : maskCardNumber(fullPan)}
              </p>

              <div className="mt-3.5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-[0.2em] text-white/55">Card holder</p>
                  <p className="truncate text-xs font-medium uppercase tracking-wide">{holder}</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.2em] text-white/55">Expires</p>
                  <p className="num text-xs font-medium">{expiry}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ---------------- BACK ---------------- */}
        <div
          className={cn(
            'absolute inset-0 overflow-hidden rounded-3xl bg-gradient-to-br shadow-lift [backface-visibility:hidden] [transform:rotateY(180deg)]',
            profile.color,
          )}
        >
          <div className="mt-5 h-11 w-full bg-black/70" aria-hidden />
          <div className="px-5 pt-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 flex-1 items-center rounded-md bg-white/85 px-3">
                <span className="num text-sm font-semibold tracking-[0.2em] text-navy-900">
                  {revealed ? cvv : '•••'}
                </span>
              </div>
              <span className="text-2xs uppercase tracking-widest text-white/60">CVV</span>
            </div>
            <p className="mt-4 text-[10px] leading-relaxed text-white/60">
              This card is issued by AUB Flash Bank under licence. Use of this card is subject to the cardholder agreement.
              Report loss or theft immediately on {`+233 30 200 1440`}.
            </p>
            <div className="mt-3 flex items-center justify-between">
              <span className="num text-[10px] tracking-[0.2em] text-white/50">{maskCardNumber(fullPan)}</span>
              <NetworkMark network={card?.network || profile.network} small />
            </div>
          </div>
        </div>
      </motion.button>

      {onToggleReveal ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleReveal}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
            {revealed ? 'Hide details' : 'Reveal details'}
          </button>
          <button
            type="button"
            onClick={toggle}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden />
            {isFlipped ? 'Show front' : 'Show back'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function NetworkMark({ network = 'Visa', small = false }) {
  const size = small ? 'text-sm' : 'text-lg'
  if (network === 'Mastercard') {
    return (
      <span className="flex items-center -space-x-2" aria-label="Mastercard">
        <span className="h-5 w-5 rounded-full bg-[#EB001B]/90" aria-hidden />
        <span className="h-5 w-5 rounded-full bg-[#F79E1B]/90 mix-blend-screen" aria-hidden />
      </span>
    )
  }
  if (network === 'American Express') {
    return <span className={cn('font-bold italic tracking-tight text-white/90', size)}>AMEX</span>
  }
  return <span className={cn('font-bold italic tracking-tight text-white/90', size)}>VISA</span>
}

export default CreditCardVisual
