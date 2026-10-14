import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cn } from '../../lib/utils.js'
import { MOBILE_NAV, ADMIN_NAV } from './navConfig.js'
import { useLocation } from 'react-router-dom'
import { isAdmin } from '../../lib/access.js'
import { useHaptics } from '../../hooks/useHaptics.js'

/** Five-tab bottom bar for phones. Hidden from `lg` up where the sidebar takes over. */
export function BottomNav({ user }) {
  const location = useLocation()
  const adminMode = isAdmin(user) && location.pathname.startsWith('/admin')
  const items = adminMode ? [ADMIN_NAV[0], { ...ADMIN_NAV[1], label: 'Customers' }, ADMIN_NAV[2], { ...ADMIN_NAV[3], label: 'Credit' }, ADMIN_NAV[6]] : isAdmin(user) ? [...MOBILE_NAV.slice(0, 4), { ...ADMIN_NAV[0], label: 'Admin' }] : MOBILE_NAV
  const haptic = useHaptics()
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/92 px-2 pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1.5 backdrop-blur-xl lg:hidden"
    >
      <ul className="flex items-end justify-between">
        {items.map((item) => {
          const Icon = item.icon
          if (item.primary) {
            return (
              <li key={item.to} className="flex-1">
                <NavLink
                  to={item.to}
                  onClick={() => haptic('press')}
                  aria-label={item.label}
                  className="flex flex-col items-center"
                >
                  <motion.span
                    whileTap={{ scale: 0.9 }}
                    className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-gold-gradient text-navy-900 shadow-gold ring-4 ring-background"
                  >
                    <Icon className="h-6 w-6" aria-hidden />
                  </motion.span>
                  <span className="mt-0.5 text-2xs font-semibold text-foreground">{item.label}</span>
                </NavLink>
              </li>
            )
          }
          return (
            <li key={item.to} className="flex-1">
              <NavLink
                to={item.to}
                end={item.end}
                onClick={() => haptic('select')}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-1 rounded-xl py-1.5 text-2xs font-medium transition-colors',
                    isActive ? 'text-foreground' : 'text-muted-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative">
                      {isActive ? (
                        <motion.span
                          layoutId="mobile-nav-active"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute -inset-2.5 rounded-xl bg-secondary"
                          aria-hidden
                        />
                      ) : null}
                      <Icon className={cn('relative h-5 w-5', isActive && 'text-gold-500 dark:text-gold-400')} aria-hidden />
                    </span>
                    <span className="relative">{item.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export default BottomNav
