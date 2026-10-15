# AUB — robot and staff evaluation

## Open these pages

**Robot:** https://aub-bank.onrender.com/assistant

**Staff evaluation:** https://aub-bank.onrender.com/training

You can also click **Robot assistant**, **Staff evaluation**, or the visible gold robot on the homepage.

## Practice the banking workflow now

This is public staff evaluation, not a verified bank login. **Use fictional nicknames and test amounts only. Do not collect cash or enter real customer details.**

1. In **Customers & approval**, create **Customer A**.
2. Approve the practice account and give a review reason.
3. In **Cash deposit practice**, choose Customer A, enter a test amount and a unique **EVAL-** receipt. Confirm that it is simulated, then record it.
4. Approve the pending deposit. Both practice till and customer total increase.
5. Use **Switch to a customer** to open Customer A's view. Request a test withdrawal. The amount is held immediately.
6. Switch back to **Practice staff view → Withdrawals & holds**.
7. Approve the request: it remains **not paid**. Reject to release the hold, or record a **simulated settlement** with a practice method and EVAL- reference.

No payout provider or actual bank account is used. Test records are saved only in your browser and can be reset. Exports are marked as evaluation.

## Why your real admin/CEO login is closed

The Supabase project and AUB schema are now connected. Designating **tlbutly@gmail.com** still does not create a password or prove mailbox ownership. See **OWNER_SIGN_IN.md** to configure callback URLs and complete the actual owner invitation and authenticator. The practice persona switch does not grant access to real customer records.

**For a fresh installation only (already completed for this project):**

1. Create a **Free Supabase project** at https://supabase.com/dashboard.
2. In its SQL Editor, run `supabase/migrations/202610140001_aub_accounts.sql` from this project.
3. Send only the **Project URL** and **public publishable key**. Then complete the owner email invitation and authenticator setup.

Do not share a Gmail/database password, service-role key, private API key or verification code. Full instructions, including email delivery, are in **START_HERE.md**.

The connected account code currently represents non-redeemable AUB credits. Do not convert those records into real cash deposits. Real cash banking would require the proper authorized institution, a separately reviewed cash ledger, operational controls and connected settlement methods.

## Robot modes

- **AUB guide:** available immediately, with source links and navigation actions.
- **Optional on-device AI:** open the chip icon. It uses WebLLM, needs WebGPU/device memory and a large model download after consent. Model-host/network or human-verification restrictions may prevent download; the guide remains available. Sandbox generation was not verified because the model host requested human verification.

The chat interface uses **assistant-ui**. Neither mode approves users, edits balances or sends money. WhatsApp support opens **+233 53 909 6310**; automation inside WhatsApp is not connected.
