import { useBankStore } from '../store/bankStore.js'
import { useAdminStore } from '../store/adminStore.js'

/** UI-only demo roles; production authorization MUST be enforced on a server. */
export function isAdmin(user) {
  return user?.id === 'u-admin' && user?.role === 'admin'
}

export function effectiveCustomer(user) {
  if (!user) return null
  const profile = useBankStore.getState().customers.find((u) => u.id === user.id) || user
  const ops = useAdminStore.getState()
  const kyc = ops.kycDecisions[user.id]
  const status = ops.customerStatus[user.id]?.status || profile.status || 'active'
  const result = { ...profile, role: profile.id === 'u-admin' ? 'admin' : 'customer', status }
  if (kyc?.decision === 'approved') {
    result.kycTier = kyc.tier
    result.kycStatus = 'verified'
    result.pendingTier = null
  } else if (kyc?.decision === 'rejected') {
    result.pendingTier = null
    if (profile.kycStatus === 'pending') result.kycStatus = 'rejected'
  }
  return result
}

export function effectiveCard(card) {
  const action = useAdminStore.getState().cardActions[card.id]
  const status = action?.status || (card.frozen ? 'frozen' : card.status || 'active')
  return { ...card, status, frozen: status === 'frozen' || status === 'cancelled', adminControlled: Boolean(action && status !== 'active') }
}
