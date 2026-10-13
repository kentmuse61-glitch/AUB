import {
  ArrowLeftRight,
  BadgePercent,
  Car,
  HeartPulse,
  Landmark,
  Receipt,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react'

/**
 * Category → icon / label maps.
 * Kept out of the component file so Fast Refresh can hot-swap TransactionRow
 * without reloading the module graph.
 */
export const CATEGORY_ICON = {
  transfer: ArrowLeftRight,
  airtime: Smartphone,
  bills: Receipt,
  income: TrendingUp,
  shopping: ShoppingBag,
  food: UtensilsCrossed,
  transport: Car,
  health: HeartPulse,
  loans: Landmark,
  fees: BadgePercent,
}

export const CATEGORY_LABEL = {
  transfer: 'Transfer',
  airtime: 'Airtime',
  bills: 'Bills',
  income: 'Income',
  shopping: 'Shopping',
  food: 'Food & Drink',
  transport: 'Transport',
  health: 'Health',
  loans: 'Loans',
  fees: 'Fees',
}
