import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Menu, Moon, QrCode, Search, Sparkles, Sun, X } from 'lucide-react'
import {cn} from '../../lib/utils.js'
import { useUiStore } from '../../store/uiStore.js'
import { Button } from '../ui/Button.jsx'
import Avatar from '../ui/Avatar.jsx'
import { QrModal } from '../modals/QuickModals.jsx'
import { isAdmin } from '../../lib/access.js'
import { Badge } from '../ui/Badge.jsx'

/** Sticky header: wordmark, global search, notifications, theme, avatar. */
export function Topbar({ user, unread = 0, onOpenMenu, account, onSearch, className }) {
  const navigate = useNavigate()
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)

  const submitSearch = (event) => {
    event.preventDefault()
    if (!query.trim()) return
    onSearch?.(query)
    navigate(`${isAdmin(user) ? '/admin/ledger' : '/transactions'}?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:px-6',
        className,
      )}
    >
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open navigation"
        className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>

      {/* Mobile wordmark */}
      <Link to="/" className="flex items-center gap-2 lg:hidden">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-gradient">
          <Sparkles className="h-4 w-4 text-gold-400" aria-hidden />
        </span>
        <span className="whitespace-nowrap text-sm font-bold tracking-tight">
          AUB <span className="text-gold-500">Bank</span>
        </span>
      </Link>

      {/* Search */}
      <div className="ml-auto hidden flex-1 justify-center md:flex lg:ml-6">
        <form onSubmit={submitSearch} role="search" className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transactions, people, references…"
            aria-label="Search transactions"
            className="h-10 w-full rounded-xl border border-input bg-card pl-10 pr-4 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </form>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:ml-0">
        <button
          type="button"
          onClick={() => setSearchOpen((v) => !v)}
          aria-label="Search"
          className="rounded-xl p-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
        >
          {searchOpen ? <X className="h-5 w-5" aria-hidden /> : <Search className="h-5 w-5" aria-hidden />}
        </button>

        {/* The QR shortcut lives on the dashboard at phone widths: five icon
            buttons plus the wordmark do not fit in 390px. */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setQrOpen(true)}
          aria-label="Show my payment QR code"
          className="hidden md:inline-flex"
        >
          <QrCode className="h-5 w-5" aria-hidden />
        </Button>

        <Link
          to="/notifications"
          aria-label={`Notifications, ${unread} unread`}
          className={cn("relative rounded-xl p-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", isAdmin(user) && "hidden sm:block")}
        >
          <Bell className="h-5 w-5" aria-hidden />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-500 px-1 text-[10px] font-bold text-navy-900">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.18 }}
              className="flex"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
            </motion.span>
          </AnimatePresence>
        </Button>

        <Link
          to="/profile"
          className="ml-1 flex items-center gap-2 rounded-xl p-1 pr-2 transition-colors hover:bg-muted"
          aria-label="Open profile"
        >
          <Avatar name={user?.fullName} size="sm" />
          <span className="hidden text-sm font-medium lg:block">{user?.fullName?.split(' ')[0]}</span>
          {isAdmin(user) ? <Badge tone="gold" size="sm" className="hidden sm:inline-flex">Admin</Badge> : null}
        </Link>
      </div>

      {/* Mobile search drawer */}
      <AnimatePresence>
        {searchOpen ? (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={submitSearch}
            className="absolute inset-x-0 top-16 border-b border-border bg-background px-4 py-3 shadow-soft md:hidden"
          >
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search transactions…"
              aria-label="Search transactions"
              className="h-11 w-full rounded-xl border border-input bg-card px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          </motion.form>
        ) : null}
      </AnimatePresence>

      <QrModal open={qrOpen} onClose={() => setQrOpen(false)} user={user} account={account} />
    </header>
  )
}

export default Topbar
