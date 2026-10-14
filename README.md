# AUB account platform

A mobile-first public homepage and Supabase-backed account platform for **non-redeemable AUB credits**. These units have no cash value. This is not a licensed banking service, a real-money deposit account, or a payment-card issuer.

## Current status

The homepage, WhatsApp Business link and automated website guidance are ready. The user has not created the Supabase project yet. **Registration and private sign-in are closed** until the project, database migration and authentication settings are connected. No paid resources have been provisioned.

See **START_HERE.md** for the owner's activation steps.

## Stack

React 19 + Vite + Tailwind CSS + shadcn/ui-style primitives + Framer Motion + Zustand + React Router + TanStack Query + Supabase Auth/Postgres + lucide-react + sonner. JavaScript/JSX, no TypeScript. Route pages are lazy-loaded. Display preferences may persist locally; customer records, wallet data and auth sessions do not.

## Start

```bash
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run build` | Production static website in `dist/` |
| `npm run preview` | Production preview on 0.0.0.0:4173 |
| `npm run lint` | Undefined identifiers, hooks and source checks |
| `npm test` | Isolated PostgreSQL tests of the actual migration, permissions and ledger |
| `npm run smoke -- http://localhost:4173` | Browser checks for the public pre-connection launch state |
| `npm run verify` | Lint, database tests, build and browser checks (preview must be running) |

## Configuration

Copy `.env.example` to `.env.local` for local work. In Render, set the same **public** values and rebuild:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Legacy anon keys work too. Private `sb_secret_` or service-role keys are never needed in the browser. The build rejects them. No project URL, key or fake response is invented as a fallback.

Apply **supabase/migrations/202610140001_aub_accounts.sql** in the user's own project. Enable confirmed email, configure redirect URLs and MFA, and set up real SMTP delivery before external signups. Registration starts closed at the database trigger as well as in the UI.

## Owner access

The designated owner is **tlbutly@gmail.com**. A Supabase Auth identity must actually have a confirmed matching email before the database grants the owner role. Owner RPCs and cross-customer reads also require signed-token authenticator assurance `aal2`. Customer-supplied signup metadata cannot set a role or approved status.

There is no shared admin PIN, displayed sign-in OTP, seeded account, fabricated PAN or preloaded balance. The previous browser-only implementation has been removed; historical versions remain in Git, not as an application fallback. Old local financial/authentication records are cleared when the new site loads.

## Routes

Public:
- `/` — homepage
- `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`
- `/support`, `/terms`, `/privacy`, `/security`

Approved/pending customer account:
- `/dashboard` — balance/status and recent records
- `/dashboard/transfer` — approved customer-to-customer credit transfer
- `/dashboard/requests` — top-up, advance, return requests; outstanding advance repayment
- `/dashboard/transactions` — signed ledger movements and CSV
- `/dashboard/profile` — minimum contact details
- `/dashboard/support` — private account conversations

Verified owner plus MFA:
- `/admin` — oversight
- `/admin/customers` — approve/reject/suspend/restore
- `/admin/treasury` — issue non-cash units and allocate available treasury credits
- `/admin/credit` — approve/decline internal-unit requests
- `/admin/ledger` — recorded movements
- `/admin/support` — private customer conversation inbox and replies
- `/admin/security` — server-side action history and export
- `/admin/settings` — registration, maintenance and announcement

Old payment-card, mortgage, airtime and bill-settlement routes cannot return fabricated products. They explain that external financial services are not connected. Relevant old account paths redirect to the new account routes.

## Ledger and permissions

- PostgreSQL exact decimals, account row locks and non-negative customer/treasury balances.
- Exactly two balanced entries per transaction, enforced by a deferred database constraint trigger.
- Actor-scoped idempotency keys and duplicate approval protection.
- Only owner issuance can create internal supply; treasury allocations debit existing inventory.
- Credit returns move units back to the treasury, not to a cash payout service.
- Advances create an outstanding internal-unit record; repayment reduces it once.
- No direct client writes to wallet balances, roles, transaction entries or audit history.
- Row-level policies limit customer reads; security-definer RPCs explicitly authorize the caller and use a fixed empty search path.
- Suspended/unapproved accounts and maintenance policy block customer writes.
- Server timestamps and actor identifiers record decisions.
- Append-only triggers reject updates/deletes to posted transactions, entries and audit history. Database infrastructure administrators retain underlying privileged powers.
- Support conversations are checked by ticket ownership and owner MFA; replies poll every five seconds.
- Authentication sessions are held in memory, not localStorage, and end on reload/inactivity.

The local PGlite test harness supplies Auth/JWT fixtures to test database permissions. It does not validate real Supabase email delivery, provider JWT signatures or an enrolled authenticator. Those require the owner's project and end-to-end activation checks before opening registration.

## Support

Public WhatsApp Business number: **+233 53 909 6310**.

The site assistant provides deterministic automated account guidance, identifies itself and offers human handoff. It cannot approve users or mutate balances. It does not send conversations to WhatsApp automatically. The WhatsApp Business phone app alone does not supply Cloud API automation. No external AI, WhatsApp API credential or paid messaging provider is connected.

## Deployment

Existing static site: **https://aub-bank.onrender.com**. Build `npm ci && npm run build`, publish `dist`, Node 22, SPA rewrite to `/index.html`. The Render service and `render.yaml` retain the security headers and hashed-asset/image caching.

Public/account/auth HTML paths now use explicit `no-store, max-age=0, s-maxage=0` rules, while hashed assets retain immutable caching. An already-cached response from before these rules can still take up to five minutes to expire. Verify all public, customer and owner entry paths serve the current script before release checks.

```bash
node scripts/smoke-portal.mjs https://aub-bank.onrender.com
```

Do not represent AUB credits as Ghana cedis, bank deposits, redeemable currency or proof of real funds. Configure backups, recovery, email abuse protection, operational monitoring and the applicable legal/privacy requirements before accepting real users.
