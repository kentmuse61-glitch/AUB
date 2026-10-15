import { AlertCircle, ArrowUpRight, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { WHATSAPP_URL } from "../lib/config.js";
import { Button } from "../../components/ui/Button.jsx";
import { projectDashboardUrl } from "../lib/supabase.js";

export const panel =
  "min-w-0 rounded-2xl border border-border bg-card p-5 shadow-soft";
export function SetupNotice({
  title = "Account access is being connected",
  connected = false,
}) {
  if (connected)
    return (
      <div
        role="status"
        className="rounded-2xl border border-gold-500/35 bg-gold-500/5 p-5"
      >
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The account database is connected. New customer registration is
          currently closed by the owner. Existing invited and verified account
          holders can sign in.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Customer access still requires email verification and owner approval.
          Owner operations require an authenticator check.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            to="/login"
            className="rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-semibold text-white"
          >
            Sign in to an existing account
          </Link>
          <Link
            to="/training"
            className="px-1 py-2.5 text-xs font-semibold underline"
          >
            Staff evaluation · test funds
          </Link>
        </div>
      </div>
    );
  return (
    <div
      role="status"
      className="rounded-2xl border border-gold-500/35 bg-gold-500/5 p-5"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-gold-600" />
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Registration and sign-in remain closed until secure account services are
        connected. No personal information is collected by this form while setup
        is incomplete.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Owner access requires verified email and an authenticator code. No
        shared access PIN is accepted.
      </p>
      <div
        id="setup"
        className="mt-4 rounded-xl border border-border bg-card p-4"
      >
        <p className="text-xs font-semibold">Why you cannot log in yet</p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Account services could not be verified in this session. The project
          may need configuration, database setup or a connection retry. A
          designated email by itself is not a verified AUB account.
        </p>
        <ol className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
          <li>1. Create your free Supabase project.</li>
          <li>2. Run the supplied AUB setup SQL in its SQL Editor.</li>
          <li>
            3. Provide the Project URL and public publishable key; then verify
            the owner invitation email and authenticator.
          </li>
        </ol>
        <p className="mt-3 text-[10px] text-muted-foreground">
          Never share Gmail/database passwords, private keys or verification
          codes.
        </p>
      </div>
      <Link
        to="/training"
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-semibold text-white"
      >
        Open staff evaluation · fictional funds
      </Link>
      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-navy-800 dark:text-gold-400"
      >
        Contact AUB on WhatsApp
        <ArrowUpRight className="h-4 w-4" />
      </a>
    </div>
  );
}
export function OwnerSetupGuide() {
  const origin =
    typeof window === "undefined"
      ? "https://aub-bank.onrender.com"
      : window.location.origin;
  return (
    <details
      id="setup"
      className="mt-6 rounded-2xl border border-border bg-card p-4"
    >
      <summary className="cursor-pointer text-sm font-semibold">
        Email return URLs and dashboard invitations
      </summary>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        The database is connected. This does not create a password or prove
        ownership of an email address. If you have not completed an owner
        invitation, follow these steps in your own Supabase dashboard.
      </p>
      <ol className="mt-4 list-decimal space-y-3 pl-4 text-xs leading-relaxed text-muted-foreground">
        <li>
          Open{" "}
          <a
            className="font-semibold underline"
            href={`${projectDashboardUrl}/auth/url-configuration`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Authentication → URL Configuration
          </a>
          . Set Site URL to{" "}
          <code className="break-all text-foreground">
            {origin}/auth/callback
          </code>
          . Add that same URL and{" "}
          <code className="break-all text-foreground">
            {origin}/reset-password
          </code>{" "}
          to Redirect URLs.
        </li>
        <li>
          Open{" "}
          <a
            className="font-semibold underline"
            href={`${projectDashboardUrl}/auth/users`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Authentication → Users
          </a>{" "}
          and invite the designated owner email from the setup SQL. Keep email
          confirmation enabled.
        </li>
        <li>
          Open the actual invitation email, set a unique AUB password, then
          continue to the owner console and verify your authenticator code.
        </li>
      </ol>
      <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground">
        If an account already exists, use the password-recovery email instead of
        creating another owner. Invitations, recovery and verification require
        working email delivery. Never share your password or verification code
        in chat.
      </p>
    </details>
  );
}
export function DataState({ query, children }) {
  if (query.isPending)
    return (
      <div
        role="status"
        className={`${panel} animate-pulse text-sm text-muted-foreground`}
      >
        Loading your account records…
      </div>
    );
  if (query.isError)
    return (
      <div role="alert" className={panel}>
        <AlertCircle className="h-5 w-5 text-destructive" />
        <p className="mt-2 text-sm">{query.error.message}</p>
        <Button
          className="mt-3"
          size="sm"
          variant="outline"
          onClick={() => query.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  return children;
}
export function CreditNotice() {
  return (
    <p className="rounded-xl border border-gold-500/25 bg-gold-500/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
      Ghana cedi (GHS / ₵) and US dollar (USD / $) balances are separate
      evaluation denominations. No automatic exchange, real cash collection or
      payout is connected. Test figures are not proof of deposited money.{" "}
      <Link to="/terms" className="font-semibold underline">
        Read the terms.
      </Link>
    </p>
  );
}
export function SupportingPhoto({
  src = "/images/scene-team.webp",
  alt = "Ghanaian professionals working together in an Accra office",
  caption,
}) {
  return (
    <div className="relative mb-5 h-28 overflow-hidden rounded-2xl border border-border sm:h-36">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 to-transparent" />
      <p className="absolute bottom-3 left-4 pr-4 text-xs font-semibold text-white">
        {caption || "AUB · Clear records. Connected support."}
      </p>
    </div>
  );
}
