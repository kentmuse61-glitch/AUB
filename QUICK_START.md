# AAUB — quick start

AAUB is live at **https://aub-bank.onrender.com**.

## Open these pages

| Page | What it is |
|---|---|
| `/` | Homepage — the platform, security model and dual-currency accounts |
| `/signup` | Request an account (registration is open) |
| `/login` | Sign in |
| `/assistant` | AAUB robot — grounded answers, no account access |
| `/support` | Contact and WhatsApp support |
| `/terms`, `/privacy`, `/security` | Terms, privacy notice, security model |
| `/dashboard` | Your GHS and USD accounts |
| `/dashboard/cards` | Virtual cards |
| `/dashboard/security` | Passkeys and the security log |
| `/admin` | Owner console (requires an authenticator code) |

## What you get once your account is approved

- **GHS and USD accounts**, kept strictly separate — never combined, never
  automatically converted. An indicative rate is shown for information only.
- **Deposits, advances and withdrawals** from `/dashboard/requests`. A
  withdrawal request holds the amount immediately; approval keeps the hold;
  settlement releases it and records the payout reference.
- **Transfers** to another approved AAUB account ID in the same currency.
- **Virtual cards** in either currency (`/dashboard/cards`): issue a standard,
  travel, subscription or single-use burner card, freeze or block it instantly,
  set per-transaction and monthly limits, or lock it to one merchant.
- **Passkey biometrics** (`/dashboard/security`): register your fingerprint,
  face or screen lock, then confirm sensitive actions with one gesture.
- **Security log**: every card reveal, failed PIN, control change and passkey
  use is recorded and cannot be edited.

Card numbers, CVV and PIN are encrypted in a private database schema and are
released only after your card PIN **plus** a biometric confirmation. Five wrong
PINs lock the card for 15 minutes.

## Finish your private owner activation

Your Supabase project and AAUB schema have been checked: the account database
responds, email confirmation is required, and anonymous customer/owner access is
denied. Public customer registration remains closed until you open it.

1. Open **https://aub-bank.onrender.com/owner-setup**.
2. Use **tlbutly@gmail.com** and choose a new unique **AAUB password**, at least
   12 characters. This is not your Gmail or Supabase dashboard password. Accept
   the terms and send the verification email.
3. Confirm the actual AAUB email. If its return URL is unconfigured, privately
   paste your own AAUB confirmation link into **Confirm an AAUB email link** on
   that page. Never send it to chat or support. Only this project's actual link
   is accepted; it must still be verified by Supabase.
4. Sign in at **https://aub-bank.onrender.com/login** with your AAUB password.
5. Set up an authenticator when prompted. Owner controls remain locked until its
   code is verified by Supabase and the database receives an `aal2` session.

If you already have an AAUB Auth account, use its existing password or **Forgot
AAUB password**; submitting activation does not replace an existing password. A
Supabase dashboard login by itself is not an AAUB app account.

The assistant has not created an account, chosen a password, sent an email or
verified mailbox ownership on your behalf. Do not send passwords, confirmation
links, private keys or verification codes in chat.

Supabase's default sender is restricted and rate-limited. If your designated
owner address is not an allowed project-team address, configure real SMTP or the
project team's access in your own dashboard. Do not disable confirmation to get
around delivery. Detailed email/redirect setup is in **START_HERE.md**.

## Apply the v3 migration

Cards and biometrics need
`supabase/migrations/202610160001_aaub_cards_biometrics.sql` applied in the
Supabase SQL Editor. It is additive and idempotent. Until it is applied, the
Cards page shows an upgrade notice and everything else keeps working.

## Robot modes

- **AAUB guide:** available immediately, with source links and navigation
  actions.
- **Optional on-device AI:** open the chip icon. It uses WebLLM, needs
  WebGPU/device memory and a large model download after consent. Model-host or
  network restrictions may prevent the download; the guide remains available.

The chat interface uses **assistant-ui**. Neither mode approves users, edits
balances or sends money. WhatsApp support opens **+233 53 909 6310**; automation
inside WhatsApp is not connected.
