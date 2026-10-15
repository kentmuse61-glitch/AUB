# AUB — finish your owner sign-in

## Completed

- Your Supabase project is reachable and its public key works.
- The AUB database setup is installed (`schema_version: 1`).
- Anonymous visitors are denied customer-profile reads and owner operations.
- Email confirmation is required.
- Customer registration remains closed.

The database setup does **not** create a password or prove ownership of your email address. We have not signed in to your owner account, read your inbox or verified an authenticator for you.

## 1. Set the email return URLs

Open:

https://supabase.com/dashboard/project/fhmfwnctitkujqycmedl/auth/url-configuration

Set **Site URL** to:

```text
https://aub-bank.onrender.com/auth/callback
```

Add these **Redirect URLs**:

```text
https://aub-bank.onrender.com/auth/callback
https://aub-bank.onrender.com/reset-password
```

Save. Keep **Confirm email** enabled. These URL settings require your authenticated Supabase dashboard access; a public API key cannot change them.

## 2. Invite your owner email

Open:

https://supabase.com/dashboard/project/fhmfwnctitkujqycmedl/auth/users

Choose **Add user → Send invitation** (or **Invite user**) and enter:

**tlbutly@gmail.com**

If this app account already exists, do not create a duplicate. Use its existing AUB password, or request the actual password-recovery email at:

https://aub-bank.onrender.com/forgot-password

Your Supabase dashboard login and your AUB application account are separate accounts.

## 3. Open the actual email

1. Open the invitation in your Gmail inbox; check Spam too.
2. It should return to the AUB callback page above.
3. Create a unique **AUB account password**. Do not reuse or send your Gmail password.
4. Continue to https://aub-bank.onrender.com/admin.
5. Set up your authenticator if required, then enter its current six-digit code **on the website**, not in this chat.

The database checks the designated verified owner identity and MFA assurance before allowing owner operations. Typing an email or changing a local browser badge does not grant permission.

If no email arrives, inspect the project's Authentication logs and email-delivery settings. Supabase's default sender is restricted to project-team addresses and has low limits. Public customer email delivery requires correctly configured custom SMTP. Do not disable email confirmation or grant anonymous access to work around an email problem.

## After owner sign-in

Keep registration closed until verification/recovery email, privacy requirements, data isolation and recovery arrangements have been tested. The staff evaluation workspace remains separate and fictional. The connected account code uses non-redeemable AUB credits, not real cash deposits or payouts.

Never share a password, private key, invitation token or verification code in chat.
