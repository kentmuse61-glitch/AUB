import { useEffect, useState } from "react";
import { Fingerprint, Loader2, ShieldCheck, ShieldAlert } from "lucide-react";
import { Button } from "../../components/ui/Button.jsx";
import {
  assertPasskey,
  biometricSupport,
  platformAuthenticatorReady,
} from "../lib/biometrics.js";

/**
 * Biometric step-up gate.
 *
 * Rendered before a sensitive action (revealing card details, a large
 * transfer). Resolves only after a genuine WebAuthn user-verification gesture
 * and a verified signature — see lib/biometrics.js. Never renders a fake
 * "confirm" that could be clicked by a script.
 */
export default function BiometricGate({
  actionLabel = "this action",
  onVerified,
  onCancel,
  autoStart = true,
}) {
  const support = biometricSupport();
  const [state, setState] = useState(
    support.available ? "idle" : "unsupported",
  );
  const [message, setMessage] = useState("");
  const [platform, setPlatform] = useState(null);

  useEffect(() => {
    let active = true;
    platformAuthenticatorReady().then((ready) => {
      if (active) setPlatform(ready);
    });
    return () => {
      active = false;
    };
  }, []);

  const run = async () => {
    setState("waiting");
    setMessage("");
    try {
      const result = await assertPasskey();
      setState("verified");
      setMessage("Identity confirmed with your device biometrics.");
      onVerified?.(result);
    } catch (error) {
      setState("failed");
      setMessage(error?.message || "Biometric confirmation failed.");
    }
  };

  useEffect(() => {
    if (autoStart && support.available && platform) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, support.available, platform]);

  if (state === "unsupported")
    return (
      <div className="rounded-2xl border border-border bg-card p-5">
        <ShieldAlert className="h-6 w-6 text-warning" />
        <h3 className="mt-3 text-base font-semibold">
          Biometrics are not available here
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {support.reason} Add a passkey on a supported device, or use your
          authenticator code for owner-level actions.
        </p>
        {onCancel ? (
          <Button className="mt-4" size="sm" variant="outline" onClick={onCancel}>
            Go back
          </Button>
        ) : null}
      </div>
    );

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            state === "verified"
              ? "bg-success/12 text-success"
              : state === "failed"
                ? "bg-destructive/12 text-destructive"
                : "bg-navy-800/10 text-navy-800 dark:bg-navy-400/15 dark:text-navy-100"
          }`}
        >
          {state === "waiting" ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : state === "verified" ? (
            <ShieldCheck className="h-5 w-5" />
          ) : (
            <Fingerprint className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold">
            {state === "verified"
              ? "Confirmed"
              : state === "waiting"
                ? "Waiting for your biometrics…"
                : "Confirm it's you"}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {state === "verified"
              ? message
              : state === "waiting"
                ? "Use your fingerprint, face or screen lock to continue."
                : `AAUB needs a biometric confirmation before ${actionLabel}.`}
          </p>
          {message && state === "failed" ? (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {message}
            </p>
          ) : null}
        </div>
      </div>

      {state === "failed" ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={run}>
            Try again
          </Button>
          {onCancel ? (
            <Button size="sm" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}

      <p className="mt-4 text-[10px] leading-relaxed text-muted-foreground">
        {platform === false
          ? "No platform authenticator was detected. A security key will be offered instead."
          : "Your biometric data never leaves this device. AAUB only receives a signed challenge."}
      </p>
    </div>
  );
}
