# AAUB — All Africans Union Bank

**One continent. One bank.** AAUB is a verified account platform with separate
Ghana cedi (**GHS / ₵**) and US dollar (**USD / $**) balances, AAUB-issued
virtual cards, and passkey biometric security.

> **Live and operating.** AAUB runs a verified account service with separate
> GHS and USD balances, AAUB-issued virtual cards and passkey biometric
> security. Cards settle against the same double-entry ledger as a transfer.
> Services are provided subject to the AAUB terms of use.

---

## What AAUB provides

| Capability | Where | Notes |
|---|---|---|
| Verified email accounts | `/signup` | Owner-reviewed approval; no self-approval |
| Separate GHS & USD accounts | `/dashboard` | Never combined, never converted |
| Internal transfers | `/dashboard/transfer` | Same-currency only, double-entry |
| Deposits / advances / withdrawals | `/dashboard/requests` | Holds reserve funds immediately |
| **Virtual cards** | `/dashboard/cards` | 4 types, freeze/block/close, limits, merchant lock, travel notices |
| **Passkey biometrics** | `/dashboard/security` | WebAuthn step-up for sensitive actions |
| **Authenticator app** | `/dashboard/security` | TOTP second factor; the server-verifiable path to `aal2` |
| **Notifications** | `/dashboard/insights` | Per-customer alerts for money, cards, security and low balance |
| **Spending reports** | `/dashboard/insights` | By merchant category and by month |
| **Statements** | `/dashboard/insights` | Any period up to two years; CSV download |
| **Saved recipients** | `/dashboard/payments` | Address book, resolved live on every send |
| **Standing orders** | `/dashboard/payments` | Scheduled transfers, settled on sign-in |
| Security log | `/dashboard/security` | Append-only; every reveal and decline recorded |
| Owner console | `/admin` | Requires authenticator code (aal2) |
| Robot assistant | `/assistant` | Grounded, no account access, no money tools |

## Schema versions

| Version | Feature | Migration |
|---|---|---|
| 1 | Legacy unit wallets, auth, support | `202610140001_aub_accounts.sql` |
| 2 | GHS/USD currency ledger | `202610140002_ghs_usd.sql` |
| 3 | **Virtual cards, encrypted secrets, passkeys** | `202610160001_aaub_cards_biometrics.sql` |
| 4 | **Notifications, travel, recipients, standing orders, reports, statements** | `202610240001_aaub_engagement.sql` |

`aub_health` reports the live `schema_version` plus `cards_ready`,
`biometrics_ready`, `notifications_ready`, `recipients_ready`,
`standing_orders_ready`, `travel_ready`, `spending_reports_ready` and
`statements_ready`. The UI gates each feature on those flags, so a deployment
never advertises a capability the database cannot honour.

### Applying the upgrades

Run these once each in the Supabase SQL Editor, in order:

1. `supabase/migrations/202610160001_aaub_cards_biometrics.sql`
2. `supabase/migrations/202610240001_aaub_engagement.sql`

Both are **additive and idempotent** — safe to re-run, they convert nothing and
renumber nothing. Until they run, the live schema stays at v2 and the card,
biometric and engagement features stay gated off.

### How scheduled money moves

A static site has no background worker, so standing orders are settled lazily:
`aub_currency_customer_snapshot()` calls `aub_private.standing_orders_settle()`,
which runs every due order inside the caller's transaction. It is idempotent
because `next_run` advances past today, and it is skipped entirely while
maintenance is on, so an operator freeze genuinely stops money moving.

---

## Security model

**Dual-currency ledger.** Every balance, hold, deposit, transfer, card spend and
advance carries its own currency. Source and destination currency must match;
there is no automatic conversion. All amounts are exact PostgreSQL decimals
serialized as strings — never JavaScript floats. Infinity/NaN are rejected.

**Double-entry integrity.** Each transaction posts exactly two entries summing
to zero, enforced by a deferred constraint trigger. Ledger entries, transactions
and audit rows are immutable (`APPEND_ONLY_RECORD`). Idempotency keys make
retries safe without double-debiting.

**Virtual card secrets.** `aub_cards` (public, RLS) holds only non-secret
metadata — status, limits, controls, last four digits, expiry. The PAN and CVV
live in `aub_private.card_secrets`, **encrypted at rest with pgcrypto AES**, with
a bcrypt PIN hash. That schema is revoked from `anon` and `authenticated`, so no
SELECT policy can ever expose it.

Secrets are released **only** by `aub_card_reveal()`, which requires:

1. the caller owns the card,
2. the correct card PIN — five wrong attempts lock the card for 15 minutes,
3. a per-day rate limit,
4. **and** writes a security event on every attempt, success or failure.

The browser additionally requires a **fresh WebAuthn biometric step-up** before
it will call reveal, so a stolen session still cannot read a PAN. A failed reveal
returns an explicit `ok:false` envelope rather than raising, so the audit row
survives the rollback.

**Biometrics (WebAuthn).** Real ceremonies driven by server-issued challenges:
`aub_passkey_challenge` → `navigator.credentials.create()/get()` → the
signature is **genuinely verified in the browser** against the stored COSE public
key (ES256/RS256) over `authenticatorData || SHA-256(clientDataJSON)`, including
an origin check and the user-verification flag. Biometric data never leaves the
device. Passkeys are origin-bound and cannot be phished.

**Step-up scope.** Revealing card details, resetting a card PIN and large
transfers require a fresh biometric confirmation (120-second tab-lifetime
receipt). Owner actions additionally require an authenticator code (aal2).

**Sessions.** Auth tokens stay in memory, never localStorage. Sessions end after
five minutes of inactivity. Legacy browser-only financial and auth state is
removed on boot.

**Card declines are recorded, not swallowed.** Frozen, expired, over-limit,
merchant-locked and insufficient-funds attempts all persist a declined row and a
security event.

---

## Run and verify

```bash
npm ci
npm run lint          # oxlint — 0 warnings, 0 errors
npm test              # 131 checks: ledger, currencies, branding, cards,
                      # engagement, external reference data, Luhn
npm run build
npm run preview       # then, in another shell:
npm run smoke -- http://localhost:4173 --connected
npm run smoke:currencies -- http://localhost:4173
```

`npm test` runs an isolated PGlite PostgreSQL fixture (with pgcrypto) covering
roles, MFA, registration triggers, balanced postings, currency isolation,
legacy preservation, card issuance, PIN lockout, spend declines, passkey
lifecycles and snapshot contents — plus a SQL-vs-browser Luhn cross-check so a
server-issued PAN is never rejected by the client.

`scripts/test-external.mjs` covers the public reference-data layer with recorded
responses, so a provider changing its shape fails here rather than in front of a
customer. It also pins the resilience contract: a provider that is down, slow,
returns 404, returns JSONP, returns malformed JSON or answers with a
non-finite number must yield `null` — never an exception, and never `0.00`.

Tests use isolated Auth/JWT fixtures. **No release test creates an account,
sends email, or uses a live verification token.**

## External reference data

AAUB has no server tier, so a few public, keyless services are called directly
from the browser. They are all listed in `src/portal/lib/external.js` and shown
to the customer on the Security page, with what each one is sent:

| Source | Used for |
| --- | --- |
| Exchangerate.dev | Indicative GHS/USD rate (the reference floor in `currency.js` is the fallback) |
| GeoJS | Approximate location of the current session |
| ipwho.is | Network owner and timezone of the current session |
| HackMyIP | VPN / proxy / datacenter risk for the current session |
| Nager.Date | Public holidays, to pick the next settlement day |
| Nominatim | Resolves a travel destination to a city and country |
| Open-Meteo | Current weather at a travel destination |
| Graph Countries | Capital, currency and language of a destination |
| MathJS | Evaluates arithmetic typed into the amount helper |
| Waldrand Avatar | Deterministic avatar from a hashed user id |

Three rules are load-bearing, and a change that breaks any of them is a defect:

1. **Nothing here is authoritative.** Balances, holds, ledger entries and card
   settlements come only from PostgreSQL. External values are labelled
   indicative and never written to the ledger.
2. **The bank must never break.** Every call has a timeout, is cached, and
   returns `null` on failure. A dead third party removes one hint from one
   panel; it cannot block a payment, a card issue or a transfer.
3. **No customer data leaves.** Requests carry only what the customer typed or
   what the browser already knows about itself. No account number, name,
   balance, PAN or token is ever sent, and the avatar seed is hashed first.

Adding a source means one registry entry and one wrapper; no other file may call
`fetch()` directly.

## Configuration

Only two public variables are bundled, and the build **rejects** a private
Supabase key:

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Set them in the Render dashboard (or a local `.env`, which is gitignored).

## Stack

React 19 / Vite, Tailwind, Framer Motion, Zustand, React Router, React Query,
Recharts, Supabase Auth + Postgres (RLS), lucide-react.

Robot: `@assistant-ui/react` (MIT) plus `@mlc-ai/web-llm` (Apache-2.0) for
optional on-device AI that requires explicit consent and WebGPU. The robot has
**no financial mutation tools and no private account access**; conversations
stay in tab memory. See `public/THIRD_PARTY_NOTICES.txt`.

## Hosting

https://aub-bank.onrender.com — Render static site, Node 22, build
`npm ci && npm run build`, publish `dist`, SPA rewrite, full security headers,
no-store HTML rules and immutable caching for hashed assets. Blueprint in
`render.yaml`.

## Support

WhatsApp **+233 53 909 6310** — human handoff only. WhatsApp-side automation is
not connected. AAUB will never ask for your password, PIN, an authenticator
code, a full card number, a CVV or a government ID document.
