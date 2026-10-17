import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck,
  ShieldCheck,
} from "lucide-react";
import {
  supabase,
  initialAuthReturnType,
  initialAuthReturnHadSession,
} from "../lib/supabase.js";
import { useSession } from "../lib/session.js";
import { parseBrandedVerificationLink } from "../lib/verification.js";
import { Button } from "../../components/ui/Button.jsx";

function readProof() {
  const here = new URL(window.location.href);
  const params = new URLSearchParams(here.hash.replace(/^#/, ""));
  if (
    params.has("access_token") ||
    params.has("refresh_token") ||
    initialAuthReturnHadSession
  )
    return { legacy: true, proof: null, error: "" };
  if (!params.has("token_hash") && !here.searchParams.has("token_hash"))
    return { legacy: false, proof: null, error: "" };
  try {
    return {
      legacy: false,
      proof: parseBrandedVerificationLink(here.href, here.origin),
      error: "",
    };
  } catch (error) {
    return { legacy: false, proof: null, error: error.message };
  }
}
export default function Verify() {
  const navigate = useNavigate(),
    session = useSession(),
    [input] = useState(readProof);
  const [proof, setProof] = useState(input.proof),
    [error, setError] = useState(input.error),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [expectedUser, setExpectedUser] = useState(null),
    [type, setType] = useState(
      input.proof?.type || initialAuthReturnType || "email",
    );
  const inFlight = useRef(false);
  // For a provider redirect, let the SDK finish consuming its access-token fragment.
  useEffect(() => {
    if (input.legacy && !session.ready) return;
    if (window.location.hash || window.location.search)
      navigate("/verify", { replace: true });
  }, [input.legacy, session.ready, navigate]);
  const legacyConfirmed = Boolean(
    input.legacy &&
      session.ready &&
      session.user &&
      session.user.email_confirmed_at &&
      session.profile &&
      !session.error,
  );
  const done = confirmed || legacyConfirmed;
  const ready =
    done &&
    session.ready &&
    !session.loading &&
    Boolean(session.user && session.profile) &&
    (!expectedUser || session.user.id === expectedUser);
  const continueTo =
    type === "invite" || type === "recovery" ? "/reset-password" : "/dashboard";
  const confirm = async () => {
    if (inFlight.current || !proof || !supabase) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.auth.verifyOtp(proof);
      if (error) throw error;
      const user = data.user || data.session?.user;
      if (!user || !data.session)
        throw new Error("The link could not establish a verified session.");
      if (
        ["email", "signup", "magiclink"].includes(proof.type) &&
        !user.email_confirmed_at
      )
        throw new Error("Email confirmation was not established.");
      setExpectedUser(user.id);
      setType(proof.type);
      setConfirmed(true);
      setProof(null);
    } catch {
      setError(
        "This link may have expired or already been used. Request a new AAUB email, or sign in if you have already confirmed your address.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return (
    <section className="mx-auto grid max-w-5xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[.85fr_1.15fr] lg:items-center lg:py-16">
      <div className="relative hidden h-[520px] overflow-hidden rounded-[2rem] bg-navy-800 lg:block">
        <img
          src="/images/hero-auth.webp"
          alt="A Ghanaian professional using her phone in an Accra office"
          className="h-full w-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 to-transparent" />
        <div className="absolute bottom-8 left-7 right-7 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold-300">
            AAUB account access
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight">
            Email verification.
          </h2>
        </div>
      </div>
      <div className="mx-auto w-full max-w-md">
        <img
          src="/images/scene-security.webp"
          alt="Secure account access on a smartphone"
          className="mb-6 h-28 w-full rounded-2xl object-cover lg:hidden"
        />
        <span
          className={`inline-flex rounded-2xl p-3 ${done ? "bg-success/10 text-success" : "bg-secondary text-navy-800 dark:text-gold-400"}`}
        >
          {done ? (
            <CheckCircle2 className="h-7 w-7" />
          ) : (
            <MailCheck className="h-7 w-7" />
          )}
        </span>
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[.18em] text-gold-600">
          AAUB verification
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">
          {done
            ? type === "recovery"
              ? "Recovery link confirmed"
              : type === "invite"
                ? "Invitation confirmed"
                : "Email confirmed"
            : type === "recovery"
              ? "Confirm password recovery"
              : "Confirm your email"}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {done
            ? "You can now continue to your AAUB account."
            : proof
              ? "Confirm below to continue with the account associated with this email link."
              : "Open the verification link from your AAUB email to continue."}
        </p>
        {input.legacy && !session.ready ? (
          <p
            role="status"
            className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking your link…
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs leading-relaxed text-destructive"
          >
            {error}
          </p>
        ) : null}
        {done ? (
          <Button
            className="mt-6 w-full"
            disabled={!ready}
            onClick={() => navigate(continueTo, { replace: true })}
          >
            {ready
              ? type === "invite" || type === "recovery"
                ? "Set your password"
                : "Continue to AAUB"
              : "Preparing your account…"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        ) : proof && supabase ? (
          <Button
            className="mt-6 w-full"
            loading={busy}
            onClick={confirm}
            disabled={busy}
          >
            Confirm my email
            <ArrowRight className="h-4 w-4" />
          </Button>
        ) : null}
        {!done ? (
          <div className="mt-6 flex flex-wrap gap-4 text-xs font-semibold">
            <Link to="/login" className="underline">
              Sign in
            </Link>
            <Link to="/signup" className="underline">
              Create an account
            </Link>
            <Link to="/support" className="underline">
              Contact support
            </Link>
          </div>
        ) : null}
        <p className="mt-6 flex items-start gap-2 text-[10px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Your confirmation link is private. AAUB support will never ask you to
          send it in chat.
        </p>
      </div>
    </section>
  );
}
