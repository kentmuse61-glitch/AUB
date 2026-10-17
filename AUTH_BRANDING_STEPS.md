# AAUB authentication branding

## Website changes

- Clean AAUB sign-in, registration and recovery screens.
- Removed the quoted marketing headline, repeated technical status blocks and five-minute/security footer from customer login.
- Kept MFA, session protection, email confirmation, RLS and concise evaluation-funds disclosure.
- Branded verification page: **https://aub-bank.onrender.com/verify**.

The page itself does not prove an email is verified. It uses the real Supabase token and waits for an explicit confirmation before consuming it. Proof parameters are removed from the visible URL and are not stored in localStorage or chat. Old provider links remain supported.

## Required hosted email-template step

The frontend/public project key **cannot edit hosted authentication templates or SMTP settings**. No email template or sender address was silently changed.

Open your authenticated project:

**https://supabase.com/dashboard/project/fhmfwnctitkujqycmedl/auth/templates**

Use **AAUB_AUTH_EMAIL_SETUP.html** for one-button copying, or the files in **supabase/email-templates/**:

| Template | File | Subject |
| --- | --- | --- |
| Confirm sign up | confirm-signup.html | Confirm your AAUB email |
| Invite user | invite-user.html | Your invitation to AAUB |
| Reset password | reset-password.html | Reset your AAUB password |
| Magic Link | magic-link.html | Your AAUB sign-in link |

For each template, paste the **complete HTML** into its source editor, set the subject and **Save**. Do not replace `{{ .TokenHash }}` with a real token: it must remain the provider's template variable.

The email button points to:

```text
https://aub-bank.onrender.com/verify#token_hash={{ .TokenHash }}&type=...
```

Fragments keep the proof out of the HTTP request URL. The app still verifies it against the real provider. This does not bypass email ownership or grant an owner role by itself.

## Allow the website return URLs

Open **Authentication → URL Configuration**:

https://supabase.com/dashboard/project/fhmfwnctitkujqycmedl/auth/url-configuration

Keep these allowed:

```text
https://aub-bank.onrender.com/verify
https://aub-bank.onrender.com/auth/callback
https://aub-bank.onrender.com/reset-password
```

Do not delete other legitimate callback URLs you use. Keep email confirmation and MFA enabled.

## Brand the sender too

To show **AAUB** as the From name, set your existing verified SMTP sender's display name to **AAUB**. The actual From address must be one you control and the provider has verified. `aub-bank.onrender.com` is your website address, not automatically a mailbox domain you can send from.

No domain, paid sender or auth-domain add-on was purchased. Do not send SMTP passwords, private keys or verification links into this chat. Enter private sender credentials directly in your authenticated provider/dashboard.

## Final test

After saving the hosted templates, request a **new** real verification/recovery email and confirm that its AAUB button opens the branded page. Existing emails do not change. Disable inappropriate email click tracking/link rewriting, or verify that your sender preserves the full link fragment. Never share the email link with support or chat.

Automated checks cover copy, layouts and token handling using isolated test values. They do not create a user, send an email, read an inbox or claim actual email delivery has been tested.

References:
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/auth-smtp
