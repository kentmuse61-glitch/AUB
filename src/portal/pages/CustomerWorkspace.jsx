import { useState } from "react";
import { useLocation, Link, useOutletContext } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  Download,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { useAction } from "../lib/usePortal.js";
import { rpc } from "../lib/supabase.js";
import { credit, date } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { downloadCsv } from "../../lib/exportCsv.js";

export default function CustomerWorkspace() {
  const { snapshot } = useOutletContext();
  const path = useLocation().pathname;
  if (path.endsWith("/transfer")) return <Transfer snapshot={snapshot} />;
  if (path.endsWith("/requests")) return <Requests snapshot={snapshot} />;
  if (path.endsWith("/transactions"))
    return <Transactions rows={snapshot.transactions} />;
  if (path.endsWith("/profile")) return <Profile profile={snapshot.profile} />;
  return <Overview snapshot={snapshot} />;
}
function Overview({ snapshot }) {
  const [hidden, setHidden] = useState(false);
  const approved = snapshot.profile.status === "approved";
  const outstanding = snapshot.advances.reduce(
    (sum, a) => sum + Number(a.outstanding),
    0,
  );
  return (
    <div className="space-y-5">
      {!approved ? (
        <div className={panel}>
          <ShieldCheck className="h-6 w-6 text-gold-600" />
          <h2 className="mt-3 text-xl font-semibold">
            Your account is awaiting owner review
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Your email is verified. Credit access remains closed until your
            account is approved. You can contact support and update your minimum
            profile details.
          </p>
        </div>
      ) : null}
      <div className="relative overflow-hidden rounded-3xl bg-navy-800 p-6 text-white sm:p-8">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-gold-500/20 blur-3xl" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <p className="text-xs text-white/60">Available internal credits</p>
            <button
              aria-label={hidden ? "Show balance" : "Hide balance"}
              onClick={() => setHidden((v) => !v)}
              className="rounded-lg p-2 hover:bg-white/10"
            >
              {hidden ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          <p className="num mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            {hidden
              ? "••••••"
              : snapshot.wallet
                ? credit(snapshot.wallet.balance)
                : "Account not activated"}
          </p>
          <p className="num mt-4 text-xs text-white/60">
            {snapshot.wallet?.account_number ||
              "An AUB account ID is created after approval"}
          </p>
          <p className="mt-2 text-2xs text-gold-300">
            Non-redeemable · No cash value
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [
            "Credit requests",
            snapshot.requests.filter((r) => r.status === "pending").length,
          ],
          ["Credit advances outstanding", credit(outstanding)],
          ["Recorded transactions", snapshot.transactions.length],
        ].map(([label, value]) => (
          <div key={label} className={panel}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="num mt-3 text-xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          to="/dashboard/transfer"
          className={`${panel} flex items-center justify-between`}
        >
          <span className="flex items-center gap-3 text-sm font-semibold">
            <ArrowLeftRight className="h-5 w-5 text-gold-600" />
            Transfer AUB credits
          </span>
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/dashboard/requests"
          className={`${panel} flex items-center justify-between`}
        >
          <span className="text-sm font-semibold">
            Request a top-up or credit return
          </span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <Transactions rows={snapshot.transactions.slice(0, 5)} compact />
    </div>
  );
}
function Transfer({ snapshot }) {
  const { execute, busy } = useAction();
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [resolved, setResolved] = useState(null);
  const [error, setError] = useState("");
  const [reference, setReference] = useState(null);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const approved = snapshot.profile.status === "approved" && snapshot.wallet;
  const lookup = async () => {
    setError("");
    try {
      setResolved(await rpc("aub_lookup", { p_account: recipient }));
    } catch (e) {
      setError(e.message);
      setResolved(null);
    }
  };
  const send = async (e) => {
    e.preventDefault();
    if (!resolved) return;
    const result = await execute(
      "aub_transfer",
      {
        p_account: resolved.account_number,
        p_amount: amount,
        p_note: note,
        p_key: key,
      },
      "AUB credits transferred",
    );
    if (result.ok) {
      setReference(result.data);
      setKey(crypto.randomUUID());
      setAmount("");
      setResolved(null);
    }
  };
  return (
    <section className={`${panel} max-w-2xl`}>
      <h2 className="text-base font-semibold">
        Transfer to an approved AUB account
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Available: {credit(snapshot.wallet?.balance)}. Only internal units move;
        no bank or Mobile Money transfer is made.
      </p>
      {!approved ? (
        <p className="mt-4 text-sm text-warning">
          Your account must be approved first.
        </p>
      ) : null}
      <form onSubmit={send} className="mt-5 space-y-4">
        <Input
          label="Recipient AUB account ID"
          placeholder="AUB-0000100001"
          value={recipient}
          onChange={(e) => {
            setRecipient(e.target.value);
            setResolved(null);
          }}
          required
          disabled={!approved}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={lookup}
          disabled={!approved || !recipient.trim()}
        >
          Check recipient
        </Button>
        {resolved ? (
          <p className="rounded-xl bg-success/10 p-3 text-sm">
            Recipient: <strong>{resolved.name}</strong> ·{" "}
            {resolved.account_number}
          </p>
        ) : null}
        <Input
          label="Amount (AUB credits)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          required
          disabled={!approved}
        />
        <Input
          label="Note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          disabled={!approved}
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={busy} disabled={!approved || !resolved}>
          Confirm credit transfer
        </Button>
      </form>
      {reference ? (
        <p
          role="status"
          className="mt-5 break-all rounded-xl bg-success/10 p-3 text-xs"
        >
          Posted transaction: {reference}
        </p>
      ) : null}
    </section>
  );
}
function Requests({ snapshot }) {
  const { execute, busy } = useAction();
  const [kind, setKind] = useState("topup");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const approved = snapshot.profile.status === "approved";
  const submit = async (e) => {
    e.preventDefault();
    const result = await execute(
      "aub_submit_request",
      { p_kind: kind, p_amount: amount, p_note: note, p_key: key },
      "Request sent for owner review",
    );
    if (result.ok) {
      setAmount("");
      setNote("");
      setKey(crypto.randomUUID());
    }
  };
  return (
    <div className="space-y-5">
      <section className={panel}>
        <h2 className="text-base font-semibold">
          Make an internal credit request
        </h2>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Request type
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              disabled={!approved}
              className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              <option value="topup">Top-up / internal deposit</option>
              <option value="advance">AUB credit advance</option>
              <option value="withdrawal">Withdrawal / return credits</option>
            </select>
          </label>
          <Input
            label="Amount (AUB credits)"
            type="number"
            min="0.01"
            max="10000000"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={!approved}
          />
          <Input
            label="Purpose / note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            containerClassName="sm:col-span-2"
            disabled={!approved}
          />
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} disabled={!approved}>
              Send for owner approval
            </Button>
            {!approved ? (
              <p className="mt-3 text-xs text-warning">
                Your account must be approved before credit requests are
                available.
              </p>
            ) : null}
          </div>
        </form>
      </section>
      <section className={panel}>
        <h2 className="text-base font-semibold">Your requests</h2>
        <div className="mt-4 space-y-3">
          {snapshot.requests.length ? (
            snapshot.requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3"
              >
                <div>
                  <p className="text-sm font-semibold capitalize">
                    {r.kind} · {credit(r.amount)}
                  </p>
                  <p className="mt-1 text-2xs text-muted-foreground">
                    {date(r.created_at)}
                  </p>
                  {r.decision_reason ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {r.decision_reason}
                    </p>
                  ) : null}
                </div>
                <Badge
                  tone={
                    r.status === "approved"
                      ? "success"
                      : r.status === "declined"
                        ? "destructive"
                        : "warning"
                  }
                >
                  {r.status}
                </Badge>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              No requests submitted.
            </p>
          )}
        </div>
      </section>
      <section className={panel}>
        <h2 className="text-base font-semibold">
          Outstanding internal advances
        </h2>
        {snapshot.advances.length ? (
          snapshot.advances.map((a) => <Repayment key={a.id} advance={a} />)
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No internal credit advances.
          </p>
        )}
      </section>
    </div>
  );
}
function Repayment({ advance }) {
  const { execute, busy } = useAction();
  const [amount, setAmount] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const result = await execute(
          "aub_repay",
          { p_advance: advance.id, p_amount: amount, p_key: key },
          "Credit repayment recorded",
        );
        if (result.ok) {
          setAmount("");
          setKey(crypto.randomUUID());
        }
      }}
      className="mt-4 grid items-end gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_180px_auto]"
    >
      <div>
        <p className="text-sm font-semibold">
          Outstanding: {credit(advance.outstanding)}
        </p>
        <p className="mt-1 text-2xs text-muted-foreground">
          Internal units, not a real-money loan.
        </p>
      </div>
      <Input
        label="Repay credits"
        type="number"
        min="0.01"
        max={advance.outstanding}
        step="0.01"
        required
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        disabled={Number(advance.outstanding) === 0}
      />
      <Button
        type="submit"
        loading={busy}
        disabled={Number(advance.outstanding) === 0}
      >
        Repay
      </Button>
    </form>
  );
}
export function Transactions({ rows, compact = false }) {
  return (
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="text-base font-semibold">
          {compact ? "Recent activity" : "Your transaction records"}
        </h2>
        {!compact ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!rows.length}
            onClick={() =>
              downloadCsv(
                "aub-credit-transactions.csv",
                ["Time", "Reference", "Type", "Amount AUB credits", "Note"],
                rows.map((t) => [
                  t.created_at,
                  t.reference,
                  t.kind,
                  Number(t.delta ?? t.amount),
                  t.note,
                ]),
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        ) : null}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[550px] text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="pb-3 pr-3 font-medium">Posted</th>
              <th className="pb-3 pr-3 font-medium">Reference</th>
              <th className="pb-3 pr-3 font-medium">Movement</th>
              <th className="pb-3 text-right font-medium">AUB credits</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr className="border-b border-border/60" key={t.id}>
                <td className="num whitespace-nowrap py-3 pr-3">
                  {date(t.created_at)}
                </td>
                <td className="num py-3 pr-3">{t.reference}</td>
                <td className="py-3 pr-3 capitalize">
                  {t.kind.replaceAll("_", " ")}
                </td>
                <td
                  className={`num py-3 text-right font-semibold ${Number(t.delta) > 0 ? "text-success" : ""}`}
                >
                  {Number(t.delta ?? t.amount).toLocaleString("en-GH", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? (
        <p className="py-6 text-sm text-muted-foreground">
          No recorded credit movements.
        </p>
      ) : null}
    </section>
  );
}
function Profile({ profile }) {
  const { execute, busy } = useAction();
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone || "");
  return (
    <section className={`${panel} max-w-2xl`}>
      <h2 className="text-base font-semibold">Your minimum account details</h2>
      <p className="mt-2 text-xs text-muted-foreground">
        Email and permission changes are not editable here. Do not submit
        identity-document or payment-card information.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          execute(
            "aub_update_profile",
            { p_name: name, p_phone: phone },
            "Profile details saved",
          );
        }}
        className="mt-5 space-y-4"
      >
        <Input
          label="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          maxLength={120}
        />
        <Input
          label="Phone number (optional)"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          maxLength={25}
        />
        <Input label="Verified account email" value={profile.email} readOnly />
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="navy">{profile.status}</Badge>
          <Badge tone="outline">{profile.role}</Badge>
        </div>
        <Button type="submit" loading={busy}>
          Save contact details
        </Button>
      </form>
    </section>
  );
}
