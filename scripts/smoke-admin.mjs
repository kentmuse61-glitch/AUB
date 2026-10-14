import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'

const args = process.argv.slice(2)
const BASE = (args.find((a) => !a.startsWith('--')) || 'http://localhost:4173').replace(/\/$/, '')
const SHOTS = args.includes('--screenshots')
const root = path.join(homedir(), '.cache/ms-playwright')
const dir = fs.readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell')).sort().pop()
const executablePath = dir ? path.join(root, dir, 'chrome-linux/headless_shell') : undefined
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(`page: ${error.message}`))
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`) })
page.on('requestfailed', (req) => { if (!/favicon/.test(req.url()) && req.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`request: ${req.url()} ${req.failure()?.errorText}`) })
let passed = 0
async function step(name, fn) {
  try {
    await fn()
    passed += 1
    console.log(`  ✓ ${name}`)
  } catch (error) {
    errors.push(`step: ${name} — ${error.message}`)
    console.log(`  ✗ ${name} — ${error.message.split('\n')[0]}`)
    if (SHOTS) await page.screenshot({ path: `shot-admin-failure-${passed}.png`, fullPage: true }).catch(() => {})
  }
}
async function signIn({ name, email, pin = '2580', expectAdmin = false }) {
  if (new URL(page.url()).pathname !== '/login') await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  if (await page.getByRole('dialog', { name: 'Session locked', exact: true }).count()) {
    await page.getByRole('button', { name: 'Use another profile', exact: true }).click()
  }
  await page.getByRole('heading', { name: 'Sign in to AUB', exact: true }).waitFor()
  if (name) await page.getByRole('button', { name: new RegExp(name) }).first().click()
  else {
    await page.getByLabel('Email or phone number', { exact: true }).fill(email)
    await page.getByLabel('4-digit PIN', { exact: true }).fill(pin)
  }
  await page.getByRole('button', { name: /^Sign in/ }).click()
  await page.waitForURL(/\/verify-otp/, { timeout: 15000 })
  await page.getByRole('button', { name: /^\d{6}$/ }).waitFor({ timeout: 10000 })
  await page.getByRole('button', { name: /^\d{6}$/ }).click()
  await page.waitForURL(expectAdmin ? /\/admin(?:\/.*)?$/ : `${BASE}/`, { timeout: 15000 })
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
}
async function tab(label, route) {
  await page.getByRole('navigation', { name: 'Admin sections', exact: true }).getByRole('link', { name: label, exact: true }).click()
  await page.waitForURL(`${BASE}${route}`, { timeout: 10000 })
  await page.waitForTimeout(450)
}
async function clientRoute(route) {
  // POPSTATE deliberately drives the real router while retaining its in-memory session.
  await page.evaluate((next) => { history.pushState(null, '', next); window.dispatchEvent(new PopStateEvent('popstate')) }, route)
  await page.waitForTimeout(500)
}
async function reason(text, button) {
  const dialog = page.getByRole('dialog').last()
  await dialog.getByLabel('Decision reason', { exact: true }).fill(text)
  await dialog.getByRole('button', { name: button, exact: true }).click()
  await dialog.waitFor({ state: 'hidden', timeout: 10000 })
  await page.waitForTimeout(450)
}
async function unlock() {
  const dialog = page.getByRole('dialog', { name: 'Session locked', exact: true })
  await dialog.waitFor()
  for (const key of '2580') await dialog.getByRole('button', { name: `Digit ${key}`, exact: true }).click()
  await dialog.waitFor({ state: 'hidden', timeout: 15000 })
  await page.waitForTimeout(500)
}
const routes = [
  ['Overview', '/admin'], ['Customers & KYC', '/admin/customers'], ['Ledger', '/admin/ledger'],
  ['Credit pipeline', '/admin/credit'], ['Cards', '/admin/cards'], ['Security & audit', '/admin/security'], ['Settings', '/admin/settings'],
]

console.log(`\nAUB admin browser test → ${BASE}\n`)
await step('anonymous admin deep link redirects to login without showing staff data', async () => {
  await page.goto(`${BASE}/admin/customers`, { waitUntil: 'networkidle' })
  await page.waitForURL(/\/login/, { timeout: 10000 })
  assert.equal(await page.getByRole('heading', { name: 'Admin Console', exact: true }).count(), 0)
})
await step('AUB Admin signs in with PIN + demo OTP and lands in the console', async () => {
  await signIn({ name: 'AUB Admin', expectAdmin: true })
  await page.getByRole('heading', { name: 'Admin Console', exact: true }).waitFor()
  assert.ok(await page.getByText('Administrator', { exact: true }).count())
})
for (const [label, route] of routes) {
  await step(`${route} renders its workspace and supporting photo`, async () => {
    await tab(label, route)
    const main = await page.locator('main').innerText()
    assert.ok(main.length > 400)
    assert.equal(/AUB\s+Flash|aubflash/i.test(main), false)
    const image = page.locator('main img').first()
    await image.waitFor()
    // A route may render before its lazily loaded CDN photo finishes decoding.
    await page.waitForFunction(() => { const img = document.querySelector('main img'); return Boolean(img?.complete && img.naturalWidth > 0) }, null, { timeout: 15000 })
    assert.equal(await image.evaluate((img) => img.complete && img.naturalWidth > 0), true)
  })
}
if (SHOTS) {
  await tab('Overview', '/admin')
  await page.screenshot({ path: 'shot-admin-overview.png', fullPage: true })
}
await step('KYC approval updates the queue and verified customer tier', async () => {
  await tab('Customers & KYC', '/admin/customers')
  const row = page.getByTestId('kyc-u-efua')
  await row.getByRole('button', { name: 'Review', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Customer review', exact: true })
  await dialog.getByText('GHA-300222111-4', { exact: true }).waitFor()
  await dialog.getByRole('button', { name: 'Approve KYC', exact: true }).click()
  await page.waitForTimeout(500)
  await dialog.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await row.waitFor({ state: 'hidden' })
  assert.ok((await page.getByTestId('customer-u-efua').innerText()).includes('Tier 2'))
})
await step('KYC rejection requires a reason and is recorded', async () => {
  await page.getByTestId('kyc-u-kojo').getByRole('button', { name: 'Reject', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Reject KYC request', exact: true })
  assert.equal(await dialog.getByRole('button', { name: 'Reject request', exact: true }).isDisabled(), true)
  await reason('Supplied identity details need correction in the demo', 'Reject request')
  await page.getByTestId('kyc-u-kojo').waitFor({ state: 'hidden' })
  assert.ok((await page.getByTestId('customer-u-kojo').innerText()).includes('rejected'))
})
await step('customer search works and suspension can be restored', async () => {
  await page.getByLabel('Search customers', { exact: true }).fill('Yaw')
  assert.equal(await page.locator('tbody tr').count(), 1)
  await page.getByTestId('customer-u-yaw').getByRole('button', { name: 'Suspend', exact: true }).click()
  await reason('Temporary staff review of the demo customer', 'Suspend customer')
  assert.ok((await page.getByTestId('customer-u-yaw').innerText()).includes('Suspended'))
  await page.getByTestId('customer-u-yaw').getByRole('button', { name: 'Restore', exact: true }).click()
  await page.waitForTimeout(450)
  assert.ok((await page.getByTestId('customer-u-yaw').innerText()).includes('Active'))
  await page.getByLabel('Search customers', { exact: true }).fill('')
})
await step('full ledger supports pagination, details and review flags', async () => {
  await tab('Ledger', '/admin/ledger')
  assert.equal(await page.locator('tbody tr').count(), 20)
  await page.getByRole('button', { name: 'Next ledger page', exact: true }).click()
  assert.ok((await page.locator('main').innerText()).includes('Page 2/'))
  await page.getByRole('button', { name: 'Previous ledger page', exact: true }).click()
  await page.getByRole('button', { name: /^View transaction / }).first().click()
  await page.getByRole('dialog', { name: 'Ledger entry review', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click()
  await page.getByRole('button', { name: 'Flag', exact: true }).first().click()
  await reason('Unusual payment pattern requires review in the demo', 'Flag transaction')
  await page.getByLabel('Status / review', { exact: true }).selectOption('flagged')
  assert.equal(await page.locator('tbody tr').count(), 1)
  await page.getByRole('button', { name: 'Resolve', exact: true }).click()
  await reason('Demo source details reviewed and the flag is resolved', 'Resolve review')
  await page.getByLabel('Status / review', { exact: true }).selectOption('all')
})
await step('ledger CSV downloads the full filtered dataset', async () => {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click()
  const download = await downloadPromise
  assert.equal(download.suggestedFilename(), 'aub-ledger-oversight.csv')
  const text = fs.readFileSync(await download.path(), 'utf8')
  assert.ok(text.includes('"Amount"'))
  assert.ok(text.split('\n').length > 150)
})
await step('loan approval and mortgage decline update their pipeline cards', async () => {
  await tab('Credit pipeline', '/admin/credit')
  const loan = page.getByTestId('application-ca-1')
  await loan.getByRole('button', { name: 'Approve', exact: true }).click()
  await page.waitForTimeout(500)
  assert.ok((await loan.innerText()).includes('approved'))
  const mortgage = page.getByTestId('application-ca-3')
  await mortgage.getByRole('button', { name: 'Decline', exact: true }).click()
  await reason('Additional affordability evidence is needed in the demo', 'Decline application')
  assert.ok((await mortgage.innerText()).includes('declined'))
})
await step('staff can freeze, unfreeze and permanently cancel a demo card', async () => {
  await tab('Cards', '/admin/cards')
  const physical = page.getByTestId('card-card-1')
  await physical.getByRole('button', { name: 'Freeze', exact: true }).click()
  await page.waitForTimeout(450)
  assert.ok((await physical.innerText()).includes('frozen'))
  await physical.getByRole('button', { name: 'Unfreeze', exact: true }).click()
  await page.waitForTimeout(450)
  assert.ok((await physical.innerText()).includes('active'))
  const virtual = page.getByTestId('card-card-2')
  await virtual.getByRole('button', { name: 'Cancel', exact: true }).click()
  await reason('Customer requested cancellation of this demo card', 'Cancel card')
  assert.ok((await virtual.innerText()).includes('cancelled'))
  assert.equal(await virtual.getByRole('button', { name: 'Unfreeze', exact: true }).count(), 0)
})
await step('audit lists actor/action and exports CSV', async () => {
  await tab('Security & audit', '/admin/security')
  await page.getByRole('button', { name: 'staff', exact: true }).click()
  const body = await page.locator('main').innerText()
  assert.ok(body.includes('kyc.approved'))
  assert.ok(body.includes('credit.declined'))
  assert.ok(body.includes('AUB Admin'))
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export audit CSV', exact: true }).click()
  const download = await downloadPromise
  assert.ok(fs.readFileSync(await download.path(), 'utf8').includes('"Actor"'))
})
await step('system policy saves announcement, maintenance and OTP parameters', async () => {
  await tab('Settings', '/admin/settings')
  await page.getByLabel('Announcement text', { exact: true }).fill('AUB staff demonstration — scheduled review')
  await page.getByLabel('Idle lock (minutes)', { exact: true }).fill('2')
  await page.getByLabel('OTP expiry (seconds)', { exact: true }).fill('120')
  await page.getByLabel('OTP resend delay (seconds)', { exact: true }).fill('45')
  await page.getByRole('switch', { name: 'Maintenance mode', exact: true }).click()
  await page.getByRole('button', { name: 'Save policy', exact: true }).click()
  await page.waitForTimeout(500)
  assert.ok(await page.getByText('AUB staff demonstration — scheduled review', { exact: true }).count())
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aub.admin')).state)
  assert.equal(stored.settings.idleMinutes, 2)
  assert.equal(stored.settings.maintenance, true)
  assert.equal(stored.settings.otpSeconds, 120)
  assert.equal(stored.settings.resendSeconds, 45)
})
await step('reload removes staff content until PIN unlock; policy persists', async () => {
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('dialog', { name: 'Session locked', exact: true }).waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Admin Console', exact: true }).count(), 0)
  assert.equal(await page.getByLabel('Announcement text', { exact: true }).count(), 0)
  await unlock()
  assert.equal(await page.getByLabel('OTP expiry (seconds)', { exact: true }).inputValue(), '120')
  await page.getByRole('switch', { name: 'Maintenance mode', exact: true }).click()
  await page.getByRole('button', { name: 'Save policy', exact: true }).click()
  await page.waitForTimeout(450)
})
for (const [name, width, height] of [['phone', 390, 844], ['tablet', 834, 1112], ['desktop', 1440, 1000]]) {
  await step(`all admin pages fit ${name} (${width}px) and mobile navigation includes staff tools`, async () => {
    await page.setViewportSize({ width, height })
    for (const [label, route] of routes) {
      await tab(label, route)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      assert.ok(overflow <= 4, `${route} overflows by ${overflow}px`)
    }
    if (width < 1024) {
      await page.getByRole('button', { name: 'Open navigation', exact: true }).click()
      const drawer = page.locator('aside[aria-label="Navigation"]')
      await drawer.getByRole('button', { name: 'Customers & KYC', exact: true }).click()
      await drawer.waitFor({ state: 'hidden' })
      await page.waitForURL(`${BASE}/admin/customers`)
      if (SHOTS && width === 390) await page.screenshot({ path: 'shot-admin-phone.png', fullPage: true })
    }
  })
}
await page.setViewportSize({ width: 1440, height: 1000 })
await step('approved KYC also appears in the customer profile; customers cannot enter any staff route', async () => {
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await signIn({ email: 'efua.ansah@aub.gh' })
  await page.getByRole('link', { name: 'Profile', exact: true }).first().click()
  await page.waitForURL(`${BASE}/profile`)
  await page.waitForTimeout(500)
  assert.ok((await page.locator('main').innerText()).includes('Level 2 of 3'))
  assert.equal(await page.getByRole('navigation', { name: 'Administration', exact: true }).count(), 0)
  for (const [, route] of routes) {
    await clientRoute(route)
    await page.waitForURL(`${BASE}/`)
    assert.equal(await page.getByRole('heading', { name: 'Admin Console', exact: true }).count(), 0)
  }
  await page.getByRole('link', { name: 'Mortgage', exact: true }).first().click()
  await page.waitForTimeout(500)
  const update = page.getByTestId('customer-application-ca-3')
  assert.ok((await update.innerText()).includes('declined'))
  assert.ok((await update.innerText()).includes('Additional affordability evidence'))
})
await step('card cancellation is reflected in the cardholder view', async () => {
  // A hard reload intentionally locks, then switching profile performs a real login.
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Use another profile', exact: true }).click()
  await signIn({ name: 'Kwame Mensah Boateng' })
  await page.getByRole('link', { name: 'Cards', exact: true }).first().click()
  await page.waitForURL(`${BASE}/cards`)
  await page.waitForTimeout(500)
  const text = await page.locator('main').innerText()
  assert.ok(text.includes('7734'))
  await page.getByRole('button', { name: /7734/ }).first().click()
  assert.ok((await page.locator('main').innerText()).includes('Cancelled'))
  assert.equal(await page.getByRole('button', { name: 'Unfreeze', exact: true }).isDisabled(), true)
  // The customer view and shared staff status must agree.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aub.admin')).state)
  assert.equal(stored.cardActions['card-2'].status, 'cancelled')
})
await step('theme and idle policy also apply to the staff console', async () => {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Use another profile', exact: true }).click()
  await signIn({ name: 'AUB Admin', expectAdmin: true })
  const themeBefore = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  await page.getByRole('button', { name: /Switch to (light|dark) mode/ }).click()
  const themeAfter = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  assert.notEqual(themeBefore, themeAfter)
  if (SHOTS) await page.screenshot({ path: 'shot-admin-light.png', fullPage: true })
  await page.clock.install()
  await page.clock.fastForward(121000)
  await page.getByRole('dialog', { name: 'Session locked', exact: true }).waitFor({ timeout: 10000 })
  assert.equal(await page.getByRole('heading', { name: 'Admin Console', exact: true }).count(), 0)
})

await browser.close()
console.log(`\n${passed} admin browser checks passed`)
if (errors.length) {
  console.error(`\n${errors.length} problems:\n${[...new Set(errors)].join('\n\n')}`)
  process.exit(1)
}
console.log('✓ No console errors, page errors or failed requests.\n')
