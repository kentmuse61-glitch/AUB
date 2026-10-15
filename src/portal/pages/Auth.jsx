import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { supabase, friendlyError } from "../lib/supabase.js";
import { useConnection } from "../lib/usePortal.js";
import { useSession } from "../lib/session.js";
import { isOwner } from "../lib/config.js";
import {
  SetupNotice,
  SupportingPhoto,
  OwnerSetupGuide,
} from "../components/Common.jsx";
import { Input, PasswordInput } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";

export default function Auth() {
  const path = useLocation().pathname;
  const signup = path === "/signup";
  const reset = path === "/reset-password";
  const forgot = path === "/forgot-password";
  const callback = path === "/auth/callback";
  const connection = useConnection();
  const session = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  if (session.user && session.profile && !reset && !callback)
    return (
      <Navigate
        to={isOwner(session.profile) ? "/admin" : "/dashboard"}
        replace
      />
    );
  const connected = connection.data?.connected;
  const title = signup
    ? "Request your AUB account"
    : forgot
      ? "Recover your account"
      : reset || callback
        ? "Complete your account access"
        : "Sign in to AUB";
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!supabase || !connected) return;
    if (
      (signup || reset || callback) &&
      (password.length < 12 || password !== confirm)
    ) {
      setError("Use at least 12 characters and matching passwords.");
      return;
    }
    if (signup && !consent) {
      setError("Accept the terms and privacy notice before continuing.");
      return;
    }
    setBusy(true);
    try {
      if (signup) {
        if (!connection.data.registration_open)
          throw new Error("Account registration is currently closed.");
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${location.origin}/auth/callback`,
            data: {
              full_name: name.trim(),
              phone: phone.trim(),
              terms_accepted: true,
            },
          },
        });
        if (error) throw error;
        setMessage(
          "Check your email for the verification link. After verification, the owner reviews your account before credit access is enabled.",
        );
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: `${location.origin}/reset-password` },
        );
        if (error) throw error;
        setMessage(
          "If an account can receive recovery mail, a secure link has been sent. Check your inbox and spam folder.",
        );
      } else if (reset || callback) {
        if (!session.user)
          throw new Error(
            "Open the verified invitation or recovery link from your email first.",
          );
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage(
          "Your password has been updated. You can continue to your account.",
        );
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
  return (
    <section className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[.9fr_1.1fr] lg:gap-16 lg:py-20">
      <aside className="relative hidden min-h-[580px] overflow-hidden rounded-[2rem] bg-navy-800 lg:block">
        <img
          src={signup ? "/images/hero-signup.webp" : "/images/hero-auth.webp"}
          alt="A Ghanaian professional using a phone in an Accra office"
          className="h-full w-full object-cover object-top opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-transparent to-transparent" />
        <div className="absolute bottom-10 left-8 right-8 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-gold-400">
            Account access, with purpose
          </p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">
            Your records.
            <br />A responsible
            <br />
            way to connect.
          </h2>
          <p className="mt-5 text-sm leading-relaxed text-white/60">
            Verified email. Owner-reviewed access. AUB credits with no cash
            value.
          </p>
        </div>
      </aside>
      <div className="mx-auto w-full max-w-lg">
        <SupportingPhoto
          src={
            signup ? "/images/hero-signup.webp" : "/images/scene-security.webp"
          }
          alt="Secure account access on a smartphone"
          caption="Your access starts with verification."
        />
        <span className="inline-flex rounded-xl bg-secondary p-2.5">
          <LockKeyhole className="h-5 w-5 text-gold-600" />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {signup
            ? "Only name, email and an optional contact number are requested. Do not upload identity documents or payment-card details."
            : "Use your own verified email and password. There is no shared PIN or on-screen sign-in code."}
        </p>
        <div className="mt-7">
          {connection.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              Checking account services…
            </p>
          ) : !connected ? (
            <SetupNotice />
          ) : signup && !connection.data.registration_open ? (
            <SetupNotice
              title="Account requests are currently closed"
              connected
            />
          ) : (reset || callback) && !session.ready ? (
            <p role="status" className="text-sm text-muted-foreground">
              Checking the secure invitation or recovery link…
            </p>
          ) : (reset || callback) && !session.user ? (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-5"
            >
              <h2 className="text-base font-semibold">
                Open your verified email link first
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                A password can only be set from a valid invitation or recovery
                session. Open the email sent by this project; do not paste
                verification tokens into this chat.
              </p>
              <Link
                to="/login#setup"
                className="mt-4 block text-xs font-semibold underline"
              >
                Sign-in and owner setup help
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {signup ? (
                <>
                  <Input
                    label="Full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={2}
                    maxLength={120}
                    required
                    autoComplete="name"
                  />
                  <Input
                    label="Phone number (optional)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={25}
                    type="tel"
                    autoComplete="tel"
                    hint="Used only for account contact and support."
                  />
                </>
              ) : null}
              {!reset && !callback ? (
                <Input
                  label="Email address"
                  icon={Mail}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  maxLength={320}
                  required
                  autoComplete="username"
                />
              ) : null}
              {!forgot ? (
                <PasswordInput
                  label={
                    signup || reset || callback
                      ? "Create a password"
                      : "Password"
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
                      ? "At least 12 characters. A long unique passphrase is best."
                      : undefined
                  }
                />
              ) : null}
              {signup || reset || callback ? (
                <PasswordInput
                  label="Confirm password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
              ) : null}
              {signup ? (
                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    required
                    className="mt-1 accent-[#0B2A4A]"
                  />
                  <span>
                    I accept the{" "}
                    <Link className="font-semibold underline" to="/terms">
                      terms
                    </Link>{" "}
                    and{" "}
                    <Link className="font-semibold underline" to="/privacy">
                      privacy notice
                    </Link>
                    . I understand AUB credits have no cash value.
                  </span>
                </label>
              ) : null}
              {error ? (
                <p
                  role="alert"
                  className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive"
                >
                  {error}
                </p>
              ) : null}
              {message ? (
                <div
                  role="status"
                  className="rounded-xl bg-success/10 p-3 text-xs leading-relaxed text-success"
                >
                  {message}
                  {session.user ? (
                    <Link
                      to={isOwner(session.profile) ? "/admin" : "/dashboard"}
                      className="mt-3 block font-semibold underline"
                    >
                      Continue to my account
                    </Link>
                  ) : null}
                </div>
              ) : null}
              <Button
                type="submit"
                className="w-full"
                loading={busy}
                disabled={signup && !consent}
              >
                {signup
                  ? "Submit account request"
                  : forgot
                    ? "Send recovery link"
                    : reset || callback
                      ? "Save password"
                      : "Sign in"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          )}
        </div>
        {connected && !signup && !forgot && !reset && !callback ? (
          <>
            <p className="mt-4 text-2xs leading-relaxed text-muted-foreground">
              Use your AUB account password—not your Gmail password. If you have
              not created an AUB password yet, complete your actual invitation
              email first.
            </p>
            <OwnerSetupGuide />
          </>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-between gap-3 text-xs font-medium">
          <Link to={signup ? "/login" : "/signup"} className="underline">
            {signup ? "Already have access? Sign in" : "Request an account"}
          </Link>
          <Link
            to="/forgot-password"
            className="text-muted-foreground underline"
          >
            Forgot password?
          </Link>
        </div>
        <p className="mt-6 flex items-start gap-2 text-2xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Owner
          operations require an additional authenticator check. Sessions end
          after five minutes of inactivity.
        </p>
      </div>
    </section>
  );
}
