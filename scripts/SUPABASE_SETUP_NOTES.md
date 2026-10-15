# Backend activation boundary

Use START_HERE.md, not a pasted private key.

The only browser configuration is the project URL and public publishable/anon key.
The project and schema are now connected with public configuration. Missing/invalid configuration still fails closed; owner identity and MFA must be completed by the owner.

The SQL migration is the backend: Supabase Postgres RPCs plus RLS; no paid API server is required for this initial internal-credit scope.

The configured owner email is not proof of mailbox ownership. Supabase's email-confirmed user record plus verified MFA assurance is required by privileged database functions. The frontend must not substitute a public PIN, local role or on-screen OTP.

Supabase's default SMTP is team-address-only and unsuitable for external customer activation. Complete real email delivery and recovery tests before changing registration_open to true.

WhatsApp click-to-chat is ready. Actual WhatsApp-side automation remains a separate, approved API integration.
