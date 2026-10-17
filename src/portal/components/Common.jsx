import { AlertCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button.jsx";
import { projectDashboardUrl } from "../lib/supabase.js";

export const panel =
  "min-w-0 rounded-2xl border border-border bg-card p-5 shadow-soft";
export function SetupNotice({
  title = "Account access is temporarily unavailable",
  connected = false,
}) {
  return (
    <div role="status" className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {connected
          ? "New account requests are currently closed. Existing account holders can still sign in."
          : "Please try again shortly or contact AAUB support."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          to={connected ? "/login" : "/support"}
          className="rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-semibold text-white"
        >
          {connected ? "Sign in" : "Contact support"}
        </Link>
        <Link
          to="/training"
          className="px-1 py-2.5 text-xs font-semibold underline"
        >
          Staff evaluation
        </Link>
      </div>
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
          <code className="break-all text-foreground">{origin}/verify</code>.
          Keep{" "}
          <code className="break-all text-foreground">{origin}/verify</code>,{" "}
          <code className="break-all text-foreground">
            {origin}/auth/callback
          </code>{" "}
          and{" "}
          <code className="break-all text-foreground">
            {origin}/reset-password
          </code>{" "}
          in Redirect URLs.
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
          Open the actual invitation email, set a unique AAUB password, then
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
    <p className="rounded-xl border border-gold-500/20 bg-gold-500/5 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
      Evaluation balances · GHS / ₵ and USD / $ · no live cash or payouts.{" "}
      <Link to="/terms" className="font-semibold underline underline-offset-2">
        Details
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
        {caption || "AAUB · Clear records. Connected support."}
      </p>
    </div>
  );
}
