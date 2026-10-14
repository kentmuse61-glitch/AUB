/**
 * Mock API layer for AUB.
 *
 * Every function returns a Promise and simulates realistic network latency,
 * occasional failures and rate limiting. Swap the bodies for `fetch()` calls when
 * the real gateway is ready — the call signatures are already shaped like a REST API.
 *
 * TODO: replace with real API — search this file for `TODO: real API`.
 */
import {seedUsers, seedLoans, seedMortgages, seedGoals, seedInvestments, seedNotifications, seedSecurityEvents, seedDevices, identityDirectory, fxRates} from './mockData.js'
import { LOAN_PRODUCTS, MORTGAGE_PRODUCTS, CARD_PROFILES, ACCESS_TOKEN_TTL_MS, REFRESH_TOKEN_TTL_MS, KYC_TIERS } from '../lib/constants.js'
import {
  randomHex,
  generateAccountNumber,
  generatePan,
  generateExpiry,
  generateCvv,
  generateReference,
  generateToken,
  hashPin,
  seededRandom,
  signToken,
  verifyToken,
  decodeToken,
} from '../lib/crypto.js'
import { sleep } from '../lib/utils.js'
import { isGhanaCard, luhnValid, normalizePhone } from '../lib/validate.js'
import { useBankStore } from '../store/bankStore.js'
import { useAdminStore } from '../store/adminStore.js'
import { useAuthStore } from '../store/authStore.js'
import { effectiveCustomer, effectiveCard, isAdmin } from '../lib/access.js'

/* -------------------------------------------------------------------------- */
/*  Infrastructure                                                             */
/* -------------------------------------------------------------------------- */

export class ApiError extends Error {
  constructor(message, { code = 'BAD_REQUEST', status = 400, retryable = false } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.retryable = retryable
  }
}

/** Global offline switch — wired to the Offline banner and the network listener. */
let offline = false
export const setOffline = (value) => {
  offline = Boolean(value)
}
export const isOffline = () => offline

const LATENCY = { fast: [180, 420], medium: [450, 950], slow: [1100, 2000] }

async function respond(payload, { speed = 'fast', failRate = 0 } = {}) {
  const [min, max] = LATENCY[speed]
  await sleep(min + Math.random() * (max - min))
  if (offline) throw new ApiError('You appear to be offline. Check your connection and try again.', { code: 'OFFLINE', status: 0, retryable: true })
  if (failRate && Math.random() < failRate) {
    throw new ApiError('The switch did not respond. No funds were moved.', { code: 'GATEWAY_TIMEOUT', status: 504, retryable: true })
  }
  return payload
}

/** Demo policy guard. Production MUST enforce these rules on the backend. */
export function assertFinancialAccess() {
  const session = useAuthStore.getState()
  if (session.status !== 'authenticated' || !session.accessToken) throw new ApiError('Unlock your session before continuing.', { code: 'NO_SESSION', status: 401 })
  if (effectiveCustomer(session.user)?.status === 'suspended') throw new ApiError('This demo account is suspended.', { code: 'SUSPENDED', status: 403 })
  if (useAdminStore.getState().settings.maintenance && !isAdmin(session.user)) throw new ApiError('Demo maintenance is active. Please try again after the administrator ends maintenance.', { code: 'MAINTENANCE', status: 503 })
}

/** Simple in-memory rate limiter: max `limit` calls per `windowMs` per key. */
const buckets = new Map()
function rateLimit(key, limit, windowMs) {
  const now = Date.now()
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs)
  if (hits.length >= limit) {
    throw new ApiError('Too many attempts. Please wait a moment and try again.', { code: 'RATE_LIMITED', status: 429, retryable: true })
  }
  hits.push(now)
  buckets.set(key, hits)
}

/* -------------------------------------------------------------------------- */
/*  Auth                                                                       */
/* -------------------------------------------------------------------------- */

/** Demo PIN for every seeded identity so the app is explorable immediately. */
export const DEMO_PIN = '2580'

const otpStore = new Map()
let pinAttempts = new Map()

function issueTokens(user, extra = {}) {
  return {
    accessToken: generateToken(24),
    refreshToken: generateToken(32),
    issuedAt: Date.now(),
    accessExpiresAt: Date.now() + ACCESS_TOKEN_TTL_MS,
    refreshExpiresAt: Date.now() + REFRESH_TOKEN_TTL_MS,
    tokenType: 'Bearer',
    subject: user.id,
    scope: 'accounts:read transfers:write cards:read bills:write',
    ...extra,
  }
}

/**
 * Ghana Card identity verification.
 *
 * Two modes, chosen by whether the card exists in the mock directory:
 *
 *  - Seeded identities (the three demo profiles) are matched exactly against
 *    name and date of birth, so a reviewer can watch a real mismatch error.
 *  - Any *other* well-formed card is accepted as a demo identity. Without this
 *    a stranger testing the app could never get past step one, because the
 *    directory only ever contained the seeded cards.
 *
 * A real integration must not do the second thing: it has to call the NIA
 * gateway and fail closed. The `demoIdentity` flag exists so the UI can be
 * honest about which path was taken, and so this fallback is trivial to find
 * and delete.
 *
 * TODO: real API — POST /v1/kyc/verify against the NIA gateway.
 */
export async function verifyIdentity({ ghanaCard, fullName, dob }) {
  const card = String(ghanaCard).trim().toUpperCase()
  const record = identityDirectory[card]

  if (record) {
    const nameMatch = record.fullName.toLowerCase() === String(fullName).trim().toLowerCase()
    const dobMatch = new Date(record.dob).getTime() === new Date(dob).getTime()
    if (!nameMatch || !dobMatch) {
      throw new ApiError('The name or date of birth does not match the Ghana Card record.', { code: 'KYC_MISMATCH', status: 422 })
    }
    return respond({ verified: true, photoId: record.photoId, tier: 2, demoIdentity: false }, { speed: 'slow' })
  }

  // Demo fallback: format and plausibility only, no registry behind it.
  if (!isGhanaCard(card)) {
    throw new ApiError('No Ghana Card record matched those details. Check the number and try again.', { code: 'KYC_NOT_FOUND', status: 404 })
  }
  if (!String(fullName || '').trim() || String(fullName).trim().length < 3) {
    throw new ApiError('Enter your full name exactly as it appears on your Ghana Card.', { code: 'KYC_MISMATCH', status: 422 })
  }
  const dobTime = new Date(dob).getTime()
  const age = (Date.now() - dobTime) / (365.25 * 24 * 3600 * 1000)
  if (!Number.isFinite(dobTime) || age < 18 || age > 100) {
    throw new ApiError('You must be at least 18 to open an account.', { code: 'KYC_UNDERAGE', status: 422 })
  }

  return respond(
    { verified: true, photoId: `NCIA-${card.slice(4, 13)}`, tier: 2, demoIdentity: true },
    { speed: 'slow' },
  )
}

/**
 * Multi-step onboarding.
 * TODO: real API — POST /v1/onboarding
 */
export async function signup(profile) {
  rateLimit('signup', 5, 60_000)
  const { pin, ...safeProfile } = profile
  const user = {
    ...safeProfile,
    id: `u-${randomHex(4)}`,
    role: 'customer',
    kycTier: profile.kycTier ?? 2,
    kycStatus: 'verified',
    createdAt: new Date().toISOString(),
    creditScore: 640,
    avatarHue: Math.floor(Math.random() * 360),
  }
  const salt = randomHex(8)
  const pinHash = await hashPin(pin, salt)

  const accounts = ['checking', 'savings'].map((kind) => ({
    id: `${user.id}-${kind}`,
    userId: user.id,
    type: kind,
    name: kind === 'checking' ? 'AUB Current' : 'AUB Savings',
    number: generateAccountNumber(),
    currency: 'GHS',
    balance: 0,
    available: 0,
    apy: kind === 'savings' ? 12.5 : 0,
    status: 'active',
    openedAt: new Date().toISOString(),
    interestAccrued: 0,
    isPrimary: kind === 'checking',
  }))

  const tokens = issueTokens(user)
  await respond(null, { speed: 'medium' })
  useBankStore.getState().registerCustomer(user, accounts, { salt, pinHash })
  return { user, accounts, transactions: [], salt, pinHash, tokens }
}

/**
 * Login with phone OR email + 4-digit PIN.
 * TODO: real API — POST /v1/auth/login
 */
export async function login({ identifier, pin, rememberDevice = false, deviceId }) {
  rateLimit(`login:${identifier}`, 10, 60_000)

  const record = useBankStore.getState().customers.find(
    (u) => u.email.toLowerCase() === String(identifier).trim().toLowerCase() || normalizePhone(u.phone) === normalizePhone(identifier),
  )
  const user = effectiveCustomer(record)
  if (!user) throw new ApiError('No AUB profile found for that email or phone number.', { code: 'NOT_FOUND', status: 404 })

  if (user.status === 'suspended') throw new ApiError('This demo account is suspended. Contact the administrator to restore access.', { code: 'SUSPENDED', status: 403 })
  if (user.kycStatus === 'rejected') throw new ApiError('Identity review was rejected. Contact the administrator for assistance.', { code: 'KYC_REJECTED', status: 403 })
  const failure = pinAttempts.get(user.id) || { count: 0, lockedUntil: 0 }
  const attempts = failure.lockedUntil && failure.lockedUntil <= Date.now() ? 0 : failure.count
  if (failure.lockedUntil > Date.now()) {
    throw new ApiError('Account temporarily locked after 5 failed attempts. Try again in 15 minutes or reset your PIN.', {
      code: 'LOCKED',
      status: 423,
    })
  }
  const credential = useBankStore.getState().credentials[user.id]
  const pinValid = credential ? (await hashPin(pin, credential.salt)) === credential.pinHash : pin === DEMO_PIN
  if (!pinValid) {
    pinAttempts.set(user.id, { count: attempts + 1, lockedUntil: attempts + 1 >= 5 ? Date.now() + 15 * 60_000 : 0 })
    throw new ApiError(`Incorrect PIN. ${4 - attempts} attempt${4 - attempts === 1 ? '' : 's'} remaining before lockout.`, {
      code: 'BAD_PIN',
      status: 401,
    })
  }
  pinAttempts.delete(user.id)

  const requiresOtp = isAdmin(user) || !rememberDevice || deviceId !== `trusted-${user.id}`
  const tokens = issueTokens(user, { deviceId })
  await respond(null, { speed: 'medium' })
  return { user, tokens, requiresOtp }
}

/**
 * Issue a one-time passcode.
 * TODO: real API — POST /v1/auth/otp/challenge (delivered by SMS/USSD)
 */
export async function requestOtp(destination, purpose = 'login') {
  rateLimit(`otp:${destination}`, 3, 120_000)
  const code = String(100000 + Math.floor(Math.random() * 900000))
  const expiresInSeconds = useAdminStore.getState().settings.otpSeconds
  otpStore.set(`${destination}:${purpose}`, { code, expiresAt: Date.now() + expiresInSeconds * 1000 })
  await respond(null, { speed: 'fast' })
  return { masked: maskDestination(destination), purpose, devCode: code, expiresInSeconds }
}

function maskDestination(destination) {
  const s = String(destination)
  if (s.includes('@')) {
    const [n, d] = s.split('@')
    return `${n.slice(0, 2)}•••@${d}`
  }
  return `${s.slice(0, 5)}•••${s.slice(-3)}`
}

/**
 * Verify a one-time passcode.
 * TODO: real API — POST /v1/auth/otp/verify
 */
export async function verifyOtp(destination, code, purpose = 'login') {
  rateLimit(`otp-verify:${destination}`, 6, 300_000)
  const entry = otpStore.get(`${destination}:${purpose}`)
  if (!entry) throw new ApiError('Request a new code — this one has expired.', { code: 'OTP_EXPIRED', status: 410 })
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(`${destination}:${purpose}`)
    throw new ApiError('That code has expired. Request a new one.', { code: 'OTP_EXPIRED', status: 410 })
  }
  if (entry.code !== String(code)) throw new ApiError('That code is not correct. Check and try again.', { code: 'OTP_INVALID', status: 401 })
  otpStore.delete(`${destination}:${purpose}`)
  return respond({ verified: true }, { speed: 'fast' })
}

/**
 * Rotate the transaction PIN.
 * TODO: real API — POST /v1/security/pin
 */
export async function changePin(userId, newPin) {
  rateLimit(`pin:${userId}`, 4, 300_000)
  const salt = randomHex(8)
  const pinHash = await hashPin(newPin, salt)
  await respond(null, { speed: 'medium' })
  return { salt, pinHash }
}

/**
 * Refresh an access token.
 * TODO: real API — POST /v1/auth/refresh
 */
export async function refreshSession(refreshToken) {
  if (!refreshToken) throw new ApiError('Session expired. Sign in again.', { code: 'NO_SESSION', status: 401 })
  const tokens = issueTokens({ id: 'current' }, { refreshToken })
  await respond(null, { speed: 'fast' })
  return tokens
}

/** WebAuthn-style biometric assertion (simulated). TODO: real API */
export async function biometricChallenge() {
  await sleep(700 + Math.random() * 500)
  if (Math.random() < 0.06) throw new ApiError('Biometric check was cancelled.', { code: 'BIOMETRIC_CANCELLED', status: 401 })
  return { assertion: randomHex(16), verified: true }
}

/* -------------------------------------------------------------------------- */
/*  Accounts                                                                   */
/* -------------------------------------------------------------------------- */

/** TODO: real API — GET /v1/accounts */
export async function fetchAccounts(userId) {
  return respond(useBankStore.getState().accounts.filter((a) => a.userId === userId), { speed: 'medium' })
}

/** TODO: real API — POST /v1/accounts */
export async function openAccount(userId, typeId) {
  assertFinancialAccess()
  rateLimit(`open-account:${userId}`, 3, 60_000)
  const account = {
    id: `${userId}-${typeId}-${randomHex(3)}`,
    userId,
    type: typeId,
    name: `${typeId[0].toUpperCase()}${typeId.slice(1)} Account`,
    number: generateAccountNumber(),
    currency: typeId === 'domiciliary' ? 'USD' : 'GHS',
    balance: 0,
    available: 0,
    apy: typeId === 'savings' ? 12.5 : 0,
    status: 'active',
    openedAt: new Date().toISOString(),
    interestAccrued: 0,
    isPrimary: false,
  }
  return respond(account, { speed: 'slow' })
}

/* -------------------------------------------------------------------------- */
/*  Transactions                                                               */
/* -------------------------------------------------------------------------- */

/**
 * TODO: real API — GET /v1/transactions?accountId=&from=&to=&category=&q=&page=
 */
export async function fetchTransactions(userId, { accountId, from, to, category, query, page = 1, pageSize = 25 } = {}) {
  let rows = [...(useBankStore.getState().ledgers[userId] || [])]

  if (accountId && accountId !== 'all') rows = rows.filter((t) => t.accountId === accountId)
  if (from) rows = rows.filter((t) => new Date(t.createdAt) >= new Date(from))
  if (to) {
    const end = new Date(to)
    end.setHours(23, 59, 59, 999)
    rows = rows.filter((t) => new Date(t.createdAt) <= end)
  }
  if (category && category !== 'all') rows = rows.filter((t) => t.category === category)
  if (query) {
    const q = String(query).toLowerCase()
    rows = rows.filter((t) =>
      [t.merchant, t.counterparty, t.reference, t.category, t.channel].some((f) => String(f).toLowerCase().includes(q)),
    )
  }

  const total = rows.length
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const items = rows.slice((page - 1) * pageSize, page * pageSize)
  return respond({ items, total, page, pages, hasMore: page < pages }, { speed: 'medium' })
}

/** TODO: real API — GET /v1/transactions/:id */
export async function fetchTransaction(id) {
  const all = Object.values(useBankStore.getState().ledgers).flat()
  const tx = all.find((t) => t.id === id)
  if (!tx) throw new ApiError('That transaction could not be found.', { code: 'NOT_FOUND', status: 404 })
  return respond(tx, { speed: 'fast' })
}

/** Aggregated spending analytics. TODO: real API — GET /v1/analytics/spending */
export async function fetchSpendingAnalytics(userId, range = 'weekly') {
  const rows = useBankStore.getState().ledgers[userId] || []
  const buckets =
    range === 'weekly'
      ? Array.from({ length: 7 }, (_, i) => {
          const d = new Date()
          d.setDate(d.getDate() - (6 - i))
          d.setHours(0, 0, 0, 0)
          return { key: d.toISOString(), label: d.toLocaleDateString('en-GB', { weekday: 'short' }), dayStart: d.getTime() }
        })
      : Array.from({ length: 12 }, (_, i) => {
          const d = new Date()
          d.setDate(1)
          d.setMonth(d.getMonth() - (11 - i))
          return { key: d.toISOString(), label: d.toLocaleDateString('en-GB', { month: 'short' }), dayStart: d.getTime() }
        })

  const windowMs = range === 'weekly' ? 86_400_000 : 31 * 86_400_000
  const series = buckets.map((b, _i) => {
    const start = b.dayStart
    const end = range === 'weekly' ? start + windowMs : start + windowMs
    const inRange = rows.filter((t) => {
      const ts = new Date(t.createdAt).getTime()
      return ts >= start && ts < end && t.amount < 0
    })
    return {
      label: b.label,
      spend: Math.abs(inRange.reduce((a, t) => a + t.amount, 0)),
      count: inRange.length,
    }
  })

  const categoryTotals = rows
    .filter((t) => t.amount < 0)
    .slice(0, 40)
    .reduce((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + Math.abs(t.amount)
      return acc
    }, {})

  return respond({ series, categoryTotals, range }, { speed: 'medium' })
}

/* -------------------------------------------------------------------------- */
/*  Money movement                                                             */
/* -------------------------------------------------------------------------- */

/**
 * TODO: real API — POST /v1/transfers
 * Returns a receipt. `failRate` exists so the UI's failure path is testable.
 */
export async function sendTransfer({ fromAccount, toAccount, amount, note, beneficiary, mode = 'bank' }) {
  assertFinancialAccess()
  if (offline) throw new ApiError('You are offline. The transfer has been queued.', { code: 'OFFLINE', status: 0, retryable: true })
  const value = Number(amount)
  if (!Number.isFinite(value) || value <= 0) throw new ApiError('Enter an amount greater than zero.', { code: 'BAD_AMOUNT' })
  if (value > 500_000) throw new ApiError('Transfers above GHS 500,000 require branch approval.', { code: 'LIMIT_EXCEEDED', status: 403 })

  const receipt = {
    id: `tx-${randomHex(6)}`,
    type: 'transfer',
    category: 'transfer',
    mode,
    fromAccount,
    toAccount,
    amount: -value,
    fee: 0,
    note: note || '',
    status: 'completed',
    reference: generateReference('AUB'),
    createdAt: new Date().toISOString(),
    beneficiary: beneficiary || null,
    counterparty: beneficiary?.name || String(toAccount).slice(-6),
    merchant: beneficiary?.name ? `Transfer to ${beneficiary.name}` : 'Transfer',
  }
  await respond(null, { speed: 'slow', failRate: 0.04 })
  return receipt
}

/** TODO: real API — POST /v1/airtime */
export async function buyAirtime({ network, phone, amount, accountId }) {
  assertFinancialAccess()
  const value = Number(amount)
  if (!Number.isFinite(value) || value < 1) throw new ApiError('Minimum airtime purchase is GHS 1.00.', { code: 'BAD_AMOUNT' })
  await respond(null, { speed: 'medium', failRate: 0.03 })
  return {
    id: `tx-${randomHex(6)}`,
    category: 'airtime',
    amount: -value,
    status: 'completed',
    reference: generateReference('AIR'),
    createdAt: new Date().toISOString(),
    counterparty: `${network} ${phone}`,
    merchant: `${network} Airtime`,
    accountId,
    network,
    phone,
  }
}

/** TODO: real API — POST /v1/bills */
export async function payBill({ billerId, billerName, reference, amount, accountId }) {
  assertFinancialAccess()
  const value = Number(amount)
  if (!Number.isFinite(value) || value < 1) throw new ApiError('Enter an amount of at least GHS 1.00.', { code: 'BAD_AMOUNT' })
  await respond(null, { speed: 'slow', failRate: 0.05 })
  return {
    id: `tx-${randomHex(6)}`,
    category: 'bills',
    amount: -value,
    status: 'completed',
    reference: generateReference('BIL'),
    createdAt: new Date().toISOString(),
    counterparty: billerName,
    merchant: billerName,
    accountId,
    billerId,
    billerReference: reference,
    token: billerId === 'ecg' || billerId === 'nortelectro' ? generateElectricityToken(reference) : null,
  }
}

function generateElectricityToken(reference) {
  const rnd = seededRandom(String(reference).split('').reduce((a, c) => a + c.charCodeAt(0), 0) || 1)
  return Array.from({ length: 5 }, () => String(Math.floor(rnd() * 9000) + 1000)).join('-')
}

/** Validate a biller reference before payment. TODO: real API — GET /v1/billers/:id/validate */
export async function validateBillerReference(billerId, reference) {
  await respond(null, { speed: 'medium' })
  if (!reference || String(reference).trim().length < 5) {
    throw new ApiError('That reference is too short.', { code: 'BAD_REFERENCE', status: 422 })
  }
  const holder = seedUsers[Math.floor(Math.random() * seedUsers.length)].fullName
  return { valid: true, holder, billerId, reference }
}

/** TODO: real API — POST /v1/requests */
export async function requestMoney({ fromName, fromPhone, amount, note }) {
  assertFinancialAccess()
  await respond(null, { speed: 'medium' })
  return {
    id: `rq-${randomHex(5)}`,
    status: 'pending',
    amount: Number(amount),
    fromName,
    fromPhone,
    note,
    reference: generateReference('REQ'),
    createdAt: new Date().toISOString(),
  }
}

/** TODO: real API — POST /v1/deposits */
export async function addMoney({ method, amount, accountId }) {
  assertFinancialAccess()
  await respond(null, { speed: 'medium' })
  return {
    id: `tx-${randomHex(6)}`,
    category: 'income',
    amount: Number(amount),
    status: method === 'card' ? 'completed' : 'pending',
    reference: generateReference('DEP'),
    createdAt: new Date().toISOString(),
    counterparty: method === 'card' ? 'Debit card top-up' : method === 'momo' ? 'Mobile money deposit' : 'Bank transfer deposit',
    merchant: 'Deposit',
    accountId,
  }
}

/* -------------------------------------------------------------------------- */
/*  Cards                                                                      */
/* -------------------------------------------------------------------------- */

/** TODO: real API — GET /v1/cards */
export async function fetchCards(userId) {
  return respond(useBankStore.getState().cards.filter((c) => c.userId === userId).map(effectiveCard), { speed: 'medium' })
}

/**
 * Reveal full PAN/CVV. Gated behind biometric/PIN in the UI.
 * TODO: real API — GET /v1/cards/:id/reveal (returns a one-time vault token)
 */
export async function revealCard(cardId) {
  rateLimit(`reveal:${cardId}`, 5, 300_000)
  const card = useBankStore.getState().cards.find((c) => c.id === cardId)
  if (!card) throw new ApiError('Card not found.', { code: 'NOT_FOUND', status: 404 })
  if (effectiveCard(card).status === 'cancelled') throw new ApiError('This card was cancelled by staff.', { code: 'CARD_CANCELLED', status: 403 })
  const rnd = seededRandom(cardId.split('').reduce((a, c) => a + c.charCodeAt(0), 0))
  const pan = generatePan({ network: card.network, rnd })
  const cvv = generateCvv(rnd)
  await respond(null, { speed: 'medium' })
  return { pan, cvv, expiry: card.expiry, last4: card.last4, expiresAt: Date.now() + 60_000 }
}

/**
 * Issue a virtual card instantly.
 * `partnerId === 'aub'` issues natively; anything else simulates routing to the
 * partner catalog in lib/constants.js.
 * TODO: real API — POST /v1/cards/virtual  (PCI-DSS compliant issuing partner)
 */
export async function issueVirtualCard({ profileId = 'aub-virtual', partnerId = 'aub', label, holder, network }) {
  assertFinancialAccess()
  rateLimit('issue-card', 6, 300_000)
  const profile = CARD_PROFILES.find((p) => p.id === profileId) || CARD_PROFILES[3]
  const net = network || profile.network
  const rnd = Math.random
  const pan = generatePan({ network: net, rnd })
  if (!luhnValid(pan)) throw new ApiError('Issuing failed — retry.', { code: 'ISSUE_FAILED', retryable: true })

  const card = {
    id: `card-${randomHex(5)}`,
    userId: useAuthStore.getState().user?.id,
    profileId,
    partnerId,
    holder: (holder || 'AUB CARDHOLDER').toUpperCase().slice(0, 24),
    network: net,
    kind: profile.kind,
    tier: profile.tier,
    type: 'virtual',
    expiry: generateExpiry(4, rnd),
    last4: pan.slice(-4),
    pan,
    cvv: generateCvv(rnd),
    status: 'active',
    frozen: false,
    label: label || `${partnerId === 'aub' ? 'AUB' : partnerId} Virtual`,
    issuedAt: new Date().toISOString(),
    controls: { online: true, atm: false, international: true, contactless: true, recurring: true },
    limits: { ...profile.limits },
  }
  await respond(null, { speed: 'slow' })
  return card
}

/** TODO: real API — PATCH /v1/cards/:id */
export async function updateCard(cardId, patch) {
  await respond(null, { speed: 'fast' })
  return { id: cardId, ...patch, updatedAt: new Date().toISOString() }
}

/** TODO: real API — POST /v1/cards/:id/freeze */
export async function toggleFreeze(cardId, frozen) {
  const hold = useAdminStore.getState().cardActions[cardId]
  if (hold && hold.status !== 'active') throw new ApiError('This card is controlled by the administrator. Contact support to remove the hold.', { code: 'ADMIN_HOLD', status: 403 })
  await respond(null, { speed: 'fast' })
  return { id: cardId, frozen }
}

/** TODO: real API — POST /v1/cards/physical */
export async function requestPhysicalCard({ profileId, delivery, address }) {
  assertFinancialAccess()
  await respond(null, { speed: 'medium' })
  return { id: `req-${randomHex(5)}`, profileId, delivery, address, eta: '3–5 working days', status: 'processing' }
}

/** Virtual-card partner catalog. TODO: real API — GET /v1/cards/partners */
export async function fetchCardPartners() {
  return respond(null, { speed: 'fast' })
}

/* -------------------------------------------------------------------------- */
/*  Lending                                                                    */
/* -------------------------------------------------------------------------- */

export function amortise(principal, annualRatePercent, termMonths) {
  const p = Number(principal)
  const r = Number(annualRatePercent) / 100 / 12
  const n = Number(termMonths)
  if (!p || !n || p <= 0 || n <= 0) return { monthly: 0, totalInterest: 0, total: 0, schedule: [] }
  const monthly = r === 0 ? p / n : (p * r) / (1 - Math.pow(1 + r, -n))
  let balance = p
  const schedule = []
  for (let i = 1; i <= n; i++) {
    const interest = balance * r
    const principalPart = monthly - interest
    balance = Math.max(0, balance - principalPart)
    schedule.push({
      month: i,
      payment: Number(monthly.toFixed(2)),
      principal: Number(principalPart.toFixed(2)),
      interest: Number(interest.toFixed(2)),
      balance: Number(balance.toFixed(2)),
    })
  }
  const total = monthly * n
  return {
    monthly: Number(monthly.toFixed(2)),
    total: Number(total.toFixed(2)),
    totalInterest: Number((total - p).toFixed(2)),
    schedule,
  }
}

export function mortgageMonthly(principal, annualRatePercent, years) {
  return amortise(principal, annualRatePercent, years * 12)
}

/** Pre-qualification check. TODO: real API — POST /v1/lending/prequalify */
export async function prequalify({ productId, amount, termMonths, monthlyIncome }) {
  await respond(null, { speed: 'slow' })
  const product = LOAN_PRODUCTS.find((p) => p.id === productId)
  if (!product) throw new ApiError('Unknown loan product.', { code: 'NOT_FOUND', status: 404 })
  const value = Number(amount)
  if (value < product.min) throw new ApiError(`Minimum for ${product.name} is GHS ${product.min.toLocaleString()}.`, { code: 'BELOW_MIN', status: 422 })
  if (value > product.max) throw new ApiError(`Maximum for ${product.name} is GHS ${product.max.toLocaleString()}.`, { code: 'ABOVE_MAX', status: 422 })

  const { monthly } = amortise(value, product.apr, termMonths)
  const dti = monthlyIncome ? (monthly / Number(monthlyIncome)) * 100 : 100
  const eligible = dti <= 45
  return {
    eligible,
    dti: Number(dti.toFixed(1)),
    monthly,
    product,
    reason: eligible
      ? 'Your debt-to-income ratio is within AUB policy limits.'
      : 'Instalments exceed 45% of declared income. Reduce the amount or extend the term.',
    reference: generateReference('PRE'),
  }
}

/** Submit a lending application. TODO: real API — POST /v1/lending/applications */
export async function submitApplication(payload) {
  assertFinancialAccess()
  await respond(null, { speed: 'slow' })
  const current = useAuthStore.getState().user
  const application = {
    ...payload,
    id: `app-${randomHex(5)}`,
    userId: current.id,
    product: payload.productName || payload.product || 'Credit application',
    purpose: payload.purpose || (payload.product === 'mortgage' ? 'Home purchase' : 'Customer lending request'),
    termMonths: Number(payload.termMonths || Number(payload.termYears || 20) * 12),
    dti: payload.income ? Number(payload.monthlyPayment || 0) / Number(payload.income) : null,
    status: 'under-review',
    submittedAt: new Date().toISOString(),
    decisionBy: new Date(Date.now() + 86_400_000).toISOString(),
    reference: generateReference('APP'),
  }
  useBankStore.getState().addApplication(application)
  return application
}

/** TODO: real API — GET /v1/lending/loans */
export async function fetchLoans(userId) {
  return respond(seedLoans.filter((l) => l.userId === userId), { speed: 'medium' })
}

/** TODO: real API — GET /v1/lending/mortgages */
export async function fetchMortgages(userId) {
  return respond(seedMortgages.filter((m) => m.userId === userId), { speed: 'medium' })
}

/** TODO: real API — GET /v1/lending/products */
export async function fetchLoanProducts() {
  return respond(LOAN_PRODUCTS, { speed: 'fast' })
}

export async function fetchMortgageProducts() {
  return respond(MORTGAGE_PRODUCTS, { speed: 'fast' })
}

/** Affordability estimate from declared income. TODO: real API */
export async function estimateAffordability({ monthlyIncome, existingCommitments = 0, rate = 16.5, years = 20, depositPct = 20 }) {
  await respond(null, { speed: 'medium' })
  const disposable = Number(monthlyIncome) * 0.45 - Number(existingCommitments)
  const n = years * 12
  const r = rate / 100 / 12
  const monthly = Math.max(0, disposable)
  const principal = r === 0 ? monthly * n : (monthly * (1 - Math.pow(1 + r, -n))) / r
  const purchase = principal / (1 - depositPct / 100)
  return {
    monthly: Number(monthly.toFixed(2)),
    principal: Number(principal.toFixed(2)),
    purchasePrice: Number(purchase.toFixed(2)),
    deposit: Number((purchase - principal).toFixed(2)),
  }
}

/* -------------------------------------------------------------------------- */
/*  Savings, goals, investments                                                */
/* -------------------------------------------------------------------------- */

/** TODO: real API — GET /v1/savings/goals */
export async function fetchGoals(userId) {
  return respond(seedGoals.filter((g) => g.userId === userId), { speed: 'fast' })
}

/** TODO: real API — POST /v1/savings/goals/:id/contribute */
export async function contributeToGoal(goalId, amount) {
  assertFinancialAccess()
  await respond(null, { speed: 'fast' })
  return { goalId, amount: Number(amount), at: new Date().toISOString() }
}

/** TODO: real API — GET /v1/investments */
export async function fetchInvestments(userId) {
  return respond(seedInvestments.filter((i) => i.userId === userId), { speed: 'medium' })
}

/** TODO: real API — POST /v1/investments */
export async function buyInvestment({ productId, name, principal, rate, termDays, accountId }) {
  assertFinancialAccess()
  await respond(null, { speed: 'slow' })
  return {
    id: `inv-${randomHex(5)}`,
    productId,
    name,
    principal: Number(principal),
    rate,
    status: 'active',
    accrued: 0,
    maturity: termDays ? new Date(Date.now() + termDays * 86_400_000).toISOString() : null,
    accountId,
    createdAt: new Date().toISOString(),
    reference: generateReference('INV'),
  }
}

/* -------------------------------------------------------------------------- */
/*  Notifications                                                              */
/* -------------------------------------------------------------------------- */

/** TODO: real API — GET /v1/notifications */
export async function fetchNotifications(userId) {
  return respond(seedNotifications.filter((n) => n.userId === userId), { speed: 'fast' })
}

/** TODO: real API — PATCH /v1/notifications/:id */
export async function updateNotification(id, patch) {
  await respond(null, { speed: 'fast' })
  return { id, ...patch }
}

/* -------------------------------------------------------------------------- */
/*  Security                                                                   */
/* -------------------------------------------------------------------------- */

/** TODO: real API — GET /v1/security/events */
export async function fetchSecurityEvents(userId) {
  return respond(seedSecurityEvents.filter((e) => e.userId === userId), { speed: 'fast' })
}

/** TODO: real API — GET /v1/security/devices */
export async function fetchDevices(userId) {
  return respond(seedDevices.filter((d) => d.userId === userId), { speed: 'fast' })
}

/** TODO: real API — DELETE /v1/security/devices/:id */
export async function revokeDevice(deviceId) {
  await respond(null, { speed: 'fast' })
  return { id: deviceId, revoked: true }
}

/** Record a control change in the audit log. TODO: real API */
export async function logSecurityEvent(userId, event) {
  await respond(null, { speed: 'fast' })
  return { id: `se-${randomHex(4)}`, userId, at: new Date().toISOString(), ...event }
}

/* -------------------------------------------------------------------------- */
/*  Profile & KYC                                                              */
/* -------------------------------------------------------------------------- */

/** TODO: real API — PATCH /v1/profile */
export async function updateProfile(userId, patch) {
  await respond(null, { speed: 'medium' })
  return { userId, ...patch, updatedAt: new Date().toISOString() }
}

/** TODO: real API — POST /v1/kyc/upgrade */
export async function upgradeKyc(userId, targetTier) {
  await respond(null, { speed: 'slow' })
  const record = useBankStore.getState().customers.find((u) => u.id === userId)
  const user = effectiveCustomer(record)
  if (!user || targetTier !== user.kycTier + 1 || targetTier > 3) throw new ApiError('Invalid KYC upgrade request.', { code: 'INVALID_TIER', status: 422 })
  useBankStore.getState().captureCustomer({ ...user, pendingTier: targetTier })
  const ops = useAdminStore.getState()
  const kycDecisions = { ...ops.kycDecisions }
  delete kycDecisions[userId]
  useAdminStore.setState({ kycDecisions, revision: ops.revision + 1 })
  return { userId, kycTier: user.kycTier, kycStatus: user.kycStatus, pendingTier: targetTier, limit: KYC_TIERS[user.kycTier]?.limit || 5000 }
}

/** TODO: real API — GET /v1/credit/score */
export async function fetchCreditScore(userId) {
  const user = seedUsers.find((u) => u.id === userId)
  const score = user?.creditScore ?? 660
  return respond(
    {
      score,
      max: 900,
      band: score >= 750 ? 'Excellent' : score >= 700 ? 'Good' : score >= 650 ? 'Fair' : 'Building',
      factors: [
        { label: 'Payment history', weight: 35, status: 'Good', detail: 'No missed instalments in 12 months' },
        { label: 'Credit utilisation', weight: 30, status: score >= 700 ? 'Good' : 'Watch', detail: '16% of available credit used' },
        { label: 'Length of history', weight: 15, status: 'Good', detail: 'Oldest account 3 years 2 months' },
        { label: 'Credit mix', weight: 10, status: 'Good', detail: 'Mortgage, auto and personal credit' },
        { label: 'New enquiries', weight: 10, status: 'Good', detail: '1 enquiry in 6 months' },
      ],
      history: Array.from({ length: 12 }, (_, i) => ({
        label: new Date(Date.now() - (11 - i) * 30 * 86_400_000).toLocaleDateString('en-GB', { month: 'short' }),
        score: score - 40 + i * 3 + Math.round(Math.random() * 6),
      })),
    },
    { speed: 'medium' },
  )
}

/** TODO: real API — GET /v1/fx/rates */
export async function fetchFxRates() {
  return respond(fxRates, { speed: 'fast' })
}

/* -------------------------------------------------------------------------- */
/*  Statements                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Build a self-contained printable statement.
 * TODO: real API — GET /v1/statements/:accountId.pdf
 */
export function buildStatementHtml({ user, account, rows, rangeLabel, generatedBy = 'AUB' }) {
  const money = (n) => `GHS ${Number(n).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const totalIn = rows.filter((r) => r.amount > 0).reduce((a, r) => a + r.amount, 0)
  const totalOut = rows.filter((r) => r.amount < 0).reduce((a, r) => a + Math.abs(r.amount), 0)
  const body = rows
    .map(
      (r) => `<tr>
        <td>${new Date(r.createdAt).toLocaleDateString('en-GB')}</td>
        <td>${new Date(r.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td>
        <td>${escapeHtml(r.counterparty || r.merchant)}</td>
        <td>${escapeHtml(r.reference || '')}</td>
        <td class="r">${r.amount > 0 ? money(r.amount) : ''}</td>
        <td class="r">${r.amount < 0 ? money(Math.abs(r.amount)) : ''}</td>
        <td class="r">${money(r.balanceAfter)}</td>
      </tr>`,
    )
    .join('')

  return `<!doctype html><html><head><meta charset="utf-8"><title>AUB Statement ${escapeHtml(account?.number || '')}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Inter, Helvetica, Arial, sans-serif; color:#0B2A4A; margin:0; padding:24px; }
  header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid #D4AF37; padding-bottom:14px; }
  h1 { font-size:20px; margin:0 0 4px; letter-spacing:.02em; }
  .muted { color:#5b6b7c; font-size:12px; }
  table { width:100%; border-collapse:collapse; margin-top:18px; font-size:11.5px; }
  th, td { padding:7px 8px; border-bottom:1px solid #e6ecf3; text-align:left; }
  th { background:#0B2A4A; color:#fff; font-weight:600; text-transform:uppercase; font-size:10px; letter-spacing:.06em; }
  .r { text-align:right; font-variant-numeric:tabular-nums; }
  .totals { margin-top:14px; display:flex; gap:24px; font-size:12px; }
  .totals b { display:block; font-size:15px; }
  footer { margin-top:26px; font-size:10px; color:#5b6b7c; border-top:1px solid #e6ecf3; padding-top:10px; }
  .badge { display:inline-block; background:#0B2A4A; color:#D4AF37; padding:3px 10px; border-radius:999px; font-size:10px; letter-spacing:.08em; }
</style></head>
<body>
  <header>
    <div>
      <h1>AUB BANK</h1>
      <div class="muted">Executive Digital Banking · Accra, Ghana · care@aub.gh</div>
    </div>
    <div style="text-align:right">
      <span class="badge">STATEMENT</span>
      <div class="muted" style="margin-top:6px">Generated ${new Date().toLocaleString('en-GB')}</div>
    </div>
  </header>
  <section style="margin-top:16px; font-size:12px; display:grid; grid-template-columns:repeat(2,1fr); gap:6px 24px">
    <div><span class="muted">Account holder</span><br><b>${escapeHtml(user?.fullName || '')}</b></div>
    <div><span class="muted">Account</span><br><b>${escapeHtml(account?.name || '')} · ${escapeHtml(account?.number || '')}</b></div>
    <div><span class="muted">Period</span><br><b>${escapeHtml(rangeLabel)}</b></div>
    <div><span class="muted">Generated by</span><br><b>${escapeHtml(generatedBy)}</b></div>
  </section>
  <div class="totals">
    <div><span class="muted">Total credits</span><b>${money(totalIn)}</b></div>
    <div><span class="muted">Total debits</span><b>${money(totalOut)}</b></div>
    <div><span class="muted">Net movement</span><b>${money(totalIn - totalOut)}</b></div>
    <div><span class="muted">Entries</span><b>${rows.length}</b></div>
  </div>
  <table>
    <thead><tr><th>Date</th><th>Time</th><th>Description</th><th>Reference</th><th class="r">Credit</th><th class="r">Debit</th><th class="r">Balance</th></tr></thead>
    <tbody>${body || '<tr><td colspan="7">No transactions in this period.</td></tr>'}</tbody>
  </table>
  <footer>
    This is a sample statement for demonstration, not a valid bank statement. Balances are simulated and exclude pending items.
    DEMONSTRATION ONLY — simulated transactions and balances. Not proof of funds; no deposit protection or banking licence is represented.
  </footer>
</body></html>`
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Open a print window so the browser's "Save as PDF" produces a real PDF.
 * Falls back to a data-URL download where pop-ups are blocked.
 */
export function printStatement(html, filename = 'aub-statement.html') {
  const win = window.open('', '_blank', 'width=900,height=1100')
  if (!win) {
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return { printed: false, downloaded: true }
  }
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => win.print(), 400)
  return { printed: true, downloaded: false }
}

/** Lightweight JWT minting used by the auth store. TODO: real API */
export async function mintSession(user, ttlMs = ACCESS_TOKEN_TTL_MS) {
  const token = await generateToken(24)
  const signed = await generateJwt(user, ttlMs)
  return { accessToken: signed, refreshToken: generateToken(32), raw: token }
}

function generateJwt(user, ttlMs) {
  return signToken({ sub: user.id, email: user.email, tier: user.kycTier, name: user.fullName }, ttlMs)
}

export { decodeToken, verifyToken }
