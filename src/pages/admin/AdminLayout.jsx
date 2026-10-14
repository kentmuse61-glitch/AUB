import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Gauge, Landmark, ScrollText, Settings, ShieldCheck, CreditCard, Users, ArrowLeft, LogOut, RefreshCw } from 'lucide-react'
import { PageHeader, PageTransition } from '../../components/layout/PageHeader.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Skeleton } from '../../components/ui/Skeleton.jsx'
import { useAdminConsole } from '../../hooks/useAdmin.js'
import { useAuth } from '../../hooks/useAuth.js'
import { cn } from '../../lib/utils.js'

const TABS = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/customers', label: 'Customers & KYC', icon: Users },
  { to: '/admin/ledger', label: 'Ledger', icon: ScrollText },
  { to: '/admin/credit', label: 'Credit pipeline', icon: Landmark },
  { to: '/admin/cards', label: 'Cards', icon: CreditCard },
  { to: '/admin/security', label: 'Security & audit', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

export default function AdminLayout() {
  const consoleState = useAdminConsole()
  const location = useLocation()
  const navRef = useRef(null)
  useEffect(() => {
    const nav = navRef.current
    const active = nav?.querySelector('[aria-current="page"]')
    if (nav && active) {
      const left = active.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft - nav.clientWidth / 2 + active.clientWidth / 2
      nav.scrollTo({ left: Math.max(0, left), behavior: 'auto' })
    }
  }, [location.pathname])
  const { signOut } = useAuth()
  return (
    <PageTransition className="min-w-0 space-y-5">
      <PageHeader
        title="Admin Console"
        description="Customer verification, financial oversight and system controls. Decisions are recorded in the demo audit history."
        badge={<Badge tone="gold">Administrator</Badge>}
        actions={
          <>
            <NavLink to="/" className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Customer view
            </NavLink>
            <Button size="sm" variant="outline" onClick={() => signOut()}>
              <LogOut className="h-3.5 w-3.5" aria-hidden /> Sign out
            </Button>
          </>
        }
      />
      <div className="rounded-xl border border-gold-500/25 bg-gold-500/5 px-3 py-2 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">Demo staff workspace.</span> Changes persist in this browser only. No real funds, identity verification, loan disbursement or bank-card controls are connected. The public demo account is not private owner access.
      </div>
      <nav ref={navRef} aria-label="Admin sections" className="flex min-w-0 max-w-full gap-1 overflow-x-auto pb-2 [scrollbar-width:thin]">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cn(
            'flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors',
            isActive ? 'bg-navy-800 text-white shadow-soft dark:bg-navy-700' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}>
            <Icon className="h-3.5 w-3.5" aria-hidden />{label}
          </NavLink>
        ))}
      </nav>
      {consoleState.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading administration data">
          <Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : consoleState.isError ? (
        <div className="rounded-2xl border border-destructive/30 bg-card p-5" role="alert">
          <h2 className="font-semibold">Administration data could not be loaded</h2>
          <p className="mt-1 text-sm text-muted-foreground">{consoleState.error.message}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => consoleState.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
          </Button>
        </div>
      ) : consoleState.data ? <Outlet context={consoleState} /> : null}
    </PageTransition>
  )
}
