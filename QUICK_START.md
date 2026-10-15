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

## Finish your private owner activation

Your Supabase project and AUB schema have now been checked: the account database responds, email confirmation is required, and anonymous customer/owner access is denied. Public customer registration remains closed.

1. Open **https://aub-bank.onrender.com/owner-setup**.
2. Use **tlbutly@gmail.com** and choose a new unique **AUB password**, at least 12 characters. This is not your Gmail or Supabase dashboard password. Accept the terms and send the verification email.
3. Confirm the actual AUB email. If its return URL is unconfigured, privately paste your own AUB confirmation link into **Confirm an AUB email link** on that page. Never send it to chat or support. Only this project's actual link is accepted; it must still be verified by Supabase.
4. Sign in at **https://aub-bank.onrender.com/login** with your AUB password.
5. Set up an authenticator when prompted. Owner controls remain locked until its code is verified by Supabase and the database receives an `aal2` session.

If you already have an AUB Auth account, use its existing password or **Forgot AUB password**; submitting activation does not replace an existing password. A Supabase dashboard login by itself is not an AUB app account.

The assistant has not created an account, chosen a password, sent an email or verified mailbox ownership on your behalf. Do not send passwords, confirmation links, private keys or verification codes in chat.

Supabase's default sender is restricted and rate-limited. If your designated owner address is not an allowed project-team address, configure real SMTP or the project team's access in your own dashboard. Do not disable confirmation to get around delivery. Detailed email/redirect setup is in **START_HERE.md**.

The connected account schema remains non-redeemable AUB credits, not real cash deposits. Staff evaluation is still fictional local data.

## Robot modes

- **AUB guide:** available immediately, with source links and navigation actions.
- **Optional on-device AI:** open the chip icon. It uses WebLLM, needs WebGPU/device memory and a large model download after consent. Model-host/network or human-verification restrictions may prevent download; the guide remains available. Sandbox generation was not verified because the model host requested human verification.

The chat interface uses **assistant-ui**. Neither mode approves users, edits balances or sends money. WhatsApp support opens **+233 53 909 6310**; automation inside WhatsApp is not connected.
