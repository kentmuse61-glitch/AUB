import { useEffect, useState } from "react";
import {
  Fingerprint,
  KeyRound,
  Laptop,
  Lock,
  MapPin,
  Network,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useAction, useCapabilities } from "../lib/usePortal.js";
import { supabase } from "../lib/supabase.js";
import { date } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import {
  biometricSupport,
  platformAuthenticatorReady,
  registerPasskey,
} from "../lib/biometrics.js";
import { useHaptics } from "../../hooks/useHaptics.js";
import { useSessionContext } from "../../hooks/useExternal.js";
import { SOURCES } from "../lib/external.js";
import AuthenticatorCard from "../components/AuthenticatorCard.jsx";

export default function SecurityCenter({ snapshot }) {
  const capabilities = useCapabilities();
  const passkeys = snapshot?.passkeys || [];
  const events = snapshot?.security_events || [];
  const support = biometricSupport();
  const [platform, setPlatform] = useState(null);
  const [label, setLabel] = useState("This device");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const haptic = useHaptics();
  const { execute } = useAction();

  useEffect(() => {
    let active = true;
    platformAuthenticatorReady().then((ready) => {
      if (active) setPlatform(ready);
    });
    return () => {
      active = false;
    };
  }, []);

  const add = async () => {
    setBusy(true);
    setNotice("");
    try {
      await registerPasskey(label);
      setNotice("Passkey added. You can now confirm actions with biometrics.");
      haptic("success");
    } catch (error) {
      setNotice(error?.message || "The passkey could not be registered.");
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className={panel}>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-800/10 text-navy-800 dark:bg-navy-400/15 dark:text-navy-100">
            <Fingerprint className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold">Biometrics & passkeys</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              AAUB uses WebAuthn passkeys. Your fingerprint, face or screen lock
              stays on your device — AAUB only ever receives a signed challenge,
              and a signature is verified before any sensitive action proceeds.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Stat
            icon={<ShieldCheck className="h-4 w-4" />}
            label="Passkeys"
            value={String(passkeys.length)}
          />
          <Stat
            icon={<Laptop className="h-4 w-4" />}
            label="Platform authenticator"
            value={
              platform === null
                ? "Checking…"
                : platform
                  ? "Available"
                  : "Not detected"
            }
          />
          <Stat
            icon={<Lock className="h-4 w-4" />}
            label="Card reveal step-up"
            value={
              capabilities?.biometricsForCards ? "Biometric required" : "PIN only"
            }
          />
        </div>

        {!support.available ? (
          <p className="mt-4 rounded-xl bg-warning/10 p-3 text-xs text-warning">
            {support.reason}
          </p>
        ) : (
          <form
            className="mt-5 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input
              label="Device name"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              containerClassName="min-w-[220px] flex-1"
            />
            <Button type="submit" loading={busy}>
              <Fingerprint className="h-3.5 w-3.5" />
              Add a passkey
            </Button>
          </form>
        )}

        {notice ? (
          <p
            role="status"
            className={`mt-3 text-xs ${
              notice.startsWith("Passkey added")
                ? "text-success"
                : "text-destructive"
            }`}
          >
            {notice}
          </p>
        ) : null}

        <div className="mt-5 space-y-2">
          {passkeys.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {p.device_label || "Unnamed device"}
                </p>
                <p className="num mt-1 text-2xs text-muted-foreground">
                  Added {date(p.created_at)} · last used{" "}
                  {p.last_used_at ? date(p.last_used_at) : "never"} ·{" "}
                  {p.alg === -7 ? "ES256" : p.alg === -257 ? "RS256" : `alg ${p.alg}`}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  execute(
                    "aub_passkey_delete",
                    { p_id: p.id },
                    "Passkey removed",
                  )
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          ))}
        </div>
        {!passkeys.length ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No passkeys yet. Add one to enable biometric confirmation for card
            reveals, PIN resets and large transfers.
          </p>
        ) : null}
      </section>

      {/* A server-side second factor. A passkey already satisfies this, but not
          every device offers one, so the authenticator app is always available. */}
      <AuthenticatorCard />

      <PasswordCard />

      <section className={panel}>
        <h2 className="text-base font-semibold">Security log</h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Every card reveal, failed PIN, control change and passkey use is
          recorded here. Entries cannot be edited or deleted.
        </p>
        <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
          {events.map((e) => (
            <div
              key={e.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {e.event.replaceAll(".", " · ").replaceAll("_", " ")}
                </p>
                {e.detail && Object.keys(e.detail).length ? (
                  <p className="num mt-1 break-all text-2xs text-muted-foreground">
                    {Object.entries(e.detail)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
              <p className="num shrink-0 text-2xs text-muted-foreground">
                {date(e.at)}
              </p>
            </div>
          ))}
        </div>
        {!events.length ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Nothing recorded yet.
          </p>
        ) : null}
      </section>

      <section className={panel}>
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
          <div>
            <h2 className="text-base font-semibold">
              What AAUB will never ask you for
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
              <li>· Your password, PIN or an authenticator code, in chat or by email.</li>
              <li>· A full card number, CVV or a government ID document.</li>
              <li>· Remote access to your device.</li>
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Owner-level actions additionally require an authenticator code
              (aal2). A customer session alone can never approve accounts or move
              treasury funds.
            </p>
          </div>
        </div>
      </section>

      <SessionCard />
      <DataSourcesCard />
    </div>
  );
}

/* ── This session ───────────────────────────────────────────────────────────
   Where the browser says it is calling from. Every value comes from a public
   keyless source and describes the NETWORK the session arrived on — never the
   identity behind it. It is advisory context for the customer, not an access
   control: nothing in the ledger or in an RPC reads it, so a customer behind a
   VPN is not treated differently.                                        */
function SessionCard() {
  const { location, network, risk, ready } = useSessionContext();
  const tone = risk?.isVpn || risk?.isProxy || risk?.isDatacenter ? "warning" : "success";

  return (
    <section className={panel}>
      <div className="flex items-start gap-3">
        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">This session</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Shown so you can recognise a sign-in you did not make. It describes
            the network your browser reached us from, not who you are, and it
            never affects what you are allowed to do.
          </p>

          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <Stat
              icon={<MapPin className="h-3 w-3" />}
              label="Approximate location"
              value={
                ready
                  ? [location?.city, location?.country].filter(Boolean).join(", ") ||
                    "Not resolvable"
                  : "Checking…"
              }
            />
            <Stat
              icon={<Network className="h-3 w-3" />}
              label="Network"
              value={
                ready
                  ? network?.isp || network?.domain || "Not resolvable"
                  : "Checking…"
              }
            />
            <Stat
              icon={<ShieldCheck className="h-3 w-3" />}
              label="Privacy signals"
              value={
                ready ? (
                  <span className={tone === "warning" ? "text-warning" : undefined}>
                    {risk ? `${risk.grade || "—"} · risk ${risk.riskScore}/100` : "Not resolvable"}
                  </span>
                ) : (
                  "Checking…"
                )
              }
            />
          </div>

          {risk && (risk.isVpn || risk.isProxy || risk.isDatacenter) ? (
            <p className="mt-3 rounded-xl border border-warning/30 bg-warning/8 px-3 py-2 text-xs leading-relaxed">
              This connection looks like{" "}
              {[
                risk.isVpn ? "a VPN" : null,
                risk.isProxy ? "a proxy" : null,
                risk.isDatacenter ? "a datacenter" : null,
              ]
                .filter(Boolean)
                .join(", ")}
              . That is allowed, but if you are on an ordinary home or mobile
              connection it is worth checking your own network before signing in.
            </p>
          ) : null}

          <p className="mt-3 text-2xs text-muted-foreground">
            {ready
              ? "Sources: GeoJS, ipwho.is and HackMyIP. Each is optional — if one is unreachable its row simply says so."
              : "Contacting three public reference sources…"}
            {location?.timezone || network?.timezone
              ? ` Local timezone reported: ${location?.timezone || network?.timezone}.`
              : ""}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ── Data sources ─────────────────────────────────────────────────────────
   The honest counterpart to using third parties at all: a plain list of who is
   contacted, why, and what leaves the browser. If a source is ever added to
   external.js without an entry here, that is a bug — the registry and this
   panel must agree.                                                    */
function DataSourcesCard() {
  const entries = Object.entries(SOURCES);
  return (
    <section className={panel}>
      <div className="flex items-start gap-3">
        <Network className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Reference data AAUB fetches</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            AAUB has no server of its own for these, so a few public, keyless
            services are called directly from your browser. None of them can
            change your balance: every figure below is decorative, and the
            ledger is the only authority on your money.
          </p>
          <ul className="mt-4 space-y-2">
            {entries.map(([id, s]) => (
              <li
                key={id}
                className="rounded-xl border border-border px-3 py-2 text-xs leading-relaxed"
              >
                <span className="font-semibold text-foreground">{s.name}</span>
                <span className="text-muted-foreground"> — {s.purpose}.</span>
                <span className="mt-0.5 block text-2xs text-muted-foreground">
                  Sends: {s.sends}.
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-2xs text-muted-foreground">
            No account number, name, balance, card number, password or sign-in
            token is ever sent to any of them.
          </p>
        </div>
      </div>
    </section>
  );
}

function Stat({ icon, label, value }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <span className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </span>
      <p className="mt-2 text-sm font-semibold">{value}</p>
    </div>
  );
}

function PasswordCard() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState({ busy: false, message: "", ok: false });

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) {
      setState({ busy: false, message: "The two passwords do not match.", ok: false });
      return;
    }
    if (password.length < 10) {
      setState({
        busy: false,
        message: "Use at least 10 characters.",
        ok: false,
      });
      return;
    }
    setState({ busy: true, message: "", ok: false });
    const { error } = await supabase.auth.updateUser({ password });
    setState({
      busy: false,
      ok: !error,
      message: error
        ? error.message
        : "Password updated. Other sessions stay signed in — sign out everywhere if this was not you.",
    });
    if (!error) {
      setPassword("");
      setConfirm("");
    }
  };

  return (
    <section className={panel}>
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-navy-800 dark:text-navy-100" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Password</h2>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Use a unique AAUB password of at least 10 characters. Changing it
            does not sign out your other devices.
          </p>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <div className="sm:col-span-2">
              <Button type="submit" loading={state.busy}>
                Update password
              </Button>
            </div>
          </form>
          {state.message ? (
            <p
              role={state.ok ? "status" : "alert"}
              className={`mt-3 text-xs ${state.ok ? "text-success" : "text-destructive"}`}
            >
              {state.message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
