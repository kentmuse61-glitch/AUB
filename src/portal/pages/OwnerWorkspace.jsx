import { useMemo, useState } from "react";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Wallet } from "lucide-react";
import { useAction } from "../lib/usePortal.js";
import { money, CURRENCIES } from "../lib/currency.js";
import { date } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import CurrencySelect from "../components/CurrencySelect.jsx";
import CurrencyLedgerNotice from "../components/CurrencyLedgerNotice.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { downloadCsv } from "../../lib/exportCsv.js";
import { Transactions } from "./CustomerWorkspace.jsx";

export default function OwnerWorkspace() {
  const { snapshot } = useOutletContext(),
    path = useLocation().pathname;
  const [currency, setCurrency] = useState("GHS");
  if (path.endsWith("/customers")) return <Customers snapshot={snapshot} />;
  if (path.endsWith("/security")) return <Audit snapshot={snapshot} />;
  if (path.endsWith("/settings"))
    return <Settings settings={snapshot.settings} />;
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Separate cedi and dollar evaluation accounts. No currency conversion
          or real payment is activated.
        </p>
        <CurrencySelect value={currency} onChange={setCurrency} />
      </div>
      <CurrencyLedgerNotice ready={snapshot.currency_ready} />
      {path.endsWith("/treasury") ? (
        <Treasury key={currency} snapshot={snapshot} currency={currency} />
      ) : path.endsWith("/credit") ? (
        <MoneyRequests snapshot={snapshot} currency={currency} />
      ) : path.endsWith("/ledger") ? (
        <Transactions
          rows={snapshot.transactions.filter((t) => t.currency === currency)}
          currency={currency}
        />
      ) : (
        <Overview snapshot={snapshot} currency={currency} />
      )}
    </div>
  );
}
function Overview({ snapshot, currency }) {
  const rows = snapshot.transactions.filter((t) => t.currency === currency);
  const activity = useMemo(() => {
    const map = new Map();
    if (
      snapshot.transactions.some(
        (t) =>
          t.currency === currency &&
          Number(t.amount) > Number.MAX_SAFE_INTEGER / 100,
      )
    )
      return [];
    for (const t of snapshot.transactions.filter(
      (t) => t.currency === currency,
    )) {
      const d = t.created_at.slice(0, 10);
      map.set(d, (map.get(d) || 0) + Number(t.amount));
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([d, volume]) => ({ day: d.slice(5), volume }));
  }, [snapshot.transactions, currency]);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {CURRENCIES.map((c) => {
          const a = snapshot.wallets.find(
            (a) => a.kind === "treasury" && a.currency === c.code,
          );
          return (
            <Link to="/admin/treasury" className={panel} key={c.code}>
              <p className="text-xs text-muted-foreground">
                {c.name} treasury · {c.code}
              </p>
              <p className="num mt-3 break-all text-2xl font-semibold">
                {a ? money(a.balance, c.code) : "Currency account unavailable"}
              </p>
              <p className="mt-2 text-[10px] text-warning">
                Evaluation funds only
              </p>
            </Link>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [
            "Approved customers",
            snapshot.customers.filter((c) => c.status === "approved").length,
          ],
          [
            "Pending review",
            snapshot.customers.filter((c) => c.status === "pending").length,
          ],
          [
            `${currency} pending requests`,
            snapshot.requests.filter(
              (r) => r.currency === currency && r.status === "pending",
            ).length,
          ],
        ].map(([label, value]) => (
          <div className={panel} key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="num mt-3 break-all text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className={panel}>
        <h2 className="text-base font-semibold">
          Recent {currency} evaluation activity
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Volume in one currency only. No GHS/USD combined total is calculated.
        </p>
        {activity.length ? (
          <div className="mt-4 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activity}>
                <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip
                  formatter={(v) => [money(v, currency), "Posted volume"]}
                  contentStyle={{
                    background: "hsl(var(--card))",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  dataKey="volume"
                  stroke="#D4AF37"
                  fill="#D4AF37"
                  fillOpacity={0.12}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            No safely plottable currency activity. Exact records remain in the
            ledger.
          </p>
        )}
      </div>
      <Transactions rows={rows.slice(0, 8)} currency={currency} compact />
      <Audit
        snapshot={{ ...snapshot, audit: snapshot.audit.slice(0, 6) }}
        compact
      />
    </div>
  );
}
function Treasury({ snapshot, currency }) {
  const { execute, busy } = useAction(),
    [mode, setMode] = useState("fund"),
    [customer, setCustomer] = useState(""),
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState(""),
    [key, setKey] = useState(() => crypto.randomUUID());
  const account = snapshot.wallets.find(
      (a) => a.kind === "treasury" && a.currency === currency,
    ),
    allowed = snapshot.currency_ready && account;
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-navy-800 p-6 text-white">
        <Wallet className="h-6 w-6 text-gold-400" />
        <p className="mt-4 text-xs text-white/60">
          Available {currency} treasury test balance
        </p>
        <p className="num mt-2 break-all text-3xl font-bold">
          {account
            ? money(account.available, currency)
            : "Currency account unavailable"}
        </p>
        <p className="num mt-4 break-all text-xs text-white/60">
          {account?.account_number}
        </p>
        <p className="mt-2 text-[10px] text-gold-300">
          Test funds · no physical money is received or paid
        </p>
      </div>
      <section className={`${panel} max-w-2xl`}>
        <h2 className="text-base font-semibold">
          {currency} evaluation funding and allocation
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Owner test funding has no configured business ceiling. Finite exact
          amounts and a matching source entry are required. Allocation debits
          this currency treasury and credits an approved customer account in the
          same currency. No bank deposit or foreign exchange happens.
        </p>
        <div className="mt-5 flex gap-2">
          <Button
            size="sm"
            variant={mode === "fund" ? "primary" : "outline"}
            onClick={() => setMode("fund")}
          >
            Fund test treasury
          </Button>
          <Button
            size="sm"
            variant={mode === "allocate" ? "primary" : "outline"}
            onClick={() => setMode("allocate")}
          >
            Allocate test funds
          </Button>
        </div>
        <form
          className="mt-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await execute(
              mode === "fund"
                ? "aub_money_fund_treasury"
                : "aub_money_allocate",
              {
                ...(mode === "fund" ? {} : { p_user: customer }),
                p_currency: currency,
                p_amount: amount,
                p_reason: reason,
                p_key: key,
              },
              "Currency evaluation posting recorded",
            );
            if (r.ok) {
              setAmount("");
              setReason("");
              setKey(crypto.randomUUID());
            }
          }}
        >
          {mode === "allocate" ? (
            <label className="block text-sm font-medium">
              Approved customer
              <select
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                disabled={!allowed}
                className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3"
              >
                <option value="">Choose a customer</option>
                {snapshot.customers
                  .filter((c) => c.status === "approved")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} · {c.email}
                    </option>
                  ))}
              </select>
            </label>
          ) : null}
          <Input
            label={`Amount (${currency})`}
            required
            type="text"
            inputMode="decimal"
            pattern="[0-9]+(\.[0-9]{1,2})?"
            maxLength={128}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={!allowed}
          />
          <Input
            label="Evaluation posting reason"
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={!allowed}
          />
          <Button type="submit" loading={busy} disabled={!allowed}>
            Confirm {currency} evaluation posting
          </Button>
        </form>
      </section>
    </div>
  );
}
function MoneyRequests({ snapshot, currency }) {
  const { execute, busy } = useAction(),
    [selected, setSelected] = useState(null),
    [reason, setReason] = useState(""),
    [method, setMethod] = useState(""),
    [reference, setReference] = useState(""),
    [confirmed, setConfirmed] = useState(false);
  const names = Object.fromEntries(
      snapshot.customers.map((c) => [c.id, c.full_name]),
    ),
    rows = snapshot.requests.filter((r) => r.currency === currency);
  const choose = (r, mode) => {
    setSelected({ request: r, mode });
    setReason("");
    setMethod("");
    setReference("");
    setConfirmed(false);
  };
  const save = async () => {
    const r =
      selected.mode === "settle"
        ? await execute(
            "aub_money_settle",
            {
              p_request: selected.request.id,
              p_method: method,
              p_reference: reference,
              p_test_confirmation: confirmed,
            },
            "Evaluation settlement recorded",
          )
        : await execute(
            "aub_money_decide_request",
            {
              p_request: selected.request.id,
              p_decision: selected.mode,
              p_reason: reason,
            },
            "Currency request reviewed",
          );
    if (r.ok) setSelected(null);
  };
  return (
    <section className={panel}>
      <h2 className="text-base font-semibold">
        {currency} deposits, advances and withdrawals
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Only this currency is shown. A withdrawal hold is retained after
        approval; the evaluation settlement is a separate recorded action and
        sends no real money.
      </p>
      <div className="mt-5 grid gap-3 xl:grid-cols-2">
        {rows.map((r) => (
          <article key={r.id} className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap justify-between gap-3">
              <p className="text-sm font-semibold capitalize">
                {r.kind} · {money(r.amount, r.currency)}
              </p>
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
            <p className="mt-2 text-xs">{names[r.user_id] || r.user_id}</p>
            <p className="mt-2 text-2xs text-muted-foreground">
              {date(r.created_at)} · {r.note}
            </p>
            {r.decision_reason ? (
              <p className="mt-3 text-xs text-muted-foreground">
                {r.decision_reason}
              </p>
            ) : null}
            {r.status === "pending" ? (
              <div className="mt-4 flex gap-2">
                <Button
                  size="sm"
                  disabled={busy || !snapshot.currency_ready}
                  onClick={() => choose(r, "approved")}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => choose(r, "declined")}
                >
                  Decline / release hold
                </Button>
              </div>
            ) : r.kind === "withdrawal" && r.status === "approved" ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => choose(r, "settle")}
                >
                  Record evaluation settlement
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => choose(r, "declined")}
                >
                  Reject / release hold
                </Button>
              </div>
            ) : null}
            {r.settlement_reference ? (
              <p className="mt-3 text-xs">
                {r.settlement_method} · {r.settlement_reference} · evaluation
                only
              </p>
            ) : null}
          </article>
        ))}
      </div>
      {!rows.length ? (
        <p className="py-6 text-sm text-muted-foreground">
          No currency requests available.
        </p>
      ) : null}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected?.mode === "settle"
            ? "Record test settlement"
            : "Review currency request"
        }
        size="sm"
      >
        {selected?.mode === "settle" ? (
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              This is an evaluation record, not a real cash payout or
              payment-provider confirmation.
            </p>
            <label className="block text-sm font-medium">
              Evaluation method
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3"
              >
                <option value="">Choose a test method</option>
                <option>Evaluation cash counter</option>
                <option>Evaluation external channel</option>
              </select>
            </label>
            <Input
              label="Evaluation settlement reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              minLength={5}
            />
            <label className="flex gap-2 text-xs">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              <span>
                No real money is paid; this records a test settlement only.
              </span>
            </label>
            <Button
              loading={busy}
              disabled={!method || reference.trim().length < 5 || !confirmed}
              onClick={save}
            >
              Confirm test settlement
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Input
              label="Decision reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={5}
              maxLength={500}
            />
            <Button
              loading={busy}
              disabled={reason.trim().length < 5}
              onClick={save}
            >
              Confirm decision
            </Button>
          </div>
        )}
      </Modal>
    </section>
  );
}
function Customers({ snapshot }) {
  const { execute, busy } = useAction();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState("");
  const customers = snapshot.customers.filter((u) =>
    `${u.full_name} ${u.email}`.toLowerCase().includes(search.toLowerCase()),
  );
  const choose = (user, status) => {
    setSelected({ user, status });
    setReason("");
  };
  const decide = async () => {
    const result = await execute(
      "aub_decide_customer",
      { p_user: selected.user.id, p_status: selected.status, p_reason: reason },
      "Customer decision recorded",
    );
    if (result.ok) setSelected(null);
  };
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Customer access review</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Email verification is required for approval. This is not government
            identity verification.
          </p>
        </div>
        <Input
          aria-label="Search customers"
          placeholder="Name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          containerClassName="w-full sm:w-64"
        />
      </div>
      <div className="mt-5 space-y-3">
        {customers.map((u) => (
          <article
            key={u.id}
            className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border p-4"
          >
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">{u.full_name}</h3>
              <p className="mt-1 break-all text-xs text-muted-foreground">
                {u.email}
              </p>
              <p className="mt-2 text-2xs text-muted-foreground">
                {u.phone || "No phone supplied"} · {date(u.created_at)}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge
                  tone={
                    u.status === "approved"
                      ? "success"
                      : u.status === "pending"
                        ? "warning"
                        : "destructive"
                  }
                  size="sm"
                >
                  {u.status}
                </Badge>
                <Badge
                  tone={u.email_verified ? "success" : "outline"}
                  size="sm"
                >
                  {u.email_verified ? "Email verified" : "Email not verified"}
                </Badge>
              </div>
              {u.decision_reason ? (
                <p className="mt-2 max-w-xl text-xs text-muted-foreground">
                  Last decision: {u.decision_reason}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={busy || u.status === "approved" || !u.email_verified}
                onClick={() => choose(u, "approved")}
              >
                {u.status === "suspended" ? "Restore" : "Approve"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  choose(u, u.status === "approved" ? "suspended" : "rejected")
                }
              >
                {u.status === "approved" ? "Suspend" : "Reject"}
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!customers.length ? (
        <p className="py-8 text-sm text-muted-foreground">
          No customers match this view.
        </p>
      ) : null}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Record customer decision"
        description={
          selected ? `${selected.user.full_name} — ${selected.status}` : ""
        }
        size="sm"
      >
        <Input
          label="Decision reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={5}
          maxLength={500}
          placeholder="Explain the review decision"
        />
        <p className="mt-3 text-xs text-muted-foreground">
          This reason is recorded and visible to the customer.
        </p>
        <Button
          className="mt-5"
          loading={busy}
          disabled={reason.trim().length < 5}
          onClick={decide}
        >
          Confirm decision
        </Button>
      </Modal>
    </section>
  );
}

function Audit({ snapshot, compact = false }) {
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">
          {compact ? "Recent owner activity" : "Server-side action history"}
        </h2>
        {!compact ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!snapshot.audit.length}
            onClick={() =>
              downloadCsv(
                "aub-owner-audit.csv",
                ["Time", "Actor ID", "Action", "Target", "Details"],
                snapshot.audit.map((a) => [
                  a.at,
                  a.actor_id,
                  a.action,
                  a.target,
                  JSON.stringify(a.details),
                ]),
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            Export audit
          </Button>
        ) : null}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Customer clients cannot edit or delete these records. Database project
        administrators retain infrastructure-level powers; recovery and legal
        retention remain the operator’s responsibility.
      </p>
      <ul className="mt-4 divide-y divide-border">
        {snapshot.audit.map((a) => (
          <li key={a.id} className="py-3">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="break-words text-sm font-semibold">{a.action}</p>
              <time className="text-2xs text-muted-foreground">
                {date(a.at)}
              </time>
            </div>
            <p className="num mt-1 break-all text-2xs text-muted-foreground">
              {a.target} · actor {a.actor_id}
            </p>
            {a.details?.reason ? (
              <p className="mt-2 text-xs">{a.details.reason}</p>
            ) : null}
          </li>
        ))}
      </ul>
      {!snapshot.audit.length ? (
        <p className="py-5 text-sm text-muted-foreground">
          No recorded owner operations.
        </p>
      ) : null}
    </section>
  );
}
function Settings({ settings }) {
  const { execute, busy } = useAction();
  const [open, setOpen] = useState(settings.registration_open);
  const [maintenance, setMaintenance] = useState(settings.maintenance);
  const [announcement, setAnnouncement] = useState(settings.announcement);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        execute(
          "aub_save_settings",
          {
            p_registration: open,
            p_maintenance: maintenance,
            p_announcement: announcement,
          },
          "System policy saved",
        );
      }}
      className={`${panel} max-w-2xl`}
    >
      <h2 className="text-base font-semibold">
        Registration and account policy
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Open registration only after email delivery, database access checks,
        support and applicable privacy requirements are configured. Confirm your
        authenticator and account recovery first.
      </p>
      <label className="mt-6 flex items-start gap-3 rounded-xl border border-border p-4 text-sm">
        <input
          type="checkbox"
          checked={open}
          onChange={(e) => setOpen(e.target.checked)}
          className="mt-1 accent-[#0B2A4A]"
        />
        <span>
          <strong className="block">Open customer registration</strong>
          <span className="mt-1 block text-xs text-muted-foreground">
            Email verification remains required. Customers still need your
            approval.
          </span>
        </span>
      </label>
      <label className="mt-3 flex items-start gap-3 rounded-xl border border-border p-4 text-sm">
        <input
          type="checkbox"
          checked={maintenance}
          onChange={(e) => setMaintenance(e.target.checked)}
          className="mt-1 accent-[#0B2A4A]"
        />
        <span>
          <strong className="block">Pause customer credit operations</strong>
          <span className="mt-1 block text-xs text-muted-foreground">
            Owner access remains available to restore service.
          </span>
        </span>
      </label>
      <Input
        containerClassName="mt-5"
        label="Account announcement"
        value={announcement}
        onChange={(e) => setAnnouncement(e.target.value)}
        maxLength={240}
      />
      <Button className="mt-5" type="submit" loading={busy}>
        Save system policy
      </Button>
    </form>
  );
}
