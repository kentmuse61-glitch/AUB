import { useEffect, useState } from "react";
import { AlertTriangle, Check, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "../../components/ui/Button.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { useHaptics } from "../../hooks/useHaptics.js";
import { panel } from "./Common.jsx";
import {
  confirmAuthenticator,
  currentAal2,
  listFactors,
  normaliseCode,
  startAuthenticator,
} from "../lib/mfa.js";

/* A second factor is the only thing the server accepts as authority for a
   card PIN reset, so a customer needs somewhere obvious to set one up. A
   passkey already satisfies this -- MfaGate in the card flow uses one when the
   device offers it -- but not every customer has a passkey, and not every
   browser supports them. An authenticator app covers the rest. */
export default function AuthenticatorCard() {
  const haptic = useHaptics();
  const [state, setState] = useState("loading"); // loading | none | enrolling | enrolled | aal2
  const [factorId, setFactorId] = useState(null);
  const [enrolment, setEnrolment] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = async () => {
    try {
      if (await currentAal2()) {
        setState("aal2");
        return;
      }
      const { verified } = await listFactors();
      if (verified.length) {
        setFactorId(verified[0].id);
        setState("enrolled");
        return;
      }
      setState("none");
    } catch (error) {
      setMessage(
        error?.message || "Could not read your security factors.",
      );
      setState("none");
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await refresh();
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enrol = async () => {
    setBusy(true);
    setMessage("");
    try {
      const started = await startAuthenticator();
      setEnrolment(started);
      setFactorId(started.id);
      setState("enrolling");
      haptic("medium");
    } catch (error) {
      setMessage(error?.message || "Could not start authenticator setup.");
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const upgraded = await confirmAuthenticator(factorId, code);
      if (upgraded) {
        setState("aal2");
        setCode("");
        haptic("success");
      } else {
        setMessage(
          "The code was accepted but this session is still not confirmed. Sign out and back in, then try again.",
        );
        haptic("error");
      }
    } catch (error) {
      const text = String(error?.message || "");
      // Supabase distinguishes a wrong code from an expired challenge; only the
      // first is the customer's mistake, so do not blame the customer for the
      // second.
      setMessage(
        /invalid|incorrect|mismatch|too many/i.test(text)
          ? "That code was not accepted. Check your authenticator app and use the current six digits."
          : "That confirmation could not be completed. Wait for a fresh code and try again.",
      );
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={panel} data-testid="authenticator-card">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Authenticator app</h2>
          <p className="text-sm text-slate-600">
            A six-digit code from Google Authenticator, 1Password or Authy.
            Required before a card PIN can be changed.
          </p>
        </div>
        {state === "aal2" ? (
          <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
        ) : (
          <Smartphone className="h-6 w-6 shrink-0 text-slate-400" aria-hidden="true" />
        )}
      </header>

      {message ? (
        <p
          className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
          role="status"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}

      {state === "loading" ? (
        <p className="mt-4 text-sm text-slate-500">Checking your security factors…</p>
      ) : null}

      {state === "none" ? (
        <div className="mt-4">
          <p className="text-sm text-slate-600">
            You have no second factor yet. Add one now so you can change a card
            PIN whenever you need to.
          </p>
          <Button className="mt-3" onClick={enrol} disabled={busy}>
            {busy ? "Preparing…" : "Set up authenticator"}
          </Button>
        </div>
      ) : null}

      {state === "enrolling" && enrolment ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
          <img
            src={enrolment.qrCode}
            alt="Scan this code with your authenticator app"
            className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-2"
          />
          <div className="text-sm">
            <p className="font-medium text-slate-900">
              1. Scan the code with your authenticator app
            </p>
            <p className="mt-1 text-slate-600">
              Or enter this key by hand:
              <code className="mt-1 block break-all rounded bg-slate-100 p-2 font-mono text-xs text-slate-800">
                {enrolment.secret}
              </code>
            </p>
            <p className="mt-2 font-medium text-slate-900">
              2. Enter the current six digits
            </p>
            <form className="mt-2 flex flex-wrap items-end gap-3" onSubmit={verify}>
              <Input
                label="Authenticator code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(normaliseCode(e.target.value))}
                containerClassName="w-40"
              />
              <Button type="submit" disabled={busy || code.length !== 6}>
                {busy ? "Verifying…" : "Confirm"}
              </Button>
            </form>
          </div>
        </div>
      ) : null}

      {state === "enrolled" ? (
        <div className="mt-4">
          <p className="text-sm text-slate-600">
            An authenticator is set up on your account. Confirm a code to raise
            this session to full security.
          </p>
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={verify}>
            <Input
              label="Authenticator code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(normaliseCode(e.target.value))}
              containerClassName="w-40"
            />
            <Button type="submit" disabled={busy || code.length !== 6}>
              {busy ? "Verifying…" : "Confirm"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={enrol}
              disabled={busy}
              title="Replace this authenticator with a new one"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Replace
            </Button>
          </form>
        </div>
      ) : null}

      {state === "aal2" ? (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Confirmed. This session is fully authenticated and can change a card
          PIN. AAUB asks again next time you sign in.
        </p>
      ) : null}
    </section>
  );
}
