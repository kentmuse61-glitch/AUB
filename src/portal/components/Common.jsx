import { AlertCircle, ArrowUpRight, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { WHATSAPP_URL } from "../lib/config.js";
import { Button } from "../../components/ui/Button.jsx";

export const panel =
  "min-w-0 rounded-2xl border border-border bg-card p-5 shadow-soft";
export function SetupNotice({ title = "Account access is being connected" }) {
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
      AUB credits have no cash value. Top-ups and credit advances allocate
      internal units; a withdrawal returns units to the platform. No money is
      deposited or paid out.{" "}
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
