import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase, friendlyError } from "../lib/supabase.js";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { panel } from "./Common.jsx";

export default function MfaGate() {
  const [factor, setFactor] = useState(null);
  const [enrollment, setEnrollment] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      setFactor(data?.totp?.find((f) => f.status === "verified") || null);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const enroll = async () => {
    setBusy(true);
    setError("");
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "AUB owner authenticator",
    });
    if (error) setError(friendlyError(error));
    else {
      setEnrollment(data);
      setFactor({ id: data.id });
    }
    setBusy(false);
  };
  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const challenge = await supabase.auth.mfa.challenge({
        factorId: factor.id,
      });
      if (challenge.error) throw challenge.error;
      const result = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId: challenge.data.id,
        code,
      });
      if (result.error) throw result.error;
      // The auth event reloads the verified server profile and assurance level.
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setBusy(false);
    }
  };
  const qr = enrollment?.totp?.qr_code;
  return (
    <div className="mx-auto max-w-lg py-8">
      <section className={panel}>
        <ShieldCheck className="h-8 w-8 text-gold-600" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">
          Verify owner access
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Your verified email is recognized. An authenticator code is required
          before owner records or controls can be opened. This requirement is
          also enforced by the database.
        </p>
        {!ready ? (
          <p className="mt-5 text-xs">Checking authenticators…</p>
        ) : !factor ? (
          <Button className="mt-5" loading={busy} onClick={enroll}>
            Set up my authenticator
          </Button>
        ) : (
          <form onSubmit={verify} className="mt-5 space-y-4">
            {enrollment ? (
              <div>
                <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                  Scan this QR code with an authenticator app. Store your
                  recovery arrangements securely; do not share this code or
                  setup secret with support.
                </p>
                {qr ? (
                  <img
                    alt="Owner authenticator enrollment QR code"
                    src={
                      qr.startsWith("data:")
                        ? qr
                        : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}`
                    }
                    className="mx-auto h-48 w-48 rounded-xl bg-white p-2"
                  />
                ) : null}
                <details className="mt-3 text-xs">
                  <summary>Manual setup key</summary>
                  <code className="mt-2 block break-all rounded-xl bg-secondary p-3">
                    {enrollment.totp.secret}
                  </code>
                </details>
              </div>
            ) : null}
            <Input
              label="Authenticator code"
              inputMode="numeric"
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              required
              minLength={6}
              maxLength={6}
              autoComplete="one-time-code"
            />
            <Button type="submit" loading={busy} disabled={code.length !== 6}>
              Verify and continue
            </Button>
          </form>
        )}
        {error ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
