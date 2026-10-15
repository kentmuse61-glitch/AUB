# AUB account platform

A mobile-first public homepage and Supabase-backed account platform for **non-redeemable AUB credits**. These units have no cash value. This is not a licensed banking service, a real-money deposit account, or a payment-card issuer.

## Current status

The user's Supabase project is now reachable and the AUB schema is installed. Public `aub_health` responds with schema version 1 and customer registration remains closed. Anonymous profile reads and owner RPC access are denied. The public project settings are saved on the existing Render service; no private Supabase key or database password is included in the frontend.

Sign-in supports actual invited/verified accounts. Database installation does not establish an owner password, prove email ownership or satisfy MFA. The owner's invitation/email/authenticator steps must be completed by the user; no owner session has been verified by the assistant. See **OWNER_SIGN_IN.md** for the exact project links and callback URL settings. No account, invitation or verification email was automatically created/sent during activation checks.

The staff evaluation and robot remain available independently. The connected account code still uses non-redeemable AUB credits; no real-cash banking or payout method has been activated. No new paid hosting or messaging service was provisioned.

## Visible robot and staff evaluation

- **`/assistant`** is the full AUB robot page. A large animated robot launcher and homepage shortcut open its conversation drawer; the public navigation also links to it.
- Uses the actual **@assistant-ui/react** and **@assistant-ui/react-markdown** packages from https://github.com/assistant-ui/assistant-ui (MIT), not an iframe or copied screenshots.
- Optional browser inference uses **@mlc-ai/web-llm** from https://github.com/mlc-ai/web-llm (Apache-2.0), with a dedicated worker. The SDK/worker/model do not load on homepage or guide use. The visitor must consent before an opt-in model download.
- Guide mode uses source-bound platform articles, conversation context, allowlisted navigation cards, streaming display, cancellation, retry, copy and a new-conversation control. It is labelled guidance, not presented as an activated language model.
- On-device AI needs WebGPU and a large model download/device memory. A model host may require human verification; failures keep the guide available and do not claim that AI was activated. No automatic CAPTCHA bypass, untrusted mirror or paid-provider fallback exists.
- No conversation is sent to an AI hosting service. Model hosts receive asset requests when opted in; chat is held in memory. The robot has no private account or financial mutation tools. Sensitive input is not forwarded to the optional model.
- Actual model generation could not be verified in the sandbox because the model host returned a human-verification challenge. UI, consent, unsupported-device handling, failure reporting and guide behavior are tested; do not describe inference as verified on every device.
- Upstream notices are included in **public/THIRD_PARTY_NOTICES.txt**.

**`/training` is an explicit, public staff-evaluation workspace, not a private bank login.** The user selected staff-only cash-workflow evaluation. A separate Supabase-backed account path is now configured; evaluation personas never authorize it. It uses fictional customer nicknames and local test funds only. Practice persona switching does not alter Supabase authentication or grant any real role.

Practice flow: create fictional customer → approve access → record unique EVAL- receipt → approve deposit → switch to customer → request withdrawal/hold → staff approve (not paid) → reject/release or explicitly record simulated settlement. Methods and references are evaluation-only. No real cash is accepted, no real payout occurs and no data is posted to Supabase. Test exports are visibly marked. Integer cents, balanced postings, duplicate receipt/settlement prevention and hold consistency are checked; local storage is not a production ledger.

`aub.staff-evaluation.v1` holds only these fictional local records. Never import them as real deposits or liabilities. Private customer/owner routes require actual verified account sessions; a practice persona is never accepted as authentication. Customer self-registration remains closed until the owner opens it.

## Stack

React 19 + Vite + Tailwind CSS + shadcn/ui-style primitives + Framer Motion + Zustand + React Router + TanStack Query + Supabase Auth/Postgres + lucide-react + sonner. JavaScript/JSX, no TypeScript. Route pages are lazy-loaded. Display preferences and the explicitly fictional staff-evaluation book may persist locally; real customer records, real wallet data, chat transcripts and auth sessions do not.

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
| `npm test` | Isolated PostgreSQL checks plus fictional-ledger/robot-safety checks |
| `npm run smoke:robot -- http://localhost:4190` | Robot conversation, consent, staff deposit/withdrawal journey and responsive checks |
| `npm run smoke -- http://localhost:4190` | Browser checks for the public pre-connection launch state |
| `npm run verify` | Lint, database tests, build and browser checks (preview must be running) |

## Configuration

For this deployed project the public values are saved on Render. Do not reinstall SQL or create a different project just because the owner has not completed an invitation yet.


Copy `.env.example` to `.env.local` for local work. In Render, set the same **public** values and rebuild:

```text
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Legacy anon keys work too. Private `sb_secret_` or service-role keys are never needed in the browser. The build rejects them. No project URL, key or fake response is invented as a fallback.

Apply **supabase/migrations/202610140001_aub_accounts.sql** in the user's own project. Enable confirmed email, configure redirect URLs and MFA, and set up real SMTP delivery before external signups. Registration starts closed at the database trigger as well as in the UI.

## Owner access

The SQL/database and public connection are verified. Complete the actual owner invitation and callback/MFA setup using **OWNER_SIGN_IN.md**; the assistant cannot verify an inbox or authenticator on the user’s behalf.


The designated owner is **tlbutly@gmail.com**. A Supabase Auth identity must actually have a confirmed matching email before the database grants the owner role. Owner RPCs and cross-customer reads also require signed-token authenticator assurance `aal2`. Customer-supplied signup metadata cannot set a role or approved status.

The real account path has no shared admin PIN, displayed sign-in OTP, seeded account, fabricated PAN or preloaded balance. The separate staff-evaluation path is publicly labelled and cannot authorize real accounts. The previous browser-only implementation has been removed; historical versions remain in Git, not as an application fallback. Old local financial/authentication records are cleared when the new site loads.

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

## Connected-project release checks

With a preview running on port 4173 and the public settings in `.env.local`:

```bash
npm run smoke -- --connected
npm run smoke:robot -- --connected
npm run smoke:activation
```

The activation checks are read-only: they verify schema health, anonymous access denial, email-confirmation configuration, sign-in/closed-signup UI, invitation guidance and callback safety. They do not create customer accounts, send email or claim that an actual owner has signed in.
