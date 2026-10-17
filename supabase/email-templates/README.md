# AAUB authentication email templates

Website verification endpoint: **https://aub-bank.onrender.com/verify**.

These files use Supabase's real `{{ .TokenHash }}` variable. They do not invent or pre-confirm accounts. The proof is put in the URL fragment so it is not included in the HTTP request to the website; the page clears it from the visible URL and requires a user confirmation before verification. The actual provider still validates the one-time token.

## Apply in this project

Open **https://supabase.com/dashboard/project/fhmfwnctitkujqycmedl/auth/templates**.

Paste the corresponding complete HTML and subject:

| Dashboard template | File | Subject |
| --- | --- | --- |
| Confirm sign up | confirm-signup.html | Confirm your AAUB email |
| Invite user | invite-user.html | Your invitation to AAUB |
| Reset password | reset-password.html | Reset your AAUB password |
| Magic Link | magic-link.html | Your AAUB sign-in link |

In **Authentication → URL Configuration**, allow:

```text
https://aub-bank.onrender.com/verify
https://aub-bank.onrender.com/auth/callback
https://aub-bank.onrender.com/reset-password
```

Keep existing required URLs and keep email confirmation/MFA enabled. Do not put any private key in the frontend. The public publishable key cannot change hosted email templates; applying these files requires the user's authenticated dashboard or authorized Management API access.

**Sender branding is separate.** To show AAUB as the From name/address, configure a real SMTP sender you control in Authentication → SMTP. Use AAUB as its sender name and a provider-verified address. Do not spoof an address/domain you do not own. No paid domain, SMTP service or Supabase custom-domain add-on has been purchased or configured by this change.

Applying a branded HTML template does not automatically change the From address or brand already-issued emails. Test a new real email after saving. Old provider links continue to work through the existing callback/manual-link flow; never share their tokens in chat.

Documentation:
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/auth-smtp
