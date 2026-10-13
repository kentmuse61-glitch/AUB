import { cn, initials, avatarGradient } from '../../lib/utils.js'

const SIZES = {
  xs: 'h-7 w-7 text-2xs',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
}

/**
 * Initials avatar with a deterministic gradient per identity, or an icon child
 * when the row represents a merchant/category rather than a person.
 */
export function Avatar({ name = '', size = 'md', icon: Icon, className, seed, ring = false }) {
  const key = seed || name || 'aub'
  return (
    <span
      aria-hidden
      style={Icon ? undefined : { backgroundImage: avatarGradient(key) }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        Icon && 'bg-secondary text-secondary-foreground',
        ring && 'ring-2 ring-card ring-offset-2 ring-offset-background',
        SIZES[size],
        className,
      )}
    >
      {Icon ? <Icon className={size === 'lg' || size === 'xl' ? 'h-6 w-6' : 'h-4 w-4'} /> : initials(name) || 'A'}
    </span>
  )
}

export default Avatar
