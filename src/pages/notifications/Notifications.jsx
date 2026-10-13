import {useMemo, useState} from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion'
import {
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Gift,
  Megaphone,
  Receipt,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'

import PageHeader, { PageTransition } from '../../components/layout/PageHeader.jsx'
import { Button } from '../../components/ui/Button.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { EmptyState } from '../../components/ui/primitives.jsx'
import { useTxStore } from '../../store/txStore.js'
import { useUiStore } from '../../store/uiStore.js'
import { cn, relativeTime } from '../../lib/utils.js'

const CATEGORIES = {
  all: { label: 'All', icon: Bell },
  transaction: { label: 'Transactions', icon: Receipt },
  security: { label: 'Security', icon: ShieldAlert },
  promotion: { label: 'Promotions', icon: Megaphone },
}

const CATEGORY_TONE = {
  transaction: { tone: 'navy', icon: Receipt, ring: 'bg-navy-800/10 text-navy-700 dark:bg-navy-400/15 dark:text-navy-100' },
  security: { tone: 'warning', icon: ShieldAlert, ring: 'bg-warning/12 text-warning' },
  promotion: { tone: 'gold', icon: Gift, ring: 'bg-gold-500/15 text-gold-600 dark:text-gold-300' },
}

export default function Notifications() {
  const notifications = useTxStore((s) => s.notifications)
  const markNotification = useTxStore((s) => s.markNotification)
  const markAllRead = useTxStore((s) => s.markAllRead)
  const dismissNotification = useTxStore((s) => s.dismissNotification)
  const pushPermission = useUiStore((s) => s.pushPermission)
  const setPushPermission = useUiStore((s) => s.setPushPermission)

  const [filter, setFilter] = useState('all')
  const [showUnreadOnly, setShowUnreadOnly] = useState(false)
  const [promptOpen, setPromptOpen] = useState(pushPermission === 'default')

  const rows = useMemo(() => {
    let list = [...notifications]
    if (filter !== 'all') list = list.filter((n) => n.category === filter)
    if (showUnreadOnly) list = list.filter((n) => !n.read)
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  }, [filter, notifications, showUnreadOnly])

  const unread = notifications.filter((n) => !n.read).length
  const counts = useMemo(
    () => ({
      all: notifications.length,
      transaction: notifications.filter((n) => n.category === 'transaction').length,
      security: notifications.filter((n) => n.category === 'security').length,
      promotion: notifications.filter((n) => n.category === 'promotion').length,
    }),
    [notifications],
  )

  const requestPush = async () => {
    if (!('Notification' in window)) {
      toast.error('Not supported', 'This browser cannot deliver push notifications.')
      setPushPermission('denied')
      setPromptOpen(false)
      return
    }
    const result = await Notification.requestPermission()
    setPushPermission(result)
    setPromptOpen(false)
    toast[result === 'granted' ? 'success' : 'warning'](
      result === 'granted' ? 'Push notifications enabled' : 'Push notifications not enabled',
      result === 'granted' ? 'You will be alerted the moment money moves.' : 'You can turn them on later from Profile.',
    )
  }

  return (
    <PageTransition>
      <PageHeader
        title="Notifications"
        description="Every movement on your account, in one inbox."
        back
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowUnreadOnly((v) => !v)}>
              {showUnreadOnly ? <Check className="h-3.5 w-3.5" aria-hidden /> : <BellOff className="h-3.5 w-3.5" aria-hidden />}
              {showUnreadOnly ? 'Showing unread' : 'Unread only'}
            </Button>
            <Button size="sm" variant="outline" onClick={markAllRead} disabled={!unread}>
              Mark all read{unread ? ` (${unread})` : ''}
            </Button>
          </>
        }
      />

      <AnimatePresence>
        {promptOpen ? (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-5 overflow-hidden rounded-2xl border border-gold-500/35 bg-gold-500/8 p-4"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-500/20">
                <Bell className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
              </span>
              <div className="min-w-[220px] flex-1">
                <p className="text-sm font-semibold">Turn on push notifications</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Get an instant alert for every debit, credit, card authorisation and security event.
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setPromptOpen(false)}>
                  Not now
                </Button>
                <Button size="sm" onClick={requestPush}>
                  Enable
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {Object.entries(CATEGORIES).map(([id, meta]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all',
              filter === id
                ? 'border-gold-500/60 bg-gold-500/15 text-gold-700 dark:text-gold-300'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {meta.label}
            <span className="num rounded-full bg-secondary px-1.5 text-2xs">{counts[id]}</span>
          </button>
        ))}
      </div>

      {rows.length ? (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {rows.map((n) => (
              <SwipeableRow
                key={n.id}
                notification={n}
                onOpen={() => markNotification(n.id, true)}
                onDismiss={() => {
                  dismissNotification(n.id)
                  toast.success('Dismissed', n.title)
                }}
              />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <EmptyState
          icon={Bell}
          title="Nothing here yet"
          description={showUnreadOnly ? 'You have no unread notifications.' : 'Alerts about your account activity will show up here.'}
          action={
            <Link to="/">
              <Button variant="outline">Back to dashboard</Button>
            </Link>
          }
        />
      )}

      <p className="mt-6 text-center text-2xs text-muted-foreground">
        Swipe a notification left to dismiss it. Security alerts are never dismissed automatically.
      </p>
    </PageTransition>
  )
}

/**
 * Notification row with swipe-to-dismiss.
 * Drag left past 96px (or tap the trash button on touch-less devices) to remove.
 */
function SwipeableRow({ notification, onOpen, onDismiss }) {
  const x = useMotionValue(0)
  const opacity = useTransform(x, [-160, -80, 0], [0, 0.6, 1])
  const bgOpacity = useTransform(x, [-160, 0], [1, 0])
  const meta = CATEGORY_TONE[notification.category] || CATEGORY_TONE.transaction
  const Icon = meta.icon

  const onDragEnd = (_event, info) => {
    if (info.offset.x < -96 || info.velocity.x < -400) onDismiss()
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -240, transition: { duration: 0.25 } }}
      className="relative overflow-hidden rounded-2xl"
    >
      {/* Delete affordance behind the row */}
      <motion.div
        style={{ opacity: bgOpacity }}
        className="absolute inset-0 flex items-center justify-end bg-destructive/12 px-5"
        aria-hidden
      >
        <Trash2 className="h-5 w-5 text-destructive" />
      </motion.div>

      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.35, right: 0 }}
        onDragEnd={onDragEnd}
        style={{ x, opacity }}
        className="relative"
      >
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            'flex w-full items-start gap-3 border p-4 text-left transition-colors',
            notification.read ? 'border-border bg-card' : 'border-gold-500/25 bg-gold-500/6',
          )}
        >
          <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', meta.ring)}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>

          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className={cn('truncate text-sm', notification.read ? 'font-medium' : 'font-semibold')}>{notification.title}</span>
              {!notification.read ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" aria-label="Unread" /> : null}
              {notification.important ? <Badge tone="warning" size="sm">Important</Badge> : null}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{notification.body}</span>
            <span className="mt-1.5 flex items-center gap-2 text-2xs text-muted-foreground">
              <span>{relativeTime(notification.createdAt)}</span>
              <span aria-hidden>·</span>
              <span className="capitalize">{notification.category}</span>
            </span>
          </span>

          <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </motion.div>
    </motion.li>
  )
}
