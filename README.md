# AUB

A mobile-first digital banking front-end and staff-console demonstration for **AUB Bank — Ghana**. This is not a licensed banking service or a production financial backend.

Built as a complete front-end reference implementation: every API is mocked behind a
service layer so the entire surface can be swapped for a real core banking platform
while keeping the screen components separate from the gateway integration.

```
Stack  React 19 · Vite 8 · Tailwind CSS 3 · Framer Motion · Zustand · TanStack Query
       React Router 6 · Recharts · lucide-react · sonner · shadcn/ui-style primitives
```

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

| Script              | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Vite dev server (HMR)                                     |
| `npm run build`     | Production build → `dist/`                                |
| `npm run preview`   | Serve the production build (binds `0.0.0.0`, port 4173)   |
| `npm run lint`      | oxlint across `src/` and `scripts/`                       |
| `npm run smoke`     | Headless-Chromium end-to-end test. `--skip-idle` skips the 5-minute idle wait; `--with-signup` also onboards a brand-new identity |
| `npm run smoke:admin` | Staff-console browser journeys and role restrictions |
| `npm run test:admin` | Isolated mock API authorization, validation and data-integrity checks |
| `npm run verify`    | lint → admin API tests → build → customer smoke → admin smoke |

### Demo accounts

All seeded demo identities use the public PIN **`2580`**. The staff demo uses the same PIN; this is not a private owner credential.

| Profile | Sign-in | Highlights |
| --- | --- | --- |
| **AUB Admin** | `admin@aub.gh` / `+233302000001` | Staff role; lands on `/admin`; seven console sections |
| **Kwame Mensah Boateng** | `kwame.boateng@aub.gh` / `+233244556677` | KYC Tier 3, credit 742, 64 transactions, 3 cards, 2 loans, 1 mortgage, 3 goals, 3 investments |
| **Ama Serwaa Owusu** | `ama.owusu@aub.gh` / `+233201998877` | KYC Tier 2, 38 transactions, 1 card |
| **Yaw Osei Darko** | `yaw.darko@aub.gh` / `+233557334411` | SME profile, 52 transactions |
| **Efua Ansah** | `efua.ansah@aub.gh` / `+233244889900` | Pending Tier 2 upgrade for staff review |
| **Kojo Asante** | `kojo.asante@aub.gh` / `+233551200344` | Pending initial KYC review |

The login screen exposes each profile as a one-tap demo chip so a reviewer never has
to type a phone number. Any new signup receives a generated `1440XXXXXXXXX`
account, a 6-digit OTP (surfaced in-app for the demo) and a confetti handover.

---

## Admin access

1. Open **https://aub-bank.onrender.com/login**.
2. Select **AUB Admin**, or enter **admin@aub.gh** and PIN **2580**.
3. Sign in and tap the six-digit **demo OTP** shown on the verification screen.
4. You arrive at **/admin**. On phones, the drawer and admin bottom bar also expose staff tools.

| Route | Staff controls |
| --- | --- |
| `/admin` | Customer counts, GHS deposits, settled ledger volume, staff activity |
| `/admin/customers` | Identity review, KYC approve/reject with reasons, customer suspend/restore |
| `/admin/ledger` | Full paginated ledger, search, customer/status/date filters, detail review, flag/resolve, CSV |
| `/admin/credit` | Loan and mortgage pipeline, approval, reasoned decline |
| `/admin/cards` | Card metadata, freeze/unfreeze, reasoned cancellation; no full PAN or CVV in the staff snapshot |
| `/admin/security` | CIA coverage (demo vs required production controls), customer/security events, staff audit, CSV |
| `/admin/settings` | Announcement, maintenance mode, validated idle and OTP policies |

Customer-role sessions are redirected away from every staff route. Mock staff API
reads and writes check the active administrator role too; a locked session unmounts
staff content until PIN unlock. Signup always assigns a customer role and profile
edits cannot change an identity or role.

**Important: these are UI and mock-service gates, not secure server-side RBAC.**
The public PIN and displayed OTP are for reviewing the demonstration. Anyone with
this public demo account can explore it. Do not use real identity documents,
customer information, cards or funds here.

`aub.bank` is the shared demonstration database **on this browser**. Customer
signups, issued cards, ledger updates and new credit applications enter the staff
view. KYC decisions, credit decisions and card holds also appear on the customer's
next demo sign-in. `aub.admin` keeps settings and up to 1,000 timestamped staff
actions. Decisions and their audit event are committed together. Local history can
be edited or cleared; it is not an immutable compliance log. Nothing syncs between
devices or browsers.

Maintenance pauses customer financial mock API operations but does not lock out
staff recovery. The saved idle timeout drives the actual watchdog; new OTPs use
the saved expiry and the UI uses the saved resend cooldown. Posted ledger amounts
cannot be rewritten from the console. Adverse actions require a reason and a
confirmation dialog. CSV text fields are neutralized against spreadsheet formulas.

Private owner-only staff access needs a backend with server-authorized staff roles,
unique credentials, real MFA, a shared database and append-only audit storage. The
integration boundary is `src/services/adminApi.js` (`TODO: replace with real API`).

---

## Feature map

### Authentication & onboarding
- **`/signup`** — 3-step onboarding (identity → security → funding) with staged
  loading copy (*"Verifying identity… Creating ledger… Securing account…"*),
  Ghana Card validation against the mock NIA directory, account generation,
  confetti, and redirect to the dashboard.
- **`/login`** — phone **or** email + masked 4-digit PIN, biometric unlock,
  "remember this device" (hashed device id), demo-profile chips.
- **`/verify-otp`** — 6-digit auto-advance, 30 s resend cooldown, auto-submit on
  the last digit.
- **`/forgot-pin`** — OTP-gated PIN reset.
- Session: in-memory JWT-style access token (15 min) + refresh token (30 days),
  5-minute idle auto-lock with a 30-second warning banner, PIN unlock on return.

### Money movement
- **`/transfer`** — 4 steps (recipient → amount → review → receipt) with AUB /
  other-bank / saved / recent tabs, numeric keypad, quick amounts, insufficient-funds
  guard, demo-tier fee schedule, PIN + biometric authorisation, animated receipt.
- **`/transactions`** — search, category chips, date range, sticky date groups,
  infinite scroll, CSV + PDF export, detail modal with reference, masked
  counterparty, Repeat / Share receipt / Report issue.
- **`/bills`** and **`/airtime`** — 18 billers across 7 categories, saved billers,
  MTN / Vodafone / AirtelTigo network detection from the number prefix, electricity
  token issuance for ECG and Northern Electricity.

### Banking products
- **`/accounts`** — current, savings, fixed deposit, mobile wallet and SME accounts
  compared side by side (minimum balance, interest, withdrawal limits, fees).
- **`/loans`** — 7 products (personal 22.5%, salary advance 18%, auto 19.9%, debt
  consolidation 17.5%, SME 24%, education 15.5%, equipment 21%) with pre-qualification
  that hard-fails above 45% DTI, live amortisation schedules and a comparison matrix.
- **`/mortgage`** — 5 products (standard 16.5% / 80% LTV, first-time 14.9% / 90%,
  construction 17.9%, refinance 15.8%, commercial 18.5%) with a full calculator:
  instalment, total interest, affordability check and year-by-year schedule.
- **`/invest`** — 7 instruments (fixed deposits 14.2–17.1%, T-bills 18.4–18.9%,
  money market 16.3%, GSE equity 21.4%) with projections to maturity.
- **`/cards`** — physical + **virtual cards**: 3D flip, freeze/unfreeze, CVV reveal
  with a 60-second exposure window, spend limits, per-channel controls, and a
  real issuer that mints **Luhn-valid** 16-digit PANs.

### Trust & control
- **`/security`** — posture score, the **CIA triad** mapped to 15 named controls
  (5 each for Confidentiality, Integrity, Availability), toggleable biometric and
  2FA, audit log with CSV export, credential and device management, platform status.
- **`/profile`** — KYC tier badge with limits (Tier 1 5,000/1,000 · Tier 2
  50,000/10,000 · Tier 3 500,000/100,000 GHS), notification channels, statement
  delivery.
- **`/notifications`** — read/unread, category filters with counts, push-permission
  prompt, swipe-to-dismiss.

### Experience
Dark mode (persisted), page transitions, count-up balances, spring modals,
skeletons on every async surface, sonner toasts, `navigator.vibrate` haptics,
pull-to-refresh, offline banner, focus rings and ARIA throughout.

---

## Architecture

```
src/
├── components/
│   ├── cards/       BalanceCard, CreditCardVisual, PinPad, TransactionRow,
│   │                SpendingChart, AmountKeypad, transactionMeta
│   ├── layout/      AppShell, Sidebar, Topbar, BottomNav, PageHeader, navConfig
│   ├── modals/      TransactionDetailModal, QuickModals
│   └── ui/          Button, Card, Input, Badge, Tabs, Modal, Skeleton, Avatar,
│                    Progress, Confetti, primitives
├── hooks/           useAuth, useIdleLogout, useHaptics, useToast, useOnlineStatus,
│                    useCountUp, useDebounce, usePullToRefresh, useNow
├── lib/             utils, constants, validate, crypto
├── pages/           auth/, dashboard/, transactions/, transfer/, bills/, cards/,
│                    accounts/, loans/, mortgage/, invest/, notifications/,
│                    profile/, security/, NotFound
├── services/        api.js (mock REST), mockData.js (seed data)
├── store/           authStore, userStore, txStore, uiStore (Zustand + persist)
├── styles/          globals.css (design tokens, light + dark)
├── App.jsx          route table — every route lazy-loaded
└── main.jsx         QueryClient · BrowserRouter · Toaster
```

### State
| Store | Key | Owns |
| --- | --- | --- |
| `authStore` | `aub.auth` | session state machine, hashed PIN, devices, audit events. **Tokens are excluded from persistence on purpose.** |
| `userStore` | `aub.user` | profile, accounts, cards, goals, investments, loans. `applyLedgerEntry` is the *only* balance mutator. |
| `txStore` | `aub.tx` | ledger, beneficiaries, requests. Optimistic entries are patched with the server reference on success and auto-revert on failure. |
| `uiStore` | `aub.ui` | theme, balance visibility, haptics, notifications, idle timeout. |

### Money integrity
Balances are never written by a component. Every money action (`sendTransfer`,
`buyAirtime`, `payBill`, `requestMoney`, `addMoney`) pushes a single
`_optimistic: true` ledger entry, then either patches it to `completed` with the
API reference or removes it. There is exactly one code path that changes a
balance: `applyLedgerEntry`.

### Session model (and why a reload locks)
Access and refresh tokens live **only in memory**. Zustand's `partialize`
deliberately drops them, and a persisted `status: 'authenticated'` is downgraded
to `'locked'` on rehydrate. A page refresh therefore lands on the PIN unlock
screen rather than an open session — the same posture a native banking app takes
when its keychain entry is not presented. This is intended behaviour, not a bug,
and the smoke test is written to navigate client-side for exactly this reason.

---

## The mock service layer

`src/services/api.js` is shaped like a real REST client: latency tiers
(180–420 ms fast, 450–950 ms normal, 1.1–2 s slow), injectable failure rates,
rate limiting, `ApiError(code, status, retryable)`, and offline simulation via
`setOffline`. Every function carries a `// TODO: replace with real API` marker.

Replacing it means changing one file. The contract to preserve:

```js
login({ identifier, pin, rememberDevice, deviceId }) → { user, requiresOtp }
fetchTransactions(userId, { accountId, from, to, category, query, page, pageSize })
  → { items, total, page, pages, hasMore }
sendTransfer / buyAirtime / payBill / requestMoney / addMoney → receipt { id, reference, createdAt }
revealCard(id) → { pan, cvv, expiry, last4, expiresAt }   // 60 s, 5 per 5 min
issueVirtualCard(...) → Luhn-valid PAN
amortise({ principal, rate, years }) → { monthly, total, totalInterest, schedule[] }
prequalify({ income, monthlyDebt, amount }) → fails above 45% DTI
fetchCreditScore(userId) → { score, max: 900, band, factors[5], history[12] }
```

---

## Virtual cards — research behind the issuer panel

The "issue a virtual card" flow compares nine real providers rather than
pretending the market is uniform.

| Provider | Network | Issuance | Ongoing | Best for |
| --- | --- | --- | --- | --- |
| **Privacy.com** | Mastercard | Free (12/mo, Premium $10) | Free (US) | Merchant-locked cards, free trials |
| **Revolut** | Visa | Free | Free | Disposable single-use numbers |
| **Wise** | Mastercard | Free | Free, ~0.41% FX | Multi-currency, mid-market rates |
| **Payoneer** | Mastercard | Free | ~$2.95/mo | Freelancer & export payouts |
| **Pyypl** | Visa | Free | ~$1.99/mo | MENA/Africa, no bank account needed |
| **Brex** | Mastercard | $0 Essentials | $12 Premium/user | Per-employee & vendor cards |
| **Ramp** | Visa | Free | Free, up to 2.5% back | Corporate spend controls |
| **Amex** | Amex | Free | Cardholder-only | Contractors with spend caps |
| **Eno / Citi VAN** | Visa/MC | Free | Existing card required | Existing US cardholders |

The honest caveat is surfaced in-product: **"free" means $0 issuance and $0
maintenance, not $0 funding** — the balance still has to come from somewhere.
Crypto-funded "no-KYC" generators (uCards, RedotPay, Dupay and similar) dominate
SEO results but are not bank-integrated and are deliberately kept out of the
partner list; they appear only as market context.

---

## Brand photography

The app carries a full editorial campaign shot in one visual language — Ghanaian
professionals, deep navy and warm gold:

- **Auth pages** (`/login`, `/signup`, `/verify-otp`, `/forgot-pin`) render the
  hero photograph inside the brand panel behind a navy gradient, so the copy
  stays legible at any size.
- **Every product page** renders a route-matched photo banner through
  `PageHeader` — market trader on Transfer, couple with keys on Mortgage,
  fingerprint macro on Security — with a caption in the brand voice. The
  dashboard and 404 get theirs explicitly. `photoForRoute()` in
  `src/lib/images.js` is the single map, and the smoke test fails if any page
  renders without an image.
- Sources live in `image-sources/` (full-res PNG); the app ships compressed
  `.webp` (29–174 KB each) from `public/images`, loaded lazily with fixed
  aspect clips so layout never shifts.

## Going live on Render

The production home is a Render static site driven entirely by the Render API
(service `aub-bank`, `https://aub-bank.onrender.com`):

- **Build**: `npm ci && npm run build`, publish `dist`, `NODE_VERSION=22`
  (Vite 8 needs Node ≥ 20.19 — Render's older default box fails the build).
- **SPA routing**: one rewrite rule, `/* → /index.html`, so deep links like
  `/transfer` resolve client-side. Same contract as `public/_redirects`
  (Netlify) and `public/vercel.json` (Vercel).
- **Edge headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, immutable caching
  on `/assets/*` (Vite hashes them), one-week caching on `/images/*`.
- **Autodeploy**: every push to `main` rebuilds and publishes automatically.
- `render.yaml` in this repo mirrors all of the above for Blueprint installs
  on any other Render workspace.

Render/CDN HTML can remain on the prior release for up to five minutes. Before
post-deploy tests, ensure `/`, `/login` and `/admin` serve the same new hashed
JavaScript entry. A mixed rollout can otherwise reload an older application
version while switching profiles. Images are lazy-loaded; the browser suite waits
for actual image decoding instead of assuming a fixed 450 ms CDN response.

Post-deploy verification from this repo:

```bash
node scripts/smoke.mjs https://aub-bank.onrender.com --with-signup --skip-idle
node scripts/smoke-admin.mjs https://aub-bank.onrender.com
node scripts/admin-unit.mjs
```

## Verification

```bash
npm run verify           # lint → API tests → build → both browser suites
```

The verification gates cover customer journeys, staff journeys, mock API permission
checks, policy validation, export safety and responsive layouts. The staff suite
also advances the browser clock to verify the configured idle deadline without
waiting several real minutes.

The smoke suite is the real gate: it drives the production bundle in headless
Chromium, so it exercises the same code a browser would.

`scripts/smoke.mjs` drives the real production bundle — the same `dist/` the
preview server serves — and asserts:

- login, signup, forgot-PIN and 404 render; unauthenticated `/` redirects to `/login`
- the **full sign-in journey** (demo profile → PIN → OTP → dashboard)
- all 12 authenticated routes render real content, reached by clicking the app's
  own navigation, with an explicit assertion that the lock screen never appears
- transaction detail modal, transfer review step with the fee line, **virtual card
  issuance with a Luhn check on the generated PAN**, loan pre-qualification
  instalment, mortgage instalment, airtime network detection
- the idle watchdog surfaces "Still there?" and then locks the session, and the
  PIN unlocks it
- **no horizontal overflow** at 390 px, 834 px and 1440 px, plus the mobile
  navigation drawer opens and closes
- zero console errors, page errors or failed requests

The full pass takes about seven minutes because it genuinely waits out the idle
window; `npm run smoke -- --skip-idle` finishes in about 75 seconds.

`--with-signup` onboards a completely new person — a random Ghana Card that
exists nowhere in the seed data, a fresh email, PIN `4821` — and asserts they
reach their own dashboard with a generated `1440…` account. It also checks the
inverse: that *Create account* stays disabled until the terms are accepted.

### What the suite has caught so far

These were real defects found by the browser, not by reading code:

- **The idle auto-logout never fired.** `useIdleLogout` listed its `onLock`
  callback in the effect's dependency array, and `AppShell` hands it an inline
  arrow that changes identity on every render. The shell re-renders roughly
  every twelve seconds on unrelated store updates, so the interval was torn down
  and re-armed with a fresh "last activity" timestamp before it could ever reach
  five minutes. The *"Still there?"* banner still appeared — its state was
  latched — which made the watchdog look healthy. Fixed by reading the callbacks
  through a ref; verified at a 20-second window (warning at 15 s, lock at 20 s).
- **Confetti threw on mount.** A refactor left two dangling identifiers, which
  broke every screen that celebrates a success. `npm run build` passed it.
- **11 px of horizontal scroll at 390 px**, from the recent-transactions rail's
  negative margin plus a topbar that genuinely could not fit five icon buttons.
- **New users never saw their account numbers.** `/signup` was wrapped in
  `RedirectIfAuthed`, but signup establishes its session as the last step — so
  the route bounced to `/` before the handover screen could render. The guard
  now decides once, on arrival, instead of on every auth change.
- **A keyed `AnimatePresence` child** made the mobile navigation drawer
  unopenable — two children with the same key mid-transition. Below `lg` the
  sidebar is hidden, so this would have stranded a phone user on one screen.

### The lint gate

`no-undef` is enabled as an **error**. That matters more than it sounds: Vite
does not type-check JSX, so a typo'd identifier or a stale reference left behind
by a refactor sails through `npm run build` and only detonates at runtime. It
caught exactly that — two dangling identifiers in `Confetti.jsx` that broke every
screen rendering a success burst — before it ever reached a user.

---

## Security posture — what is real and what is demo

**Real in this build:** tokens kept out of persistent storage, PIN stored only as
a hash, masked PANs and account numbers in the UI, a 60-second CVV exposure
window, rate limiting on authentication, idle lock, device tracking, audit trail,
Luhn-valid **simulated** card generation, and a single customer mutation path for balances. Staff views are role-gated in the UI and mock service, not protected by server RBAC.

**Demo-only — must not ship as-is:**
- `DEMO_SIGNING_SECRET` in `src/lib/crypto.js` is a hard-coded client-side
  signing key. Real tokens must be minted server-side and delivered as
  HttpOnly, Secure, SameSite cookies.
- Biometric unlock uses the WebAuthn ceremony's *shape* without a real
  authenticator attestation.
- The OTP code is displayed in the UI so a reviewer can complete the flow.
- Sample data and salted PIN hashes are stored in `localStorage`; in-memory session tokens are excluded. Browser storage can be inspected or altered. A real deployment needs a server database and appropriate encryption/access controls.
- Audit history, device information and banking products are simulated. No deposit protection, bank licence, real card issuance or verified uptime is claimed.

Every one of these is marked with a `// TODO` at the point of use.

---

## Performance

- Every route is `React.lazy` + `Suspense`, so first paint ships the shell only.
- Vendor code is split into `vendor-react`, `vendor-motion`, `vendor-charts`,
  `vendor-state` and `vendor-icons` chunks; Recharts (≈89 kB gz) loads only on
  screens that chart.
- No `import *` from `lucide-react` anywhere — icons are named imports so the
  tree-shaker can drop the rest.
- Impure render reads are eliminated: `useNow` supplies a render-stable clock
  instead of calling `Date.now()` during render.
- No external font or stylesheet requests — the design system is self-contained,
  which also keeps the app working offline.
