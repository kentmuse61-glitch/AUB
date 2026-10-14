import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
}
if (!globalThis.crypto) globalThis.crypto = webcrypto

const { useBankStore } = await import('../src/store/bankStore.js')
const { useAdminStore } = await import('../src/store/adminStore.js')
const { useAuthStore } = await import('../src/store/authStore.js')
const { fetchAdminSnapshot, runAdminAction } = await import('../src/services/adminApi.js')
const { effectiveCustomer, effectiveCard } = await import('../src/lib/access.js')
const { login, signup, submitApplication, assertFinancialAccess } = await import('../src/services/api.js')
const { csvText } = await import('../src/lib/exportCsv.js')
const customer = () => useBankStore.getState().customers.find((u) => u.id === 'u-kwame')
const admin = () => useBankStore.getState().customers.find((u) => u.id === 'u-admin')
const session = (user) => useAuthStore.setState({ user, status: 'authenticated', accessToken: 'unit-test-session' })
const action = (type, payload) => runAdminAction({ type, payload })
let passed = 0
async function test(name, fn) {
  await fn()
  passed += 1
  console.log(`  ✓ ${name}`)
}

console.log('\nAUB admin mock API tests\n')
await test('anonymous reads and writes are rejected', async () => {
  await assert.rejects(fetchAdminSnapshot(), { code: 'NO_SESSION', status: 401 })
  await assert.rejects(action('settings.saved', {}), { code: 'NO_SESSION' })
})
await test('customer sessions cannot read or mutate staff data', async () => {
  session(customer())
  await assert.rejects(fetchAdminSnapshot(), { code: 'FORBIDDEN', status: 403 })
  await assert.rejects(action('kyc.approved', { userId: 'u-efua' }), { code: 'FORBIDDEN' })
  assert.equal(useAdminStore.getState().audit.length, 0)
})
await test('a customer with a forged role label is still not the staff identity', async () => {
  session({ ...customer(), role: 'admin' })
  await assert.rejects(fetchAdminSnapshot(), { code: 'FORBIDDEN' })
  useAuthStore.getState().updateUser({ id: 'u-admin', role: 'admin', fullName: 'Updated name' })
  assert.equal(useAuthStore.getState().user.id, 'u-kwame')
})
await test('staff snapshot excludes private card and credential fields', async () => {
  session(admin())
  const snap = await fetchAdminSnapshot()
  assert.equal(snap.customers.length, 5)
  assert.equal(snap.ledger.length, 172)
  assert.ok(snap.cards.length >= 4)
  for (const card of snap.cards) {
    assert.equal(card.pan, undefined)
    assert.equal(card.cvv, undefined)
    assert.equal(card.number, undefined)
  }
  assert.equal(snap.credentials, undefined)
  for (const user of snap.customers) assert.equal(user.pin, undefined)
})
await test('a decision and audit record commit atomically', async () => {
  const before = useAdminStore.getState().audit.length
  await assert.rejects(action('kyc.rejected', { userId: 'u-kojo', reason: 'no' }), { code: 'REASON_REQUIRED' })
  assert.equal(useAdminStore.getState().audit.length, before)
  assert.equal(useAdminStore.getState().kycDecisions['u-kojo'], undefined)
  await action('kyc.approved', { userId: 'u-efua' })
  assert.equal(effectiveCustomer(useBankStore.getState().customers.find((u) => u.id === 'u-efua')).kycTier, 2)
  assert.equal(useAdminStore.getState().audit[0].actor, 'u-admin')
  await assert.rejects(action('kyc.approved', { userId: 'u-efua' }), { code: 'CONFLICT' })
})
await test('loan approval and mortgage decline preserve the decision reason', async () => {
  await action('credit.approved', { applicationId: 'ca-1' })
  await action('credit.declined', { applicationId: 'ca-3', reason: 'Income evidence needs additional review' })
  const snap = await fetchAdminSnapshot()
  assert.equal(snap.applications.find((a) => a.id === 'ca-1').status, 'approved')
  assert.equal(snap.applications.find((a) => a.id === 'ca-3').decision.reason, 'Income evidence needs additional review')
  await assert.rejects(action('credit.approved', { applicationId: 'ca-1' }), { code: 'CONFLICT' })
})
await test('card holds propagate and cancellation cannot be reversed', async () => {
  await action('card.frozen', { cardId: 'card-1' })
  const seed = useBankStore.getState().cards.find((c) => c.id === 'card-1')
  assert.equal(effectiveCard(seed).frozen, true)
  await action('card.active', { cardId: 'card-1' })
  assert.equal(effectiveCard(seed).frozen, false)
  await action('card.cancelled', { cardId: 'card-2', reason: 'Customer requested cancellation of this demo card' })
  await assert.rejects(action('card.active', { cardId: 'card-2' }), { code: 'CONFLICT' })
})
await test('ledger flagging does not alter the original amount', async () => {
  const original = useBankStore.getState().ledgers['u-kwame'][0]
  const amount = original.amount
  await action('ledger.flagged', { transactionId: original.id, reason: 'Review unexpected payment pattern' })
  const updated = (await fetchAdminSnapshot()).ledger.find((t) => t.id === original.id)
  assert.equal(updated.amount, amount)
  assert.equal(updated.flag.status, 'flagged')
  await action('ledger.resolved', { transactionId: original.id, reason: 'Supporting demo information was reviewed' })
  assert.equal(useAdminStore.getState().ledgerFlags[original.id].status, 'resolved')
})
await test('invalid policies fail validation without changing settings', async () => {
  const before = { ...useAdminStore.getState().settings }
  await assert.rejects(action('settings.saved', { ...before, idleMinutes: 0 }), { code: 'INVALID_POLICY' })
  assert.deepEqual(useAdminStore.getState().settings, before)
  await action('settings.saved', { ...before, maintenance: true, otpSeconds: 120, resendSeconds: 45 })
  assert.equal(useAdminStore.getState().settings.maintenance, true)
})
await test('maintenance blocks customer writes without locking out staff recovery', async () => {
  session(customer())
  assert.throws(assertFinancialAccess, { code: 'MAINTENANCE' })
  session(admin())
  assert.doesNotThrow(assertFinancialAccess)
  await action('settings.saved', { ...useAdminStore.getState().settings, maintenance: false })
})
await test('a suspended customer cannot sign in with the correct PIN', async () => {
  await action('customer.suspended', { userId: 'u-yaw', reason: 'Temporary risk review for the demo account' })
  await assert.rejects(login({ identifier: 'yaw.darko@aub.gh', pin: '2580' }), { code: 'SUSPENDED' })
  await action('customer.restored', { userId: 'u-yaw' })
  assert.equal((await login({ identifier: 'yaw.darko@aub.gh', pin: '2580' })).user.status, 'active')
})
await test('signup cannot request a staff role and can later sign in using its own PIN', async () => {
  const registered = await signup({ fullName: 'Demo New Customer', email: 'new.customer@example.com', phone: '+233201112233', ghanaCard: 'GHA-900112233-4', role: 'admin', id: 'u-admin', pin: '4821' })
  assert.equal(registered.user.role, 'customer')
  assert.notEqual(registered.user.id, 'u-admin')
  assert.equal(registered.user.pin, undefined)
  const signedIn = await login({ identifier: registered.user.email, pin: '4821' })
  assert.equal(signedIn.user.role, 'customer')
  assert.equal(signedIn.user.id, registered.user.id)
})
await test('new lending submissions enter the shared staff pipeline', async () => {
  session(customer())
  const app = await submitApplication({ productId: 'personal', productName: 'Personal Loan', amount: 20000, rate: 15.5, termMonths: 24, monthlyPayment: 900, income: 10000 })
  session(admin())
  const snap = await fetchAdminSnapshot()
  assert.equal(snap.applications.find((a) => a.id === app.id).userId, 'u-kwame')
  assert.equal(snap.applications.find((a) => a.id === app.id).status, 'under-review')
})
await test('CSV exports neutralize formulas while retaining signed numeric amounts', () => {
  const text = csvText(['Text', 'Amount'], [['=HYPERLINK("bad")', -25], ['+CMD', 40], ['ordinary', 0]])
  assert.ok(text.includes("\"'=HYPERLINK"))
  assert.ok(text.includes("\"'+CMD\""))
  assert.ok(text.includes('"-25"'))
  assert.ok(!text.includes("\"'-25\""))
})
console.log(`\n${passed} admin API checks passed.\n`)
