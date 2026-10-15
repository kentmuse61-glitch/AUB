# AUB GHS / USD account platform

## Current activation status

The app uses Ghana cedi (**GHS / ₵**) and US dollar (**USD / $**) denominations, never a combined GHS/USD total. Staff evaluation supports both currencies immediately. The additive private currency ledger upgrade is in `supabase/migrations/202610140002_ghs_usd.sql`; existing unit records are preserved and never converted into currency. New GHS/USD accounts start at zero.

At the last read-only check the live database remained schema version 1 and `registration_open=false`. The assistant has only the public API key, not a signed-in MFA owner session or SQL-management authority. **Do not describe registration or the new private currency ledger as opened/applied until `aub_health` confirms it.**

The verified owner can open registration in **Owner Settings → Open customer registration → Save system policy**. Alternatively the authenticated project operator can run **OPEN_CUSTOMER_REGISTRATION.sql**. **APPLY_CURRENCIES_AND_OPEN_REGISTRATION.sql** combines the additive currency upgrade and that explicit registration action for one SQL Editor run. Public signup still requires email verification and owner approval; it does not grant customers staff powers.

Owner **evaluation** funding/allocation has no configured business ceiling after the new migration. It uses finite, exact PostgreSQL decimal values serialized as strings, with no floating-point balance edits. Infinity/NaN are rejected. Customer availability, withdrawal holds, currency isolation, MFA, permissions, idempotency and audit controls remain. Digital ledger entries do not create unlimited real cedis/dollars. No actual cash, bank payout or FX adapter is connected.

The previous public signup policy remains in effect until an actual privileged save/SQL execution. There is no fake frontend switch or anonymous-admin bypass.

## Currency upgrade and legacy safety

- Additive tables: `aub_money_accounts`, `aub_money_transactions`, `aub_money_entries`, `aub_money_requests`, `aub_money_advances`.
- Every record/transaction carries GHS or USD; source/destination currency must match.
- Accounts include total, held and available amounts. Withdrawal requests reserve the selected currency immediately; approval is not settlement.
- Settlement needs owner MFA, an evaluation-only method/reference and explicit test confirmation. No money is sent.
- Owner snapshots format exact large decimal strings; unsafe large values are not plotted as approximate financial totals.
- Existing original wallet, transaction and request tables remain unchanged. They are not labelled as GHS/USD. Private profile/support/access review stays available while currency operations wait for the upgrade.
- When installed, `aub_health` returns schema version 2, `currencies:['GHS','USD']`, `test_funds:true` and `owner_allocation_cap:null`.

## Run and verify

```bash
npm ci
npm run lint
npm test
npm run build
npm run preview
npm run smoke -- http://localhost:4173 --connected
npm run smoke:robot -- http://localhost:4173 --connected
npm run smoke:currencies -- http://localhost:4173
```

Tests include PostgreSQL role/MFA checks, currency isolation, exact decimals, legacy preservation, test-ledger holds and browser workflows. Test Auth/JWT fixtures are isolated; release tests do not create accounts or send email.

## Stack and configuration

React/Vite, JSX, Tailwind primitives, Framer Motion, Zustand, React Router, React Query, Recharts, Supabase Auth/Postgres and lucide-react. Use only `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_PUBLISHABLE_KEY` in the browser. The build rejects private Supabase keys. Session tokens stay in memory, not localStorage.

Auth/owner setup: **OWNER_SIGN_IN.md**. Supabase organization login is separate from the AUB application account. Owner email verification and authenticator proof must be performed by the actual user.

## Robot and support

Visible robot: `/assistant`; original animated artwork plus actual `@assistant-ui/react` / `@assistant-ui/react-markdown` packages from https://github.com/assistant-ui/assistant-ui (MIT). Optional browser language-model integration uses `@mlc-ai/web-llm` from https://github.com/mlc-ai/web-llm (Apache-2.0). Guide mode works without downloading the model. Local AI requires consent, WebGPU/device memory and large model assets. Model-host human-verification restrictions prevented inference testing in the sandbox; no CAPTCHA bypass, untrusted mirror or paid fallback is used. Notices are in `public/THIRD_PARTY_NOTICES.txt`.

The robot has no financial mutation tools or private account access. Conversations stay in tab memory. WhatsApp support opens **+233 53 909 6310** with human handoff only; WhatsApp-side automation is not connected.

## Staff evaluation

`/training` is publicly and clearly labelled test-only. Fictional customers share identities across separate GHS/USD books; no FX conversion occurs. Previously stored practice GHS records remain GHS and USD starts at zero. Records persist locally under `aub.staff-evaluation.v1` with storage version 2; they are not a secure customer database or proof of funds. Real customer information and physical cash must not be entered/collected there.

## Hosting

https://aub-bank.onrender.com · existing Render static site, Node 22, build `npm ci && npm run build`, publish `dist`, SPA rewrite, complete blueprint security headers and no-store HTML rules. Hashed scripts retain immutable cache headers. Preserve all header rules when updating; the default API list is paginated.

No new paid hosting or AI/email/messaging service was provisioned. No bank licence, deposit protection, legal tender issuance, usable payment card, real cash payout or verified uptime is claimed.

## AUB-branded email verification

The website verification route is `/verify`. Login/signup/recovery copy was simplified; repeated technical/setup notices were removed from normal customer sign-in. MFA, session expiry, RLS and evaluation-funds disclosure were not disabled.

`supabase/email-templates/` contains AUB HTML and subjects for signup, invitation, recovery and magic-link messages. These use the provider's real TokenHash placeholder in an AUB URL fragment, not a fake verification code. The page removes proof parameters from the address and waits for explicit confirmation before consuming the token, reducing link-scanner/pre-fetch problems. No email is marked confirmed from URL type metadata alone. Legacy provider links remain supported.

**Hosted templates have not been changed by the frontend deployment.** Applying the templates requires the user's authenticated dashboard at `https://supabase.com/dashboard/project/fhmfwnctitkujqycmedl/auth/templates`. Add `/verify` to allowed Auth redirect URLs; preserve existing callback/recovery paths. The public key cannot modify these settings. Sender From branding requires the operator's own verified SMTP sender; no domain, paid sender or auth-domain add-on was purchased.

Use **AUB_AUTH_EMAIL_SETUP.html** (local copy helper) and **supabase/email-templates/README.md**. Full external email delivery and real inbox verification must be tested after saving the hosted templates. Automated tests never create a user or send email and do not claim to verify real inbox delivery.

`npm run smoke:branding -- [baseURL]` checks concise copy, layouts, form safety, missing/invalid branded links, no auto-consumption and controlled error handling. Its test token and mocked provider response are isolated QA fixtures, not runtime authentication shortcuts.

Email requests retain the existing `/auth/callback` return target for compatibility until the operator saves the hosted templates. The new AUB templates independently use `/verify` and the real token hash; this avoids making existing mail flows depend on a not-yet-updated redirect allowlist.
