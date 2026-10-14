import { ApiError, isOffline } from './api.js'
import { useAuthStore } from '../store/authStore.js'
import { useBankStore } from '../store/bankStore.js'
import { useAdminStore } from '../store/adminStore.js'
import { effectiveCustomer, effectiveCard, isAdmin } from '../lib/access.js'
import { sleep } from '../lib/utils.js'

/**
 * Staff mock API. Every read/write checks an active administrator session.
 * TODO: replace with real API — this runs in the browser and is NOT a security
 * boundary. Real access needs server RBAC, MFA and private staff credentials.
 */
export function assertAdminSession() {
  const session = useAuthStore.getState()
  if (session.status !== 'authenticated' || !session.accessToken) {
    throw new ApiError('Sign in to continue.', { code: 'NO_SESSION', status: 401 })
  }
  if (!isAdmin(session.user)) {
    throw new ApiError('Administrator access required.', { code: 'FORBIDDEN', status: 403 })
  }
  return session.user
}

async function staffRequest() {
  assertAdminSession()
  await sleep(160)
  if (isOffline()) throw new ApiError('Reconnect before making a staff request.', { code: 'OFFLINE', status: 0 })
  return assertAdminSession() // the session may have locked during the request
}

export async function fetchAdminSnapshot() {
  await staffRequest()
  const bank = useBankStore.getState()
  const ops = useAdminStore.getState()
  const customers = bank.customers.filter((u) => u.id !== 'u-admin').map(effectiveCustomer)
  const names = Object.fromEntries(bank.customers.map((u) => [u.id, u.fullName]))
  const ledger = Object.entries(bank.ledgers).flatMap(([userId, rows]) => rows.map((t) => ({
    ...t, userId, customer: names[userId] || userId, flag: ops.ledgerFlags[t.id] || null,
  }))).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  const cards = bank.cards.map((raw) => {
    // Never send CVV, PAN or private virtual-card material to staff views.
    const { pan, cvv: _cvv, number, ...card } = effectiveCard(raw)
    return { ...card, last4: raw.last4 || (pan || number || '').slice(-4), customer: names[raw.userId] || raw.holder || 'Cardholder' }
  })
  const applications = bank.applications.map((a) => ({
    ...a,
    customer: names[a.userId] || a.userId,
    decision: ops.creditDecisions[a.id] || null,
    status: ops.creditDecisions[a.id]?.decision || a.status,
  })).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
  return {
    customers, accounts: bank.accounts.filter((a) => a.userId !== 'u-admin'),
    ledger, cards, applications, securityEvents: bank.securityEvents,
    audit: ops.audit, settings: ops.settings,
  }
}

const reasonFor = (payload) => {
  const reason = String(payload.reason || '').trim()
  if (reason.length < 5 || reason.length > 500) {
    throw new ApiError('Enter a reason of 5–500 characters.', { code: 'REASON_REQUIRED', status: 422 })
  }
  return reason
}
const required = (record, what) => {
  if (!record) throw new ApiError(`${what} was not found. Refresh and try again.`, { code: 'NOT_FOUND', status: 404 })
  return record
}

/** An action and its timestamped audit entry are committed together. */
export async function runAdminAction({ type, payload = {} }) {
  const actor = await staffRequest()
  const bank = useBankStore.getState()
  const ops = useAdminStore.getState()
  const at = new Date().toISOString()
  const event = {
    id: `au-${crypto.randomUUID()}`, at, actor: actor.id, actorName: actor.fullName,
    action: type, target: '', meta: {},
  }
  let patch = {}
  let message = 'Action recorded'

  if (type === 'kyc.approved' || type === 'kyc.rejected') {
    const user = required(bank.customers.find((u) => u.id === payload.userId && u.id !== actor.id), 'Customer')
    if (!(user.pendingTier || user.kycStatus === 'pending') || ops.kycDecisions[user.id]) {
      throw new ApiError('This KYC request already has a decision.', { code: 'CONFLICT', status: 409 })
    }
    const decision = type === 'kyc.approved' ? 'approved' : 'rejected'
    const tier = user.pendingTier || user.kycTier || 1
    const reason = decision === 'rejected' ? reasonFor(payload) : 'Demo identity reviewed'
    patch = { kycDecisions: { ...ops.kycDecisions, [user.id]: { decision, tier, reason, at } } }
    event.target = user.fullName
    event.meta = { userId: user.id, tier, reason }
    message = decision === 'approved' ? `${user.fullName} verified for Tier ${tier}` : 'KYC request rejected'
  } else if (type === 'customer.suspended' || type === 'customer.restored') {
    const user = required(bank.customers.find((u) => u.id === payload.userId && u.id !== actor.id), 'Customer')
    const status = type === 'customer.suspended' ? 'suspended' : 'active'
    const reason = status === 'suspended' ? reasonFor(payload) : 'Access restored by staff'
    patch = { customerStatus: { ...ops.customerStatus, [user.id]: { status, reason, at } } }
    event.target = user.fullName
    event.meta = { userId: user.id, reason }
    message = `${user.fullName} ${status === 'suspended' ? 'suspended' : 'restored'}`
  } else if (type === 'credit.approved' || type === 'credit.declined') {
    const application = required(bank.applications.find((a) => a.id === payload.applicationId), 'Application')
    if (!['pending', 'review', 'under-review'].includes(application.status) || ops.creditDecisions[application.id]) {
      throw new ApiError('This application already has a decision.', { code: 'CONFLICT', status: 409 })
    }
    const decision = type === 'credit.approved' ? 'approved' : 'declined'
    const reason = decision === 'declined' ? reasonFor(payload) : 'Reviewed against demo credit policy'
    patch = { creditDecisions: { ...ops.creditDecisions, [application.id]: { decision, reason, at } } }
    event.target = `${application.product} — ${bank.customers.find((u) => u.id === application.userId)?.fullName || application.userId}`
    event.meta = { applicationId: application.id, amount: application.amount, reason }
    message = `Application ${decision} — no real loan is disbursed`
  } else if (['card.frozen', 'card.active', 'card.cancelled'].includes(type)) {
    const card = required(bank.cards.find((c) => c.id === payload.cardId), 'Card')
    const status = type.split('.')[1]
    if (effectiveCard(card).status === 'cancelled') {
      throw new ApiError('A cancelled card cannot be reactivated.', { code: 'CONFLICT', status: 409 })
    }
    const reason = status === 'cancelled' ? reasonFor(payload) : status === 'frozen' ? 'Staff safety hold' : 'Staff hold removed'
    patch = { cardActions: { ...ops.cardActions, [card.id]: { status, reason, at } } }
    event.target = `Card ••${card.last4 || (card.pan || '').slice(-4)}`
    event.meta = { cardId: card.id, userId: card.userId, reason }
    message = `${event.target} ${status === 'active' ? 'unfrozen' : status}`
  } else if (type === 'ledger.flagged' || type === 'ledger.resolved') {
    const transaction = required(Object.values(bank.ledgers).flat().find((t) => t.id === payload.transactionId), 'Transaction')
    const status = type === 'ledger.flagged' ? 'flagged' : 'resolved'
    const reason = reasonFor(payload)
    patch = { ledgerFlags: { ...ops.ledgerFlags, [transaction.id]: { status, reason, at, actor: actor.id } } }
    event.target = transaction.reference || transaction.id
    event.meta = { transactionId: transaction.id, reason }
    message = `Transaction ${status}; the posted amount is unchanged`
  } else if (type === 'settings.saved') {
    const settings = {
      announcement: String(payload.announcement || '').trim().slice(0, 240),
      maintenance: Boolean(payload.maintenance),
      idleMinutes: Number(payload.idleMinutes),
      otpSeconds: Number(payload.otpSeconds),
      resendSeconds: Number(payload.resendSeconds),
    }
    if (!Number.isInteger(settings.idleMinutes) || settings.idleMinutes < 1 || settings.idleMinutes > 15
      || !Number.isInteger(settings.otpSeconds) || settings.otpSeconds < 60 || settings.otpSeconds > 300
      || !Number.isInteger(settings.resendSeconds) || settings.resendSeconds < 30 || settings.resendSeconds > 120) {
      throw new ApiError('Idle: 1–15 minutes. OTP: 60–300 seconds. Resend: 30–120 seconds.', { code: 'INVALID_POLICY', status: 422 })
    }
    patch = { settings }
    event.target = 'Demo system policy'
    event.meta = { before: ops.settings, after: settings }
    message = 'Policy saved for this browser’s demo sessions'
  } else if (['ledger.viewed', 'customer.viewed', 'card.viewed', 'ledger.export', 'audit.export'].includes(type)) {
    event.target = String(payload.target || 'Staff review').slice(0, 160)
    event.meta = { rows: payload.rows || undefined }
  } else {
    throw new ApiError('Unknown staff action.', { code: 'BAD_REQUEST', status: 400 })
  }

  // If the session changed while the form was open, do not commit the decision.
  assertAdminSession()
  ops.commit(patch, event)
  return { message, event }
}
