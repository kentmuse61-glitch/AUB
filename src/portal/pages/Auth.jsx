import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { supabase, friendlyError } from "../lib/supabase.js";
import { useConnection } from "../lib/usePortal.js";
import { useSession } from "../lib/session.js";
import { isOwner } from "../lib/config.js";
import { parseAubVerificationLink } from "../lib/verification.js";
import {
  SetupNotice,
  SupportingPhoto,
  OwnerSetupGuide,
} from "../components/Common.jsx";
import { Input, PasswordInput } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";

export default function Auth() {
  const navigate = useNavigate();
  const path = useLocation().pathname;
  const ownerSetup = path === "/owner-setup";
  const signup = path === "/signup" || ownerSetup;
  const reset = path === "/reset-password",
    forgot = path === "/forgot-password",
    callback = path === "/auth/callback";
  const connection = useConnection(),
    session = useSession();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [submitted, setSubmitted] = useState(false),
    [verification, setVerification] = useState(""),
    [verifying, setVerifying] = useState(false);
  const connected = connection.data?.connected;
  if (session.user && session.profile && !reset && !callback)
    return (
      <Navigate
        to={isOwner(session.profile) ? "/admin" : "/dashboard"}
        replace
      />
    );
  const title = ownerSetup
    ? "Activate your owner account"
    : signup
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
        if (!ownerSetup && !connection.data.registration_open)
          throw new Error("Account registration is currently closed.");
        // The reserved owner email is enforced in PostgreSQL, not by metadata or this URL.
        const { data, error } = await supabase.auth.signUp({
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
        if (ownerSetup && data.session) {
          await supabase.auth.signOut({ scope: "local" });
          throw new Error(
            "Email confirmation must be enabled before owner activation. Check the project authentication settings; no owner access has been opened here.",
          );
        }
        setSubmitted(true);
        setMessage(
          ownerSetup
            ? "Check your inbox for the AUB confirmation email. Only the designated owner address can become the owner after verification. If this is a new account, sign in with the AUB password you just chose, then complete the authenticator check. If the address was already registered, use its existing AUB password or request recovery; this form does not replace it."
            : "Check your email for the verification link. After verification, the owner reviews your account before credit access is enabled.",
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
            "Open the verified invitation or recovery link from your email first. If its return address is not configured, use Owner activation → Confirm an AUB email link.",
          );
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage(
          "Your AUB password has been updated. You can continue to your account.",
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
  const verifyLink = async (e) => {
    e.preventDefault();
    setError("");
    setVerifying(true);
    try {
      const proof = parseAubVerificationLink(
        verification,
        import.meta.env.VITE_SUPABASE_URL,
      );
      const { error } = await supabase.auth.verifyOtp(proof);
      if (error) throw error;
      if (proof.type === "recovery" || proof.type === "invite") {
        setVerification("");
        navigate("/reset-password", { replace: true });
        return;
      }
      setVerification("");
      setMessage(
        "Email verification completed. Loading your account. Owner access still requires the authenticator check.",
      );
    } catch (error) {
      setVerification("");
      setError(
        friendlyError(error) +
          " If you already used this link, return to Sign in or use password recovery.",
      );
    } finally {
      setVerifying(false);
    }
  };
  const closed =
    signup && !ownerSetup && connected && !connection.data.registration_open;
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
            Verified email. Owner-reviewed access. GHS/USD test balances with no
            cash value.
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
          {ownerSetup
            ? "Create your AUB application login using the designated owner email. Choose a new AUB password—not your Gmail or Supabase dashboard password."
            : signup
              ? "Only name, email and an optional contact number are requested. Do not upload identity documents or payment-card details."
              : "Use your own verified email and AUB password. There is no shared PIN or on-screen sign-in code."}
        </p>
        {connected ? (
          <div
            role="status"
            className="mt-5 flex items-start gap-2 rounded-xl border border-success/20 bg-success/5 px-3 py-2.5 text-xs text-success"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Secure account database connected.{" "}
              {connection.data.registration_open
                ? "Account requests are open."
                : "Public customer registration remains closed."}
            </span>
          </div>
        ) : null}
        <div className="mt-6">
          {connection.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              Checking account services…
            </p>
          ) : !connected ? (
            <SetupNotice />
          ) : closed ? (
            <section className="rounded-2xl border border-gold-500/30 bg-gold-500/5 p-5">
              <h2 className="text-base font-semibold">
                Customer registration is currently closed
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                The database is connected. The verified owner must complete
                sign-in, authenticator setup and email-delivery checks before
                opening public account requests.
              </p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
                <Link
                  to="/owner-setup"
                  className="rounded-xl bg-navy-800 px-4 py-2.5 text-white"
                >
                  Activate owner account
                </Link>
                <Link
                  to="/login"
                  className="rounded-xl border border-border px-4 py-2.5"
                >
                  Sign in
                </Link>
              </div>
            </section>
          ) : (
            <>
              {ownerSetup ? (
                <p className="mb-5 rounded-xl bg-secondary p-3 text-xs leading-relaxed text-muted-foreground">
                  This page does not grant a role. PostgreSQL checks the
                  designated address after real email verification, and owner
                  operations require a signed-in authenticator session. Already
                  created an AUB account?{" "}
                  <Link to="/login" className="font-semibold underline">
                    Sign in
                  </Link>{" "}
                  or{" "}
                  <Link
                    to="/forgot-password"
                    className="font-semibold underline"
                  >
                    recover its password
                  </Link>
                  .
                </p>
              ) : null}
              {(reset || callback) && !session.user ? (
                <div className="rounded-2xl border border-border bg-card p-4">
                  <h2 className="text-sm font-semibold">
                    Open your AUB email link first
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    A verified email session is required to set or reset a
                    password. If your email link returns to an unconfigured
                    address, you can confirm the actual AUB link privately on
                    the owner activation page.
                  </p>
                  <Link
                    to="/owner-setup#confirm-email"
                    className="mt-3 inline-block text-xs font-semibold underline"
                  >
                    Confirm an AUB email link
                  </Link>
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
                          maxLength={25}
                          type="tel"
                          autoComplete="tel"
                        />
                      ) : null}
                    </>
                  ) : null}
                  {!reset && !callback ? (
                    <Input
                      label={
                        ownerSetup ? "Designated owner email" : "Email address"
                      }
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
                          ? "Create an AUB password"
                          : "AUB password"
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
                          ? "At least 12 characters. Keep it unique and private."
                          : undefined
                      }
                    />
                  ) : null}
                  {signup || reset || callback ? (
                    <PasswordInput
                      label="Confirm AUB password"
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
                        . I understand GHS/USD test balances have no cash value.
                      </span>
                    </label>
                  ) : null}
                  <Button
                    type="submit"
                    className="w-full"
                    loading={busy}
                    disabled={signup && !consent}
                  >
                    {ownerSetup
                      ? "Send owner verification email"
                      : signup
                        ? "Submit account request"
                        : forgot
                          ? "Send recovery link"
                          : reset || callback
                            ? "Save AUB password"
                            : "Sign in"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
              )}
            </>
          )}
        </div>
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-destructive/10 p-3 text-xs leading-relaxed text-destructive"
          >
            {error}
          </p>
        ) : null}
        {message ? (
          <div
            role="status"
            className="mt-4 rounded-xl bg-success/10 p-3 text-xs leading-relaxed text-success"
          >
            {message}
            {session.user ? (
              <Link
                to={isOwner(session.profile) ? "/admin" : "/dashboard"}
                className="mt-3 block font-semibold underline"
              >
                Continue to my account
              </Link>
            ) : ownerSetup && submitted ? (
              <Link to="/login" className="mt-3 block font-semibold underline">
                I verified my email—go to sign in
              </Link>
            ) : null}
          </div>
        ) : null}
        {ownerSetup && connected ? (
          <details
            id="confirm-email"
            className="mt-5 rounded-xl border border-border bg-card p-4"
          >
            <summary className="cursor-pointer text-sm font-semibold">
              Confirm an AUB email link
            </summary>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Normally, click the confirmation link in your email. If its return
              address is not configured, you can confirm it here instead. Only
              this project’s actual Supabase confirmation link is accepted. Keep
              the link private: never send it to chat or support.
            </p>
            <form onSubmit={verifyLink} className="mt-4 space-y-3">
              <Input
                label="AUB email confirmation link (private)"
                type="password"
                value={verification}
                onChange={(e) => setVerification(e.target.value)}
                required
                autoComplete="off"
                maxLength={4096}
                placeholder="Paste your own AUB confirmation link"
              />
              <Button
                type="submit"
                size="sm"
                loading={verifying}
                disabled={!verification.trim()}
              >
                Verify my AUB email link
              </Button>
            </form>
            <p className="mt-3 text-2xs text-muted-foreground">
              If you already clicked the link, return to Sign in with the AUB
              password you chose. An expired/used link cannot be reused.
            </p>
          </details>
        ) : null}
        {!signup && !reset && !callback && connected ? (
          <div className="mt-6 rounded-2xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold">First owner sign-in?</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              A Supabase dashboard account is not automatically an AUB
              application account. Activate the designated owner email, verify
              it, then complete the authenticator check.
            </p>
            <Link
              to="/owner-setup"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-navy-800 px-4 py-2.5 text-xs font-semibold text-white"
            >
              Activate owner account
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : null}
        {connected && !signup && !forgot && !reset && !callback ? (
          <OwnerSetupGuide />
        ) : null}
        <div className="mt-6 flex flex-wrap justify-between gap-3 text-xs font-medium">
          <Link to={signup ? "/login" : "/signup"} className="underline">
            {signup ? "Already have access? Sign in" : "Request an account"}
          </Link>
          <Link
            to="/forgot-password"
            className="text-muted-foreground underline"
          >
            Forgot AUB password?
          </Link>
        </div>
        <p className="mt-6 flex items-start gap-2 text-2xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Owner operations require an additional authenticator check. Sessions
          end after five minutes of inactivity.
        </p>
      </div>
    </section>
  );
}
