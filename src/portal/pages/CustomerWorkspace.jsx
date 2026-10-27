import { useState } from "react";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import { ArrowRight, Download, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useAction } from "../lib/usePortal.js";
import { rpc } from "../lib/supabase.js";
import { money, CURRENCIES } from "../lib/currency.js";
import { date } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import AmountHelper from "../components/AmountHelper.jsx";
import { avatarUrl } from "../lib/external.js";
import CurrencySelect from "../components/CurrencySelect.jsx";
import CurrencyLedgerNotice from "../components/CurrencyLedgerNotice.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { downloadCsv } from "../../lib/exportCsv.js";
import Cards from "./Cards.jsx";
import SecurityCenter from "./SecurityCenter.jsx";

export default function CustomerWorkspace() {
  const { snapshot } = useOutletContext(),
    path = useLocation().pathname;
  const [currency, setCurrency] = useState("GHS");
  if (path.endsWith("/profile")) return <Profile profile={snapshot.profile} />;
  if (path.endsWith("/cards"))
    return <Cards snapshot={snapshot} />;
  if (path.endsWith("/security"))
    return <SecurityCenter snapshot={snapshot} />;
  const wallet = snapshot.wallets?.find((w) => w.currency === currency);
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Ghana cedi (₵) and US dollar ($) accounts are separate. No automatic
          exchange or real payout is connected.
        </p>
        <CurrencySelect value={currency} onChange={setCurrency} />
      </div>
      <CurrencyLedgerNotice ready={snapshot.currency_ready} />
      {path.endsWith("/transfer") ? (
        <Transfer
          key={currency}
          snapshot={snapshot}
          wallet={wallet}
          currency={currency}
        />
      ) : path.endsWith("/requests") ? (
        <Requests key={currency} snapshot={snapshot} currency={currency} />
      ) : path.endsWith("/transactions") ? (
        <Transactions
          rows={snapshot.transactions.filter((t) => t.currency === currency)}
          currency={currency}
        />
      ) : (
        <Overview snapshot={snapshot} wallet={wallet} currency={currency} />
      )}
    </div>
  );
}
function Overview({ snapshot, wallet, currency }) {
  const [hidden, setHidden] = useState(false);
  return (
    <div className="space-y-5">
      {snapshot.profile.status !== "approved" ? (
        <div className={panel}>
          <ShieldCheck className="h-6 w-6 text-gold-600" />
          <h2 className="mt-3 text-xl font-semibold">
            Your account is awaiting owner review
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Currency account access remains closed until approval. You can
            update contact details and use account support.
          </p>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {CURRENCIES.map((c) => {
          const a = snapshot.wallets?.find((w) => w.currency === c.code);
          return (
            <div className={panel} key={c.code}>
              <p className="text-xs font-medium text-muted-foreground">
                {c.name} · {c.code}
              </p>
              <p className="num mt-3 text-2xl font-semibold">
                {a ? money(a.balance, c.code) : "Account not activated"}
              </p>
              <p className="mt-2 text-[10px] text-warning">
                Account funds
              </p>
            </div>
          );
        })}
      </div>
      <div className="rounded-3xl bg-navy-800 p-6 text-white">
        <div className="flex justify-between gap-3">
          <p className="text-xs text-white/60">
            Available {currency} balance
          </p>
          <button
            onClick={() => setHidden((v) => !v)}
            aria-label={hidden ? "Show balance" : "Hide balance"}
            className="rounded-lg p-2 hover:bg-white/10"
          >
            {hidden ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        <p className="num mt-3 text-3xl font-bold">
          {hidden
            ? "••••••"
            : wallet
              ? money(wallet.available, currency)
              : "Currency account unavailable"}
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <p className="text-xs text-white/60">
            Held: {wallet ? money(wallet.held, currency) : "—"}
          </p>
          <p className="num break-all text-xs text-white/60">
            {wallet?.account_number ||
              "Created after currency setup and approval"}
          </p>
        </div>
        <p className="mt-3 text-[10px] text-gold-300">
          Account funds · deposits and payouts available
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          to="/dashboard/cards"
          className={`${panel} flex items-center justify-between text-sm font-semibold`}
        >
          Virtual cards · {snapshot.cards?.length || 0} issued
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/dashboard/security"
          className={`${panel} flex items-center justify-between text-sm font-semibold`}
        >
          Security & biometrics · {snapshot.passkeys?.length || 0} passkeys
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/dashboard/transfer"
          className={`${panel} flex items-center justify-between text-sm font-semibold`}
        >
          Transfer within a currency
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/dashboard/requests"
          className={`${panel} flex items-center justify-between text-sm font-semibold`}
        >
          Deposit / advance / withdrawal requests
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <Transactions
        rows={snapshot.transactions
          .filter((t) => t.currency === currency)
          .slice(0, 5)}
        currency={currency}
        compact
      />
    </div>
  );
}
function Transfer({ snapshot, wallet, currency }) {
  const { execute, busy } = useAction(),
    [recipient, setRecipient] = useState(""),
    [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [resolved, setResolved] = useState(null),
    [error, setError] = useState(""),
    [posted, setPosted] = useState(null),
    [key, setKey] = useState(() => crypto.randomUUID());
  const allowed =
    snapshot.currency_ready && snapshot.profile.status === "approved" && wallet;
  // Only recipients in the currency being sent, and only ones that still
  // resolve -- a stale entry is shown, but flagged.
  const saved = (snapshot.recipients || []).filter(
    (r) => r.currency === currency && r.resolved?.found,
  );
  const lookup = async () => {
    setError("");
    try {
      setResolved(
        await rpc("aub_money_lookup", {
          p_account: recipient,
          p_currency: currency,
        }),
      );
    } catch (e) {
      setError(e.message);
      setResolved(null);
    }
  };
  return (
    <section className={`${panel} max-w-2xl`}>
      <h2 className="text-base font-semibold">
        Transfer {currency} funds
      </h2>
      <p className="mt-2 text-xs text-muted-foreground">
        Available: {wallet ? money(wallet.available, currency) : "Unavailable"}.
        Recipient must have an approved account in the same currency. No FX or
        real bank transfer occurs.
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!resolved) return;
          const r = await execute(
            "aub_money_transfer",
            {
              p_account: resolved.account_number,
              p_currency: currency,
              p_amount: amount,
              p_note: note,
              p_key: key,
            },
            "Transfer posted",
          );
          if (r.ok) {
            setPosted(r.data);
            setKey(crypto.randomUUID());
            setAmount("");
            setResolved(null);
          }
        }}
      >
        {saved.length ? (
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
              Saved recipients
            </p>
            <div className="flex flex-wrap gap-2">
              {saved.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={!allowed}
                  onClick={() => {
                    setRecipient(r.account_number);
                    setResolved(null);
                    setError("");
                  }}
                  title={
                    r.resolved?.found
                      ? `${r.name} · ${r.account_number}`
                      : `${r.name} · account not found`
                  }
                  className={`rounded-full border px-3 py-1 text-xs ${
                    recipient === r.account_number
                      ? "border-navy-800 bg-navy-800 text-white dark:border-gold-500 dark:bg-gold-500 dark:text-navy-950"
                      : "border-border text-foreground hover:bg-muted"
                  } ${r.resolved?.found ? "" : "opacity-60"}`}
                >
                  {r.name}
                  {r.resolved?.found ? "" : " · not found"}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <Input
          label={`Recipient ${currency} account ID`}
          value={recipient}
          onChange={(e) => {
            setRecipient(e.target.value);
            setResolved(null);
          }}
          required
          disabled={!allowed}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={lookup}
          disabled={!allowed || !recipient}
        >
          Check recipient
        </Button>
        {resolved ? (
          <p className="rounded-xl bg-success/10 p-3 text-xs">
            {resolved.name} · {resolved.currency} · {resolved.account_number}
          </p>
        ) : null}
        <Input
          label={`Amount (${currency})`}
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={!allowed}
        />
        <AmountHelper
          currency={currency}
          disabled={!allowed}
          onUse={(value) => setAmount(String(value))}
        />
        <Input
          label="Note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          disabled={!allowed}
        />
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={!allowed || !resolved} loading={busy}>
          Confirm {currency} transfer
        </Button>
      </form>
      {posted ? (
        <p role="status" className="num mt-5 break-all text-xs text-success">
          Posted transaction: {posted}
        </p>
      ) : null}
    </section>
  );
}
function Requests({ snapshot, currency }) {
  const { execute, busy } = useAction(),
    [kind, setKind] = useState("topup"),
    [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [key, setKey] = useState(() => crypto.randomUUID());
  const allowed =
    snapshot.currency_ready && snapshot.profile.status === "approved";
  const rows = snapshot.requests.filter((r) => r.currency === currency),
    advances = snapshot.advances.filter((a) => a.currency === currency);
  return (
    <div className="space-y-5">
      <section className={panel}>
        <h2 className="text-base font-semibold">
          {currency} requests
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Withdrawal requests hold available funds immediately. Approval is
          recorded before settlement.
        </p>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await execute(
              "aub_money_request",
              {
                p_kind: kind,
                p_currency: currency,
                p_amount: amount,
                p_note: note,
                p_key: key,
              },
              "Request sent for review",
            );
            if (r.ok) {
              setAmount("");
              setNote("");
              setKey(crypto.randomUUID());
            }
          }}
        >
          <label className="text-sm font-medium">
            Request type
            <select
              className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              disabled={!allowed}
            >
              <option value="topup">Deposit / top-up</option>
              <option value="advance">Credit advance</option>
              <option value="withdrawal">Withdrawal request / hold</option>
            </select>
          </label>
          <Input
            label={`Amount (${currency})`}
            type="number"
            min="0.01"
            max="10000000"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={!allowed}
          />
          <Input
            label="Purpose / note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            disabled={!allowed}
            containerClassName="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} disabled={!allowed}>
              Submit {currency} request
            </Button>
          </div>
        </form>
      </section>
      <section className={panel}>
        <h2 className="text-base font-semibold">Requests in {currency}</h2>
        <div className="mt-4 space-y-3">
          {rows.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap justify-between gap-3 rounded-xl border border-border p-3"
            >
              <div>
                <p className="text-sm font-semibold capitalize">
                  {r.kind} · {money(r.amount, r.currency)}
                </p>
                <p className="mt-2 text-2xs text-muted-foreground">
                  {date(r.created_at)} · {r.decision_reason}
                </p>
                {r.settlement_reference ? (
                  <p className="mt-2 text-xs">
                    Settlement: {r.settlement_reference}
                  </p>
                ) : null}
              </div>
              <Badge
                tone={
                  r.status === "settled"
                    ? "success"
                    : r.status === "declined"
                      ? "destructive"
                      : "warning"
                }
              >
                {r.kind === "withdrawal" && r.status === "approved"
                  ? "Approved · not paid"
                  : r.status}
              </Badge>
            </div>
          ))}
        </div>
        {!rows.length ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No currency requests available.
          </p>
        ) : null}
      </section>
      <section className={panel}>
        <h2 className="text-base font-semibold">
          Outstanding advances · {currency}
        </h2>
        {advances.map((a) => (
          <Repayment key={a.id} advance={a} />
        ))}
        {!advances.length ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No advances in this currency.
          </p>
        ) : null}
      </section>
    </div>
  );
}
function Repayment({ advance }) {
  const { execute, busy } = useAction(),
    [amount, setAmount] = useState(""),
    [key, setKey] = useState(() => crypto.randomUUID());
  return (
    <form
      className="mt-4 grid items-end gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_180px_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await execute(
          "aub_money_repay",
          { p_advance: advance.id, p_amount: amount, p_key: key },
          "Repayment recorded",
        );
        if (r.ok) {
          setAmount("");
          setKey(crypto.randomUUID());
        }
      }}
    >
      <p className="text-sm font-semibold">
        Outstanding: {money(advance.outstanding, advance.currency)}
      </p>
      <Input
        label={`Repay (${advance.currency})`}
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
        Repay advance
      </Button>
    </form>
  );
}
export function Transactions({ rows, compact = false, currency }) {
  const currencies = [...new Set(rows.map((t) => t.currency))];
  return (
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="text-base font-semibold">
          {compact ? "Recent activity" : "Currency transaction records"}
          {currency ? ` · ${currency}` : ""}
        </h2>
        {!compact ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!rows.length}
            onClick={() =>
              downloadCsv(
                "aub-currency-ledger.csv",
                [
                  "AAUB · All Africans Union Bank",
                  "Time",
                  "Reference",
                  "Currency",
                  "Type",
                  "Signed amount",
                  "Note",
                ],
                rows.map((t) => [
                  "ACCOUNT FUNDS",
                  t.created_at,
                  t.reference,
                  t.currency,
                  t.kind,
                  String(t.delta ?? t.amount),
                  t.note,
                ]),
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        ) : null}
      </div>
      {currencies.length > 1 ? (
        <p className="mt-2 text-xs text-warning">
          Currencies are listed separately; no combined total or conversion is
          calculated.
        </p>
      ) : null}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              {[
                "Posted",
                "Reference",
                "Currency",
                "Movement",
                "Signed amount",
              ].map((title) => (
                <th key={title} className="pb-3 pr-3 font-medium">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr className="border-b border-border/60" key={t.id}>
                <td className="num whitespace-nowrap py-3 pr-3">
                  {date(t.created_at)}
                </td>
                <td className="num py-3 pr-3">{t.reference}</td>
                <td className="py-3 pr-3">
                  <Badge tone="navy" size="sm">
                    {t.currency}
                  </Badge>
                </td>
                <td className="py-3 pr-3 capitalize">
                  {t.kind.replaceAll("_", " ")}
                </td>
                <td className="num whitespace-nowrap py-3 text-right font-semibold">
                  {money(t.delta ?? t.amount, t.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? (
        <p className="py-5 text-sm text-muted-foreground">
          No currency movements available.
        </p>
      ) : null}
    </section>
  );
}
function Profile({ profile }) {
  const { execute, busy } = useAction(),
    [name, setName] = useState(profile.full_name),
    [phone, setPhone] = useState(profile.phone || "");
  return (
    <section className={`${panel} max-w-2xl`}>
      <div className="flex items-center gap-4">
        {/* A deterministic face for this account. The seed is a one-way hash of
            the user id, so the provider is handed something stable but not
            something it can trace back to an account. */}
        <img
          src={avatarUrl(profile.id)}
          alt=""
          width={56}
          height={56}
          loading="lazy"
          decoding="async"
          className="h-14 w-14 shrink-0 rounded-2xl border border-border bg-secondary object-cover"
        />
        <div>
          <h2 className="text-base font-semibold">Your minimum account details</h2>
          <p className="mt-1 text-2xs text-muted-foreground">
            {profile.email}
          </p>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Email, account permissions and balances are not editable here. Do not
        submit identity-document or card information.
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          execute(
            "aub_update_profile",
            { p_name: name, p_phone: phone },
            "Profile details saved",
          );
        }}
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
        <div className="flex gap-2">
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
