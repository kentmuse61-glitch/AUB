/**
 * Browser smoke test for AUB Flash.
 *
 * Drives the real production bundle with headless Chromium:
 *   1. runs the actual sign-in flow (email + PIN → OTP)
 *   2. walks every route by clicking the app's own navigation (session keys live
 *      in memory only, so a hard reload deliberately drops to the lock screen)
 *   3. exercises the core journeys end to end
 *   4. fails on any console error, page error or failed request
 *
 * Run:  node scripts/smoke.mjs [baseUrl]
 */
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'

const args = process.argv.slice(2)
/** The idle-lock assertion waits out a real 5-minute window; opt out for a fast pass. */
const SKIP_IDLE = args.includes('--skip-idle')
/** Also onboard a brand-new identity — the check that proves a stranger can sign up. */
const WITH_SIGNUP = args.includes('--with-signup') || args.includes('--all')
const BASE = args.find((a) => !a.startsWith('--')) || 'http://localhost:4173'

const EXECUTABLE = (() => {
  const root = path.join(homedir(), '.cache/ms-playwright')
  if (!fs.existsSync(root)) return null
  const dirs = fs.readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell'))
  if (!dirs.length) return null
  const candidate = path.join(root, dirs.sort().pop(), 'chrome-linux/headless_shell')
  return fs.existsSync(candidate) ? candidate : null
})()

/** Routes reached through the app's own sidebar / bottom bar. */
const NAV_ROUTES = [
  ['Accounts', '/accounts'],
  ['Transfer', '/transfer'],
  ['Transactions', '/transactions'],
  ['Cards', '/cards'],
  ['Loans', '/loans'],
  ['Mortgage', '/mortgage'],
  ['Invest', '/invest'],
  ['Bills & Airtime', '/bills'],
  ['Security Centre', '/security'],
  ['Notifications', '/notifications'],
  ['Profile', '/profile'],
]

const problems = []
const seen = new Set()
const record = (kind, detail) => {
  const key = `${kind}:${detail}`
  if (seen.has(key)) return
  seen.add(key)
  problems.push(`[${kind}] ${detail}`)
}

const IGNORE = [/favicon/i, /React DevTools/i]
const ignorable = (text) => IGNORE.some((re) => re.test(text))

const browser = await chromium.launch({
  executablePath: EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
const page = await context.newPage()

page.on('console', (msg) => {
  if (msg.type() === 'error' && !ignorable(msg.text())) record('console', msg.text().slice(0, 300))
})
page.on('pageerror', (err) => record('pageerror', String(err.message).slice(0, 300)))
page.on('requestfailed', (req) => {
  if (!ignorable(req.url())) record('requestfailed', `${req.url()} — ${req.failure()?.errorText}`)
})

let passed = 0
const step = async (label, fn) => {
  try {
    await fn()
    passed += 1
    console.log(`  ✓ ${label}`)
  } catch (error) {
    console.log(`  ✗ ${label} — ${error.message.split('\n')[0]}`)
    record('step', `${label}: ${error.message.split('\n')[0]}`)
  }
}

/**
 * Navigate by clicking the app's own nav, so the in-memory session survives.
 * Below `lg` the sidebar is hidden and only the bottom bar is visible, so the
 * route is reached through the slide-in drawer — which also exercises it.
 */
const goto = async (label, route) => {
  const { width } = page.viewportSize()
  if (width < 1024) {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    const drawer = page.locator('aside[aria-label="Navigation"]')
    await drawer.waitFor({ timeout: 8000 })
    await drawer.getByRole('button', { name: label, exact: true }).click()
    await drawer.waitFor({ state: 'hidden', timeout: 8000 })
  } else {
    await page.getByRole('link', { name: label, exact: true }).first().click()
  }
  await page.waitForURL(`**${route}`, { timeout: 10000 })
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
}

console.log(`\nAUB Flash smoke test → ${BASE}\n`)

/* ============================ public routes ============================ */
console.log('Auth flow')

await step('login page renders', async () => {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /Sign in to AUB Flash/i }).waitFor({ timeout: 15000 })
})

await step('unauthenticated / redirects to /login', async () => {
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await page.waitForURL(/\/login/, { timeout: 10000 })
})

await step('signup page renders', async () => {
  await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /Open your AUB Flash account/i }).waitFor({ timeout: 15000 })
})

await step('forgot-PIN page renders', async () => {
  await page.goto(`${BASE}/forgot-pin`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /Reset your PIN/i }).waitFor({ timeout: 15000 })
})

await step('unknown route shows the 404 page', async () => {
  await page.goto(`${BASE}/does-not-exist`, { waitUntil: 'networkidle' })
  await page.getByRole('heading', { name: /This page doesn't exist/i }).waitFor({ timeout: 15000 })
})

/* ============================ sign in for real ============================ */
if (WITH_SIGNUP) {
  console.log('\nOnboarding a new identity')

  await step('a stranger can sign up with their own Ghana Card', async () => {
    // A card that exists nowhere in the seed data, plus a random email so
    // repeated runs never collide with an existing profile.
    const card = `GHA-${String(Math.floor(100000000 + Math.random() * 899999999))}-${Math.floor(Math.random() * 10)}`
    const stamp = Date.now().toString(36)

    await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle' })
    await page.getByLabel(/Full name/i).fill('Akosua Frimpomaa Asante')
    await page.getByLabel(/Ghana Card No/i).fill(card)
    await page.getByLabel(/Date of birth/i).fill('1995-06-15')

    await page.getByRole('button', { name: /^Continue/i }).click()
    await page.getByLabel(/Email address/i).waitFor({ timeout: 15000 })

    await page.getByLabel(/Email address/i).fill(`akosua.${stamp}@example.com`)
    await page.getByLabel(/Phone number/i).fill('0201234567')
    await page.getByLabel(/Residential address/i).fill('12 Ridgeway Close, East Legon')
    await page.getByLabel('City').fill('Accra')
    await page.getByLabel(/Monthly income/i).fill('9500')

    await page.getByRole('button', { name: /^Continue/i }).click()
    // The PIN widgets label both their wrapper and the input, so target the
    // password fields directly rather than by accessible name.
    await page.getByRole('textbox', { name: 'New PIN' }).waitFor({ timeout: 15000 })
    const pins = page.locator('input[type="password"]')
    await pins.nth(0).fill('4821')
    await pins.nth(1).fill('4821')

    // "Create account" stays disabled until the terms are accepted — checking
    // that guard holds is part of the point.
    const create = page.getByRole('button', { name: /Create account/i })
    if (!(await create.isDisabled())) throw new Error('Create account was enabled before the terms were accepted')
    await page.locator('input[type="checkbox"]').check()
    await create.click()

    await page.getByRole('heading', { name: /Welcome to AUB Flash/i }).waitFor({ timeout: 30000 })
    const welcome = await page.locator('main, body').first().innerText()
    if (!/1440\d{9}/.test(welcome)) throw new Error('no generated 1440 account number on the success screen')

    await page.getByRole('button', { name: /Go to dashboard/i }).click()
    await page.waitForURL(`${BASE}/`, { timeout: 20000 })
    await page.waitForLoadState('networkidle')
    await page.getByText('Available balance').waitFor({ timeout: 15000 })

    const dash = await page.locator('main').innerText()
    if (!/Akosua/i.test(dash)) throw new Error('the dashboard did not greet the new user')
    console.log(`      (onboarded ${card} as Akosua Frimpomaa Asante)`)
  })

  // The rest of the suite signs in as the seeded profile, so clear the session
  // the new identity just created.
  await step('reset to a clean session for the demo profile', async () => {
    await page.evaluate(() => localStorage.clear())
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  })
}

await step('sign in with demo credentials + OTP', async () => {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Kwame Mensah Boateng/i }).first().click()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /^Sign in/i }).click()
  await page.waitForURL(/verify-otp/, { timeout: 20000 })
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: /^\d{6}$/ }).first().click()
  await page.waitForURL(`${BASE}/`, { timeout: 20000 })
  await page.getByText('Available balance').waitFor({ timeout: 15000 })
})

/* ============================ every route ============================ */
console.log('\nRoutes (navigated through the app shell)')

await step('GET / — dashboard', async () => {
  await page.waitForTimeout(400)
  const text = await page.locator('main').innerText()
  if (!/GHS\s[\d,]+/.test(text)) throw new Error('no GHS balance rendered')
  const heading = await page.locator('h1').first().innerText()
  if (!/Kwame/i.test(heading)) throw new Error(`unexpected greeting: ${heading}`)
  const imgs = await page.locator('main img').count()
  if (!imgs) throw new Error('dashboard rendered without a photo')
})

for (const [label, route] of NAV_ROUTES) {
  await step(`GET ${route} — ${label}`, async () => {
    await goto(label, route)
    const bodyText = (await page.locator('main').innerText()).trim()
    if (bodyText.length < 60) throw new Error('page rendered almost no content')
    const heading = await page.locator('h1').first().innerText().catch(() => '')
    if (!heading) throw new Error('no page heading rendered')
    const locked = await page.locator('text=Session locked').count()
    if (locked) throw new Error('lock screen appeared mid-session')
    // No page may render photo-less: the brand banner rides on PageHeader.
    const imgs = await page.locator('main img').count()
    if (!imgs) throw new Error('page rendered without a photo')
  })
}

/* ============================ core journeys ============================ */
console.log('\nCore journeys')

await step('transaction detail modal opens from the ledger', async () => {
  await goto('Transactions', '/transactions')
  await page.waitForTimeout(1400)
  const rows = await page.locator('main li').count()
  if (rows < 3) throw new Error(`expected several ledger rows, found ${rows}`)
  await page.locator('main li button').first().click()
  await page.getByRole('dialog', { name: /Transaction details/i }).waitFor({ timeout: 8000 })
  const text = await page.getByRole('dialog', { name: /Transaction details/i }).innerText()
  if (!/Reference/.test(text)) throw new Error('dialog is missing the reference row')
  await page.keyboard.press('Escape')
})

await step('transfer flow reaches the review step', async () => {
  await goto('Transfer', '/transfer')
  await page.locator('main li button').first().click()
  await page.waitForTimeout(400)
  for (const key of ['1', '0', '0']) {
    await page.getByRole('button', { name: `Digit ${key}`, exact: true }).click()
  }
  await page.getByRole('button', { name: /Review transfer/i }).click()
  await page.getByText('You are sending').waitFor({ timeout: 8000 })
  const text = await page.locator('main').innerText()
  if (!/Fee/.test(text)) throw new Error('review summary is missing the fee line')
  // Leave the flow cleanly so no overlay is left covering the next page.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.waitForTimeout(400)
  const dialogs = await page.locator('[role="dialog"]').count()
  if (dialogs) throw new Error(`a dialog was left open (${dialogs})`)
})

await step('virtual card issues and reveals a 16-digit PAN', async () => {
  await goto('Cards', '/cards')
  await page.getByRole('tab', { name: /Issue virtual card/i }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: /Issue AUB Virtual/i }).click()
  await page.getByRole('dialog').waitFor({ timeout: 20000 })
  const text = await page.getByRole('dialog').innerText()
  const pan = text.match(/\b(\d{4}\s){3}\d{4}\b/)
  if (!pan) throw new Error('no 16-digit PAN in the issued-card dialog')
  const digits = pan[0].replace(/\s/g, '')
  // Luhn check — the generated PAN must actually be valid.
  let sum = 0
  let alt = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i])
    if (alt) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    alt = !alt
  }
  if (sum % 10 !== 0) throw new Error(`generated PAN ${digits} fails the Luhn check`)
  await page.getByRole('button', { name: /Add to my wallet/i }).click()
})

await step('loan pre-qualification computes an instalment', async () => {
  await goto('Loans', '/loans')
  await page.getByRole('button', { name: /Apply now/i }).first().click()
  await page.getByText('How much do you need?').waitFor({ timeout: 8000 })
  const text = await page.locator('main').innerText()
  if (!/Monthly/.test(text) || !/GHS\s[\d,]+/.test(text)) throw new Error('no computed instalment')
})

await step('mortgage calculator renders a monthly instalment', async () => {
  await goto('Mortgage', '/mortgage')
  await page.getByText('Your monthly instalment').waitFor({ timeout: 8000 })
  const text = await page.locator('main').innerText()
  if (!/GHS\s[\d,]+/.test(text)) throw new Error('no monthly instalment rendered')
})

await step('airtime page renders from the dashboard quick action', async () => {
  await goto('Dashboard', '/')
  await page.getByRole('link', { name: /Buy airtime/i }).first().click()
  await page.waitForURL('**/airtime', { timeout: 10000 })
  await page.waitForLoadState('networkidle')
  await page.getByRole('heading', { name: /Airtime & data/i }).waitFor({ timeout: 8000 })
  await page.getByRole('textbox', { name: /Phone number/i }).fill('0244556677')
  await page.waitForTimeout(300)
  const text = await page.locator('main').innerText()
  if (!/MTN/.test(text)) throw new Error('network was not detected from the 024 prefix')
})

await step('theme toggle flips the dark class', async () => {
  await goto('Cards', '/cards')
  const before = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  await page.getByRole('button', { name: /Switch to (light|dark) mode/i }).first().click()
  await page.waitForTimeout(400)
  const after = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (before === after) throw new Error('the dark class did not change')
  await page.getByRole('button', { name: /Switch to (light|dark) mode/i }).first().click()
})

if (SKIP_IDLE) {
  console.log('\n  (idle watchdog skipped — pass --skip-idle off for the 5-minute check)')
} else {
  await step('idle watchdog warns, then locks the session', async () => {
    // Touch nothing. The watchdog must surface the warning banner 30s before the
    // deadline and lock at 5 minutes of inactivity.
    await page.getByText('Still there?').waitFor({ timeout: 6 * 60 * 1000 })
    await page.getByText('Session locked').first().waitFor({ timeout: 90 * 1000 })
    console.log('      (waited out the full 5-minute idle window)')
  })

  await step('PIN unlocks the locked session', async () => {
    for (const key of ['2', '5', '8', '0']) {
      await page.getByRole('button', { name: `Digit ${key}`, exact: true }).first().click()
    }
    await page.waitForTimeout(2000)
    const stillLocked = await page.locator('text=Session locked').count()
    if (stillLocked) throw new Error('PIN did not unlock the session')
  })
}

/* ============================ responsive ============================ */
console.log('\nResponsive')

/**
 * Routes are visited by clicking the app's own links: `history.pushState` alone
 * does not update React Router's location, so the shell would keep rendering the
 * previous page and the measurement would be meaningless.
 */
const measureRoutes = [['Dashboard', '/'], ...NAV_ROUTES.slice(0, 6)]

for (const [name, width, height] of [
  ['phone', 390, 844],
  ['tablet', 834, 1112],
  ['desktop', 1440, 900],
]) {
  await step(`no horizontal overflow at ${name} (${width}px)`, async () => {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(700)

    if (width < 1024) {
      await page.getByRole('button', { name: 'Open navigation' }).click()
      await page.locator('aside[aria-label="Navigation"]').waitFor({ timeout: 8000 })
      await page.getByRole('button', { name: 'Close navigation' }).click()
      await page.waitForTimeout(500)
    }

    const worst = { route: '', px: 0 }
    for (const [label, route] of measureRoutes) {
      await goto(label, route)
      const px = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      if (px > worst.px) {
        worst.route = route
        worst.px = px
      }
    }
    if (worst.px > 4) throw new Error(`${worst.px}px of horizontal overflow on ${worst.route}`)
  })
}

await page.setViewportSize({ width: 1280, height: 900 })

/* ============================ report ============================ */
await browser.close()

console.log(`\n${passed} check(s) passed`)
if (problems.length) {
  console.log(`✗ ${problems.length} problem(s) found:\n`)
  problems.forEach((p) => console.log(`  ${p}`))
  process.exit(1)
}
console.log('✓ Smoke test passed — no console errors, page errors or failed requests.\n')
