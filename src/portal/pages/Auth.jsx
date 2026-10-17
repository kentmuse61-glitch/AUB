import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, Mail } from "lucide-react";
import {
  supabase,
  friendlyError,
  initialAuthReturnType,
} from "../lib/supabase.js";
import { useConnection } from "../lib/usePortal.js";
import { useSession } from "../lib/session.js";
import { isOwner } from "../lib/config.js";
import { parseAubVerificationLink } from "../lib/verification.js";
import { OwnerSetupGuide } from "../components/Common.jsx";
import { Input, PasswordInput } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";

export default function Auth() {
  const navigate = useNavigate(),
    path = useLocation().pathname;
  const ownerSetup = path === "/owner-setup",
    signup = path === "/signup" || ownerSetup,
    forgot = path === "/forgot-password",
    reset = path === "/reset-password",
    callback = path === "/auth/callback";
  const connection = useConnection(),
    session = useSession(),
    connected = connection.data?.connected;
  const [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [submitted, setSubmitted] = useState(false),
    [verification, setVerification] = useState(""),
    [verifying, setVerifying] = useState(false),
    [resendAt, setResendAt] = useState(0);
  const login = !signup && !forgot && !reset && !callback;
  const closed =
    signup && !ownerSetup && connected && !connection.data.registration_open;
  const emailReturn =
    callback &&
    ["signup", "email", "magiclink"].includes(initialAuthReturnType);
  const title = ownerSetup
    ? "Set up owner access"
    : signup
      ? "Create your AAUB account"
      : forgot
        ? "Reset your password"
        : emailReturn &&
            session.ready &&
            session.user?.email_confirmed_at &&
            session.profile
          ? "Email confirmed"
          : reset || callback
            ? "Set your AAUB password"
            : "Sign in to AAUB";
  const intro = ownerSetup
    ? "Use the designated owner email and choose a unique AAUB password."
    : signup
      ? "Enter your details to get started."
      : forgot
        ? "Enter your email and we’ll request a secure reset link."
        : reset || callback
          ? "Continue from the secure link in your AAUB email."
          : "Enter your email and password to continue.";
  if (session.user && session.profile && !reset && !callback)
    return (
      <Navigate
        to={isOwner(session.profile) ? "/admin" : "/dashboard"}
        replace
      />
    );
  // Preserve the already-supported return target until hosted email templates are saved.
  // Branded templates independently link to /verify with their one-time TokenHash.
  const verifyUrl = () => `${location.origin}/auth/callback`;
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!supabase || !connected || busy) return;
    if (
      (signup || reset || callback) &&
      (password.length < 12 || password !== confirm)
    ) {
      setError("Use at least 12 characters and matching passwords.");
      return;
    }
    if (signup && !consent) {
      setError("Please accept the terms and privacy notice.");
      return;
    }
    setBusy(true);
    try {
      if (signup) {
        if (closed)
          throw new Error("Account registration is currently closed.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: verifyUrl(),
            data: {
              full_name: name.trim(),
              phone: phone.trim(),
              terms_accepted: true,
            },
          },
        });
        if (error) throw error;
        if (ownerSetup && data.session) {
          await supabase.auth.signOut({ scope: "local" });
          throw new Error(
            "Email verification is required before owner access. Please contact support.",
          );
        }
        setSubmitted(true);
        setPassword("");
        setConfirm("");
        setResendAt(Date.now() + 60000);
        setMessage(
          "Check your inbox for an AAUB verification email. Already registered? Sign in or reset your password.",
        );
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: verifyUrl() },
        );
        if (error) throw error;
        setSubmitted(true);
        setMessage(
          "If this address has an account, a password-reset email will be requested. Please check your inbox and spam folder.",
        );
      } else if (reset || callback) {
        if (!session.user)
          throw new Error("Open the secure link in your AAUB email first.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setConfirm("");
        setSubmitted(true);
        setMessage("Your AAUB password has been updated.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    if (!supabase || !email || busy) return;
    if (Date.now() < resendAt) {
      setError("Please wait one minute before requesting another email.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: verifyUrl() },
      });
      if (error) throw error;
      setMessage(
        "Another verification email has been requested. Please check your inbox and spam folder.",
      );
      setResendAt(Date.now() + 60000);
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setBusy(false);
    }
  };
  const verifyLink = async (e) => {
    e.preventDefault();
    if (!supabase || verifying) return;
    setError("");
    setVerifying(true);
    try {
      const proof = parseAubVerificationLink(
        verification,
        import.meta.env.VITE_SUPABASE_URL,
        location.origin,
      );
      const { error } = await supabase.auth.verifyOtp(proof);
      if (error) throw error;
      setVerification("");
      if (["invite", "recovery"].includes(proof.type)) {
        navigate("/reset-password", { replace: true });
        return;
      }
      setMessage("Email confirmed. Continue to your account.");
    } catch {
      setVerification("");
      setError(
        "This link may have expired or already been used. Request a new AAUB email, or sign in if your address is confirmed.",
      );
    } finally {
      setVerifying(false);
    }
  };
  const waitingSession =
    (reset || callback) && (!session.ready || session.loading);
  const missingSession =
    (reset || callback) && !waitingSession && !session.user;
  const emailConfirmed =
    emailReturn &&
    session.ready &&
    session.user?.email_confirmed_at &&
    session.profile;
  return (
    <section className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[.92fr_1.08fr] lg:gap-16 lg:py-16">
      <aside className="relative hidden min-h-[600px] overflow-hidden rounded-[2rem] bg-navy-800 lg:block">
        <img
          src={signup ? "/images/hero-signup.webp" : "/images/hero-auth.webp"}
          alt="A Ghanaian professional using a phone in an Accra office"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/10 to-transparent" />
        <div className="absolute bottom-9 left-8 right-8 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-gold-300">
            AAUB account access
          </p>
          <p className="mt-3 text-4xl font-semibold tracking-[.12em]">AAUB</p>
        </div>
      </aside>
      <div className="mx-auto w-full max-w-md lg:py-5">
        <img
          src={signup ? "/images/hero-signup.webp" : "/images/hero-auth.webp"}
          alt="Ghanaian professional checking an account on a phone"
          className="mb-6 h-32 w-full rounded-2xl object-cover object-[center_25%] lg:hidden"
        />
        <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-gold-600">
          Welcome to AAUB
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">
          {submitted && signup ? "Check your email" : title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {submitted && signup
            ? "Open the AAUB email to confirm your address."
            : intro}
        </p>
        <div className="mt-7">
          {connection.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              Preparing account access…
            </p>
          ) : !connected ? (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-5"
            >
              <h2 className="text-base font-semibold">
                Account access is temporarily unavailable
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Please try again shortly or contact support.
              </p>
              <Link
                className="mt-4 block text-xs font-semibold underline"
                to="/support"
              >
                Contact AAUB
              </Link>
            </div>
          ) : closed ? (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-5"
            >
              <h2 className="text-base font-semibold">
                Registration is currently closed
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Existing account holders can still sign in. Contact support if
                you need help.
              </p>
              <Link
                className="mt-4 block text-xs font-semibold underline"
                to="/login"
              >
                Sign in
              </Link>
            </div>
          ) : waitingSession ? (
            <p role="status" className="text-sm text-muted-foreground">
              Checking your secure email link…
            </p>
          ) : missingSession ? (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-5"
            >
              <h2 className="text-base font-semibold">
                Open your AAUB email link first
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Use the invitation or password-reset link sent to your inbox to
                continue.
              </p>
              <Link
                className="mt-4 block text-xs font-semibold underline"
                to="/login"
              >
                Back to sign in
              </Link>
            </div>
          ) : emailConfirmed ? (
            <div className="rounded-2xl border border-success/20 bg-success/5 p-5">
              <CheckCircle2 className="h-7 w-7 text-success" />
              <p className="mt-3 text-sm">Your email is confirmed.</p>
              <Button
                className="mt-5"
                onClick={() => navigate("/dashboard", { replace: true })}
              >
                Continue to AAUB
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          ) : submitted ? (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-5"
            >
              <CheckCircle2 className="h-7 w-7 text-gold-600" />
              <p className="mt-3 text-sm leading-relaxed">{message}</p>
              {signup ? (
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busy}
                    onClick={resend}
                  >
                    Request another email
                  </Button>
                  <Link
                    to="/login"
                    className="px-2 py-2 text-xs font-semibold underline"
                  >
                    Back to sign in
                  </Link>
                </div>
              ) : session.user ? (
                <Button
                  className="mt-5"
                  onClick={() => navigate("/dashboard", { replace: true })}
                >
                  Continue to AAUB
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Link
                  to="/login"
                  className="mt-4 block text-xs font-semibold underline"
                >
                  Back to sign in
                </Link>
              )}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {signup ? (
                <>
                  <Input
                    label={ownerSetup ? "Your name" : "Full name"}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={2}
                    maxLength={120}
                    required
                    autoComplete="name"
                  />
                  {!ownerSetup ? (
                    <Input
                      label="Phone number (optional)"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      type="tel"
                      autoComplete="tel"
                      maxLength={25}
                    />
                  ) : null}
                </>
              ) : null}
              {!reset && !callback ? (
                <Input
                  label={ownerSetup ? "Owner email" : "Email address"}
                  type="email"
                  icon={Mail}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={320}
                  required
                  autoComplete="username"
                />
              ) : null}
              {!forgot ? (
                <PasswordInput
                  label={
                    signup || reset || callback
                      ? "Create an AAUB password"
                      : "AAUB password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={signup || reset || callback ? 12 : 1}
                  maxLength={128}
                  autoComplete={
                    signup || reset || callback
                      ? "new-password"
                      : "current-password"
                  }
                  hint={
                    signup || reset || callback
                      ? "At least 12 characters. Use a unique password."
                      : undefined
                  }
                />
              ) : null}
              {signup || reset || callback ? (
                <PasswordInput
                  label="Confirm AAUB password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
              ) : null}
              {login ? (
                <div className="flex justify-end">
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-muted-foreground underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
              ) : null}
              {signup ? (
                <>
                  <label className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                    <input
                      type="checkbox"
                      required
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-1 accent-[#0B2A4A]"
                    />
                    <span>
                      I agree to the{" "}
                      <Link to="/terms" className="font-semibold underline">
                        Terms
                      </Link>{" "}
                      and{" "}
                      <Link to="/privacy" className="font-semibold underline">
                        Privacy notice
                      </Link>
                      .
                    </span>
                  </label>
                  <p className="text-[10px] leading-relaxed text-muted-foreground">
                    Evaluation accounts use test funds, not cash deposits.
                  </p>
                </>
              ) : null}
              <Button
                type="submit"
                className="w-full"
                loading={busy}
                disabled={signup && !consent}
              >
                {ownerSetup
                  ? "Create owner sign-in"
                  : signup
                    ? "Create account"
                    : forgot
                      ? "Request reset link"
                      : reset || callback
                        ? "Save AAUB password"
                        : "Sign in"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          )}
        </div>
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs leading-relaxed text-destructive"
          >
            {error}
          </p>
        ) : null}
        {!submitted && message ? (
          <p
            role="status"
            className="mt-4 rounded-xl bg-success/5 p-3 text-xs leading-relaxed"
          >
            {message}
          </p>
        ) : null}
        <div className="mt-6 border-t border-border pt-5 text-center text-xs text-muted-foreground">
          {signup ? (
            <span>
              Already registered?{" "}
              <Link
                to="/login"
                className="font-semibold text-foreground underline"
              >
                Sign in
              </Link>
            </span>
          ) : login ? (
            <span>
              New to AAUB?{" "}
              <Link
                to="/signup"
                className="font-semibold text-foreground underline"
              >
                Create an account
              </Link>
            </span>
          ) : (
            <Link
              to="/login"
              className="font-semibold text-foreground underline"
            >
              Back to sign in
            </Link>
          )}
        </div>
        {login ? (
          <p className="mt-4 text-center text-[10px] text-muted-foreground">
            <Link to="/owner-setup" className="underline underline-offset-2">
              Owner setup
            </Link>
            <span className="px-2">·</span>
            <Link to="/support" className="underline underline-offset-2">
              Need help?
            </Link>
          </p>
        ) : null}
        {ownerSetup && connected ? (
          <>
            <details
              id="confirm-email"
              className="mt-5 rounded-xl border border-border bg-card p-4"
            >
              <summary className="cursor-pointer text-xs font-semibold">
                Trouble opening an email link?
              </summary>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                You can confirm your own AAUB email link here. Keep the link
                private and never send it to chat or support.
              </p>
              <form onSubmit={verifyLink} className="mt-4 space-y-3">
                <Input
                  label="AAUB confirmation link (private)"
                  type="password"
                  value={verification}
                  onChange={(e) => setVerification(e.target.value)}
                  required
                  autoComplete="off"
                  maxLength={4096}
                />
                <Button
                  type="submit"
                  size="sm"
                  loading={verifying}
                  disabled={!verification.trim()}
                >
                  Confirm email link
                </Button>
              </form>
            </details>
            <details className="mt-4 text-xs">
              <summary className="cursor-pointer text-muted-foreground">
                Operator email configuration
              </summary>
              <OwnerSetupGuide />
            </details>
          </>
        ) : null}
      </div>
    </section>
  );
}
