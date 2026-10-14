import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import { Download, Plus, ShieldCheck, Wallet } from "lucide-react";
import { useAction } from "../lib/usePortal.js";
import { credit, date } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { downloadCsv } from "../../lib/exportCsv.js";
import { Transactions } from "./CustomerWorkspace.jsx";

export default function OwnerWorkspace() {
  const { snapshot } = useOutletContext();
  const path = useLocation().pathname;
  if (path.endsWith("/customers")) return <Customers snapshot={snapshot} />;
  if (path.endsWith("/treasury")) return <Treasury snapshot={snapshot} />;
  if (path.endsWith("/credit")) return <CreditRequests snapshot={snapshot} />;
  if (path.endsWith("/ledger"))
    return <Transactions rows={snapshot.transactions} />;
  if (path.endsWith("/security")) return <Audit snapshot={snapshot} />;
  if (path.endsWith("/settings"))
    return <Settings settings={snapshot.settings} />;
  return <Overview snapshot={snapshot} />;
}
function Overview({ snapshot }) {
  const activity = useMemo(() => {
    const totals = new Map();
    for (const tx of snapshot.transactions) {
      const day = tx.created_at.slice(0, 10);
      totals.set(day, (totals.get(day) || 0) + Number(tx.amount));
    }
    return [...totals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([day, volume]) => ({ day: day.slice(5), volume }));
  }, [snapshot.transactions]);
  const treasury = snapshot.wallets.find((w) => w.kind === "treasury");
  const metrics = [
    [
      "Approved customers",
      snapshot.customers.filter((u) => u.status === "approved").length,
      "/admin/customers",
    ],
    [
      "Awaiting review",
      snapshot.customers.filter((u) => u.status === "pending").length,
      "/admin/customers",
    ],
    [
      "Available treasury credits",
      credit(treasury?.balance),
      "/admin/treasury",
    ],
    [
      "Pending credit requests",
      snapshot.requests.filter((r) => r.status === "pending").length,
      "/admin/credit",
    ],
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value, to]) => (
          <Link to={to} key={label} className={panel}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="num mt-3 text-2xl font-semibold tracking-tight">
              {value}
            </p>
          </Link>
        ))}
      </div>
      <div
        className={`${panel} flex flex-wrap items-center justify-between gap-4`}
      >
        <div>
          <h2 className="text-base font-semibold">
            Your owner account is verified
          </h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Verified email and authenticator assurance protect these operations.
            Customers cannot activate accounts, issue credits or approve their
            own requests.
          </p>
        </div>
        <ShieldCheck className="h-8 w-8 text-gold-600" />
      </div>
      <section className={panel}>
        <h2 className="text-base font-semibold">
          Recent posted credit activity
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Daily volume from the latest recorded transactions. Internal AUB
          units, not cash.
        </p>
        {activity.length ? (
          <div className="mt-4 h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={activity}
                margin={{ left: -12, right: 8, top: 8, bottom: 0 }}
              >
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [credit(value), "Posted volume"]}
                  contentStyle={{
                    background: "hsl(var(--card))",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  isAnimationActive={false}
                  dataKey="volume"
                  stroke="#D4AF37"
                  fill="#D4AF37"
                  fillOpacity={0.12}
                  type="monotone"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">
            No posted activity yet.
          </p>
        )}
      </section>
      <Transactions rows={snapshot.transactions.slice(0, 8)} compact />
      <Audit
        snapshot={{ ...snapshot, audit: snapshot.audit.slice(0, 6) }}
        compact
      />
    </div>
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
function Treasury({ snapshot }) {
  const { execute, busy } = useAction();
  const [mode, setMode] = useState("issue");
  const [customer, setCustomer] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const treasury = snapshot.wallets.find((w) => w.kind === "treasury");
  const submit = async (e) => {
    e.preventDefault();
    const result = await execute(
      mode === "issue" ? "aub_issue_credits" : "aub_allocate",
      {
        ...(mode === "issue" ? {} : { p_user: customer }),
        p_amount: amount,
        p_reason: reason,
        p_key: key,
      },
      mode === "issue" ? "Treasury credits issued" : "Credits allocated",
    );
    if (result.ok) {
      setAmount("");
      setReason("");
      setKey(crypto.randomUUID());
    }
  };
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-navy-800 p-6 text-white">
        <Wallet className="h-6 w-6 text-gold-400" />
        <p className="mt-4 text-xs text-white/60">
          Available platform treasury
        </p>
        <p className="num mt-2 text-3xl font-bold tracking-tight">
          {credit(treasury?.balance)}
        </p>
        <p className="num mt-4 text-xs text-white/60">
          {treasury?.account_number || "Treasury account unavailable"}
        </p>
        <p className="mt-2 text-2xs text-gold-300">
          Internal inventory · No cash value
        </p>
      </div>
      <section className={`${panel} max-w-2xl`}>
        <h2 className="text-base font-semibold">
          Manage internal credit supply
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Issuing adds non-redeemable units to the treasury with a matching
          issuance record. Allocations debit the treasury and credit an approved
          customer. No money is created or deposited.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={mode === "issue" ? "primary" : "outline"}
            onClick={() => setMode("issue")}
          >
            <Plus className="h-3.5 w-3.5" />
            Issue treasury units
          </Button>
          <Button
            size="sm"
            variant={mode === "allocate" ? "primary" : "outline"}
            onClick={() => setMode("allocate")}
          >
            Allocate to customer
          </Button>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          {mode === "allocate" ? (
            <label className="block text-sm font-medium">
              Approved customer
              <select
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3"
              >
                <option value="">Choose a customer</option>
                {snapshot.customers
                  .filter((u) => u.status === "approved")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} · {u.email}
                    </option>
                  ))}
              </select>
            </label>
          ) : null}
          <Input
            label="Amount (AUB credits)"
            required
            type="number"
            min="0.01"
            max="10000000"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Input
            label="Allocation / issuance reason"
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" loading={busy}>
            Confirm {mode === "issue" ? "issuance" : "allocation"}
          </Button>
        </form>
      </section>
    </div>
  );
}
function CreditRequests({ snapshot }) {
  const { execute, busy } = useAction();
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState("");
  const names = Object.fromEntries(
    snapshot.customers.map((u) => [u.id, u.full_name]),
  );
  return (
    <section className={panel}>
      <h2 className="text-base font-semibold">
        Top-ups, advances and credit returns
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Approvals post against the real database ledger. The treasury must have
        sufficient units for allocations; a credit return requires the
        customer’s available balance.
      </p>
      <div className="mt-5 grid gap-3 xl:grid-cols-2">
        {snapshot.requests.map((r) => (
          <article key={r.id} className="rounded-xl border border-border p-4">
            <div className="flex flex-wrap justify-between gap-3">
              <p className="text-sm font-semibold capitalize">
                {r.kind} · {credit(r.amount)}
              </p>
              <Badge
                tone={
                  r.status === "approved"
                    ? "success"
                    : r.status === "declined"
                      ? "destructive"
                      : "warning"
                }
                size="sm"
              >
                {r.status}
              </Badge>
            </div>
            <p className="mt-2 text-xs">{names[r.user_id] || r.user_id}</p>
            <p className="mt-2 text-2xs text-muted-foreground">
              {date(r.created_at)}
            </p>
            <p className="mt-3 break-words text-sm text-muted-foreground">
              {r.note || "No note supplied"}
            </p>
            {r.status === "pending" ? (
              <div className="mt-4 flex gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setSelected({ id: r.id, decision: "approved" });
                    setReason("");
                  }}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setSelected({ id: r.id, decision: "declined" });
                    setReason("");
                  }}
                >
                  Decline
                </Button>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                {r.decision_reason}
              </p>
            )}
          </article>
        ))}
      </div>
      {!snapshot.requests.length ? (
        <p className="py-8 text-sm text-muted-foreground">
          No requests submitted.
        </p>
      ) : null}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Review credit request"
        description={selected ? `Decision: ${selected.decision}` : ""}
        size="sm"
      >
        <Input
          label="Decision reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={5}
          maxLength={500}
        />
        <Button
          className="mt-5"
          loading={busy}
          disabled={reason.trim().length < 5}
          onClick={async () => {
            const result = await execute(
              "aub_decide_request",
              {
                p_request: selected.id,
                p_decision: selected.decision,
                p_reason: reason,
              },
              "Credit request decision recorded",
            );
            if (result.ok) setSelected(null);
          }}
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
