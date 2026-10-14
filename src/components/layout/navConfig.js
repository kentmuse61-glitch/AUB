import {
  Activity,
  ArrowLeftRight,
  BadgeDollarSign,
  CreditCard,
  HandCoins,
  LayoutDashboard,
  Landmark,
  LineChart,
  PiggyBank,
  Receipt,
  ScrollText,
  Settings,
  Gauge,
  Users,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react'

/** Desktop / tablet sidebar navigation. */
export const PRIMARY_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/accounts', label: 'Accounts', icon: Wallet },
  { to: '/transfer', label: 'Transfer', icon: ArrowLeftRight },
  { to: '/transactions', label: 'Transactions', icon: Receipt },
  { to: '/cards', label: 'Cards', icon: CreditCard },
]

export const SECONDARY_NAV = [
  { to: '/loans', label: 'Loans', icon: BadgeDollarSign },
  { to: '/mortgage', label: 'Mortgage', icon: Landmark },
  { to: '/invest', label: 'Invest', icon: LineChart },
  { to: '/bills', label: 'Bills & Airtime', icon: HandCoins },
]

export const UTILITY_NAV = [
  { to: '/security', label: 'Security Centre', icon: ShieldCheck },
  { to: '/notifications', label: 'Notifications', icon: Activity },
  { to: '/profile', label: 'Profile', icon: User },
]

/** Administration console — rendered only for role: admin. */
export const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/customers', label: 'Customers & KYC', icon: Users },
  { to: '/admin/ledger', label: 'Ledger', icon: ScrollText },
  { to: '/admin/credit', label: 'Credit pipeline', icon: Landmark },
  { to: '/admin/cards', label: 'Card controls', icon: CreditCard },
  { to: '/admin/security', label: 'Security & audit', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

export const ALL_NAV = [...PRIMARY_NAV, ...SECONDARY_NAV, ...UTILITY_NAV]

/** Five-tab mobile bar — the highest-frequency journeys only. */
export const MOBILE_NAV = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/accounts', label: 'Accounts', icon: Wallet },
  { to: '/transfer', label: 'Pay', icon: ArrowLeftRight, primary: true },
  { to: '/cards', label: 'Cards', icon: CreditCard },
  { to: '/profile', label: 'More', icon: User },
]

/** Quick-action tiles on the dashboard. */
export const QUICK_ACTIONS = [
  { to: '/transfer', label: 'Transfer to AUB', icon: PiggyBank, tone: 'text-navy-700 dark:text-gold-400' },
  { to: '/transfer?mode=other', label: 'Other bank', icon: Landmark, tone: 'text-navy-700 dark:text-gold-400' },
  { to: '/airtime', label: 'Buy airtime', icon: HandCoins, tone: 'text-navy-700 dark:text-gold-400' },
  { to: '/bills', label: 'Pay a bill', icon: Receipt, tone: 'text-navy-700 dark:text-gold-400' },
  { to: '/loans', label: 'Apply for a loan', icon: BadgeDollarSign, tone: 'text-navy-700 dark:text-gold-400' },
  { to: '/cards?action=new', label: 'New virtual card', icon: CreditCard, tone: 'text-navy-700 dark:text-gold-400' },
]
