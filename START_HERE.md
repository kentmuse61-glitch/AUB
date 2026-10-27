# Connect your AAUB accounts — no new paid hosting

## Current connection status

- Project **fhmfwnctitkujqycmedl** is reachable with the supplied public key.
- The AAUB SQL is installed (`schema_version: 1`). Anonymous profile reads and owner controls are denied.
- The website uses the public connection settings saved on Render. Public customer registration remains **closed**.
- Email confirmation is required. Actual owner-account creation, email delivery and MFA completion still require the owner; they have not been performed or asserted by the assistant.

**Your next step is https://aub-bank.onrender.com/owner-setup**, not another project or another SQL run. Use the designated owner email, choose an AAUB password, confirm your email and complete the authenticator. If an email link has an unconfigured return address, the owner page can confirm that same project's link privately without bypassing token verification. For invitation/recovery links it routes to password setup.

A Supabase dashboard user is separate from an AAUB application Auth user. If the latter already exists, use its actual password or password recovery. Before outside users, configure redirect URLs, real SMTP delivery and recovery as described below.

The remaining creation/SQL instructions are retained as reference; those project/schema steps are already complete.

---

## Use the robot now

- **Robot:** https://aub-bank.onrender.com/assistant — or click **Robot assistant** in navigation / the large robot button.
- The robot answers from AAUB's own guidance pages. It has no account access and cannot move money.

**Private sign-in is now connected.** Your next step is to create/verify your AAUB Auth account at `/owner-setup`, or sign in with its existing AAUB password. Email verification and the authenticator are still required; there is no hidden CEO PIN.

**Current next step:** activate the designated owner email, confirm the real AAUB email and complete the authenticator. The project/schema/public-settings steps below are completed reference instructions, not steps you need to repeat.

---

## What is ready

- Public AAUB homepage, privacy/terms pages, and support.
- WhatsApp Business support: **+233 53 909 6310**.
- An automated **website** assistant with human handoff.
- Supabase sign-in, email verification, owner MFA, customer review, the GHS/USD ledger, requests, transfers, advances, withdrawals, virtual cards and account support conversations.
- Database security setup designates **tlbutly@gmail.com** as the owner **only after email verification**. Owner operations additionally require an authenticator code.

**Database connected:** your project and schema are installed. Sign-in and owner activation are available; customer registration stays closed. Email delivery and owner completion still need operator verification. There are no shared sample accounts, admin PINs, fabricated OTPs or preset balances.

AAUB holds each customer's funds in separate Ghana cedi (GHS / ₵) and US dollar (USD / $) accounts. The two currencies are never combined and never automatically converted. Every posting is recorded against your account under the AAUB terms of use.

---

## 1. Create your project

1. Open **https://supabase.com/dashboard**.
2. Sign up using **tlbutly@gmail.com** so you control the project and receive its setup messages.
3. Create a **Free** project named **AAUB**. Do not select a paid plan unless you choose to do so later.
4. Choose an appropriate available region and save the database password privately in your password manager. **Do not send it in chat.**
5. Wait for the project to finish provisioning.

No project or paid resource has been created by the assistant on your behalf.

## 2. Apply the database setup

In your Supabase project, open **SQL Editor → New query** and run **all four
migrations, in this order**. Each is additive and safe to re-run.

| Order | File | Adds |
|---|---|---|
| 1 | `supabase/migrations/202610140001_aub_accounts.sql` | Accounts, auth, support, legacy unit ledger |
| 2 | `supabase/migrations/202610140002_ghs_usd.sql` | Separate GHS / USD currency ledger |
| 3 | `supabase/migrations/202610160001_aaub_cards_biometrics.sql` | **Virtual cards, encrypted card secrets, passkeys** |
| 4 | `supabase/migrations/202610240001_aaub_engagement.sql` | **Notifications, travel notices, saved recipients, standing orders, spending reports, statements** |

Use a new project or review each migration before applying it to an existing
one. They create only `aub_` account tables/functions and the private
`aub_private` schema. No sample customer or balance is inserted. Registration
stays closed by default.

The migrations add database access policies, role-checked functions, balanced
ledger posting, anti-overdraft checks, retry protection, customer approval,
credit requests, private support messages, AES-encrypted card secrets, PIN
lockout, passkey storage, customer notifications, travel notices, saved
recipients, standing orders, spending reports and statements. Direct customer
writes to balances, roles, card secrets, notifications or audit records are
never granted — every mutation goes through a role-checked function that also
honours the maintenance gate.

> **If you have already applied migrations 1 and 2**, run 3 and then 4. Until
> they are applied, the app shows an upgrade notice on the Cards page and every
> other feature keeps working. `aub_health` reports `schema_version` plus a
> `*_ready` flag per capability — `cards_ready`, `biometrics_ready`,
> `notifications_ready`, `recipients_ready`, `standing_orders_ready`,
> `travel_ready`, `spending_reports_ready`, `statements_ready` — and the UI gates
> each feature on its own flag, so a deployment never advertises something the
> database cannot honour.

## 3. Send only the public connection settings

Open your project's **Connect** dialog (or **Settings → API**).

Send these two values:

```text
Project URL: https://YOUR-PROJECT.supabase.co
Public publishable key: sb_publishable_...
```

The older **anon** key is also supported. Do **not** send any of these:

- `sb_secret_...` or a service-role key
- database password or connection string
- your Gmail password
- SMTP password or private API credentials

The project URL and publishable key are intentionally public. They do not grant staff power: database permissions do. I can then configure the existing Render site with:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Only these public settings enter the website bundle. The build rejects private Supabase keys.

## 4. Configure account URLs and real email verification

In **Authentication → URL Configuration**, set:

```text
Site URL: https://aub-bank.onrender.com/auth/callback
Redirect URLs:
  https://aub-bank.onrender.com/auth/callback
  https://aub-bank.onrender.com/reset-password
```

Keep **Confirm email enabled** and require a strong account password (at least 12 characters). Configure authenticator/TOTP enrollment and verification in the MFA settings.

**Before accepting outside customers, configure custom SMTP in Supabase.** Its default email sender is restricted to project-team addresses, is heavily rate-limited, and is not intended for public customer authentication. It may be enough for your first owner invitation if this Gmail address is a project-team member; it is not enough to promise delivery to real external users.

Choose a transactional email provider you control and enter its private SMTP credentials **directly in Supabase's Authentication → SMTP settings**, not in this chat or frontend code. Provider fees, free-tier limits and sender-domain verification are your choice. No additional paid email service has been activated.

Official instructions:
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/auth-mfa

Test verification and password recovery with an external address before opening registration. Configure email rate limits and abuse protection. Do not disable email confirmation to work around delivery problems.

## 5. Activate your owner account

After the site's public project settings are connected:

1. In **Authentication → Users**, invite **tlbutly@gmail.com**.
2. Open the actual invitation email in your Gmail inbox. This proves mailbox access; simply typing the address never grants ownership.
3. The link opens the AAUB callback page. Set a new, unique **AAUB account password**—not your Gmail password.
4. Continue to **https://aub-bank.onrender.com/admin**.
5. Choose **Set up my authenticator**, scan the QR with your authenticator app, and enter its current six-digit code.
6. Owner records and controls unlock only after the provider verifies that code.

If this email already has a verified Supabase Auth user in the project, the migration bootstraps its owner role. If an invitation encounters an existing account, use the actual password-recovery email rather than inventing another owner account or manually bypassing verification.

Keep access to your Supabase project and arrange recovery for your authenticator before launch. Losing the factor requires controlled recovery through the project operator; there is no public backdoor PIN.

## 6. Open registration only when ready

In **Owner → Settings**, open customer registration after:

- owner sign-in and MFA work;
- external verification and password-recovery emails arrive;
- database permission checks and customer isolation have been tested in your project;
- backups/recovery, capacity, support and monitoring are appropriate;
- the operator's business/privacy information and any applicable legal requirements have been reviewed.

A Supabase Free project is a starting point, not a bank-grade uptime or backup guarantee. Review its actual plan limits before relying on it for public accounts.

Customers verify their email, then remain **pending** until you approve them. Approval creates a zero-balance GHS and USD account. You can fund the treasury, allocate funds to approved users, decide deposit, advance and withdrawal requests, and reply to their account support conversations.

No browser-stored records from the old app are imported or trusted as real balances or roles.

## WhatsApp: what works now

The public button opens **https://wa.me/233539096310** with a generic greeting. Website assistant conversations are not automatically forwarded there.

The automated guidance runs **on the website**. Replies inside the WhatsApp Business phone app are handled there. A full automated WhatsApp bot requires an approved WhatsApp Business Platform/Cloud API provider and server-side credentials. That connection has not been created, and no messaging fees have been authorized.

---

## Verification

```bash
npm ci
npm run lint
npm test                 # PostgreSQL permission/ledger tests, isolated from real customer data
                         # plus the external reference-data suite (recorded responses,
                         # resilience and privacy contracts)
npm run build
npm run preview
npm run smoke             # public homepage + closed-registration/security gates
```

The SQL test database contains test fixtures only. There is no test-data or credential fallback in the public application.

**Current activation status: database connected; owner must create/verify the AAUB account and complete MFA. Customer registration remains closed.**
