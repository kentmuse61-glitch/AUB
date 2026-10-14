import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronsLeft, Sparkles } from 'lucide-react'
import { cn, initials } from '../../lib/utils.js'
import { PRIMARY_NAV, SECONDARY_NAV, UTILITY_NAV, ADMIN_NAV } from './navConfig.js'
import { useUiStore } from '../../store/uiStore.js'
import { Badge } from '../ui/Badge.jsx'
import { isAdmin } from '../../lib/access.js'

function NavItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
          collapsed && 'justify-center px-0',
          isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
        )
      }
      title={collapsed ? item.label : undefined}
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <motion.span
              layoutId="sidebar-active"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-xl bg-secondary"
              aria-hidden
            />
          ) : null}
          {isActive ? (
            <motion.span layoutId="sidebar-rail" className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gold-500" aria-hidden />
          ) : null}
          <Icon className={cn('relative h-[18px] w-[18px] shrink-0', isActive && 'text-gold-500 dark:text-gold-400')} aria-hidden />
          {!collapsed ? <span className="relative truncate">{item.label}</span> : null}
        </>
      )}
    </NavLink>
  )
}

function Group({ title, items, collapsed, onNavigate }) {
  return (
    <nav className="space-y-1" aria-label={title}>
      {!collapsed ? (
        <p className="px-3 pb-1 pt-3 text-2xs font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">{title}</p>
      ) : (
        <div className="mx-auto my-2 h-px w-6 bg-border" aria-hidden />
      )}
      {items.map((item) => (
        <NavItem key={item.to + item.label} item={item} collapsed={collapsed} onNavigate={onNavigate} />
      ))}
    </nav>
  )
}

/** Collapsible desktop/tablet sidebar. */
export function Sidebar({ user, unread = 0, onNavigate, className }) {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggle = useUiStore((s) => s.toggleSidebar)

  return (
    <aside
      className={cn(
        'sticky top-0 z-40 hidden h-dvh shrink-0 flex-col border-r border-border bg-card/60 backdrop-blur-xl transition-[width] duration-300 lg:flex',
        collapsed ? 'w-[76px]' : 'w-[248px]',
        className,
      )}
    >
      {/* Wordmark */}
      <div className={cn('flex h-16 items-center gap-2.5 border-b border-border px-4', collapsed && 'justify-center px-0')}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-gradient shadow-soft">
          <Sparkles className="h-4.5 w-4.5 text-gold-400" aria-hidden />
        </span>
        {!collapsed ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-foreground">
              AUB <span className="text-gold-500">Bank</span>
            </p>
            <p className="truncate text-2xs text-muted-foreground">Executive banking</p>
          </div>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2">
        <Group title="Banking" items={PRIMARY_NAV} collapsed={collapsed} onNavigate={onNavigate} />
        <Group title="Grow & borrow" items={SECONDARY_NAV} collapsed={collapsed} onNavigate={onNavigate} />
        <Group
          title="Account"
          items={UTILITY_NAV.map((item) =>
            item.to === '/notifications' && unread > 0 ? { ...item, badge: unread } : item,
          )}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
        {isAdmin(user) ? (
          <Group title="Administration" items={ADMIN_NAV} collapsed={collapsed} onNavigate={onNavigate} />
        ) : null}
      </div>

      {/* User + collapse */}
      <div className="border-t border-border p-3">
        {!collapsed ? (
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-secondary/50 p-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white"
              style={{ background: `hsl(${user?.avatarHue ?? 209} 60% 40%)` }}
              aria-hidden
            >
              {initials(user?.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">{user?.fullName}</p>
              <Badge tone="gold" size="sm" className="mt-0.5">
                {isAdmin(user) ? 'Administrator' : `KYC Tier ${user?.kycTier ?? 2}`}
              </Badge>
            </div>
          </div>
        ) : null}
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            collapsed && 'justify-center px-0',
          )}
        >
          <ChevronsLeft className={cn('h-4 w-4 transition-transform', collapsed && 'rotate-180')} aria-hidden />
          {!collapsed ? <span>Collapse</span> : null}
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
