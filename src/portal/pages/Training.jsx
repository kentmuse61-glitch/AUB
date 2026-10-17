import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FlaskConical,
  Landmark,
  LockKeyhole,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import CurrencySelect from "../components/CurrencySelect.jsx";
import { useTraining } from "../training/store.js";
import { available, testMoney } from "../training/ledger.js";
import { SupportingPhoto, panel } from "../components/Common.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { downloadCsv } from "../../lib/exportCsv.js";
import { date } from "../lib/config.js";

export default function Training() {
  const currency = useTraining((s) => s.currency);
  const setCurrency = useTraining((s) => s.setCurrency);
  const books = useTraining((s) => s.books);
  const book = books[currency];
  const fmt = (value) => testMoney(value, currency);
  const actor = useTraining((s) => s.actor),
    setActor = useTraining((s) => s.setActor),
    run = useTraining((s) => s.run),
    reset = useTraining((s) => s.reset);
  const [tab, setTab] = useState("customers"),
    [label, setLabel] = useState(""),
    [depositCustomer, setDepositCustomer] = useState(""),
    [depositAmount, setDepositAmount] = useState(""),
    [receipt, setReceipt] = useState("EVAL-RCPT-001"),
    [confirmReceipt, setConfirmReceipt] = useState(false),
    [withdrawAmount, setWithdrawAmount] = useState(""),
    [dialog, setDialog] = useState(null),
    [reason, setReason] = useState(""),
    [method, setMethod] = useState(""),
    [settlement, setSettlement] = useState("EVAL-PAYOUT-001"),
    [confirmSettlement, setConfirmSettlement] = useState(false);
  const isStaff = actor.role === "staff",
    current = book.customers.find((c) => c.id === actor.customerId);
  const names = Object.fromEntries(book.customers.map((c) => [c.id, c.label]));
  const result = (type, payload, message) => {
    const value = run(type, payload);
    if (value.ok) toast.success(message);
    else
      toast.error("Practice action not completed", {
        description: value.error.message,
      });
    return value.ok;
  };
  const openDecision = (type, payload, title) => {
    setDialog({ type, payload, title });
    setReason("");
    setMethod("");
    setConfirmSettlement(false);
  };
  const confirm = () => {
    const payload =
      dialog.type === "withdrawal.settle"
        ? {
            ...dialog.payload,
            method,
            reference: settlement,
            practiceSettlement: confirmSettlement,
          }
        : { ...dialog.payload, reason };
    if (result(dialog.type, payload, "Practice record updated"))
      setDialog(null);
  };
  const pendingDeposits = book.deposits.filter(
      (d) => d.status === "pending",
    ).length,
    pendingWithdrawals = book.withdrawals.filter((r) =>
      ["pending", "approved"].includes(r.status),
    ).length;
  const rows = isStaff
    ? book.withdrawals
    : book.withdrawals.filter((r) => r.customerId === current?.id);
  return (
    <section className="mx-auto max-w-7xl px-4 py-8 pb-32 sm:px-8">
      <div
        className="mb-5 rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-4"
        role="note"
      >
        <div className="flex items-center gap-2 text-sm font-bold">
          <FlaskConical className="h-5 w-5 text-amber-600" />
          STAFF EVALUATION — TEST FUNDS ONLY
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Fictional customers and simulated cash records, stored only in this
          browser. This is not your verified bank/CEO login. Do not enter real
          customer information, accept deposits or send real money through this
          workspace.
        </p>
      </div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border bg-card p-4">
        <div>
          <p className="text-sm font-semibold">
            Cedi and dollar practice accounts
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Separate GHS (₵) and USD ($) balances. No exchange rate or automatic
            conversion is configured.
          </p>
        </div>
        <CurrencySelect
          label="Practice account currency"
          value={currency}
          onChange={(code) => {
            setCurrency(code);
            setDepositAmount("");
            setWithdrawAmount("");
            setReceipt(`EVAL-${code}-RCPT-001`);
            setSettlement(`EVAL-${code}-PAYOUT-001`);
            setConfirmReceipt(false);
            setDialog(null);
          }}
        />
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        {["GHS", "USD"].map((code) => (
          <div
            key={code}
            className="rounded-xl border border-border bg-card p-3"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {code} test cash till
            </p>
            <p className="num mt-1 text-lg font-semibold">
              {testMoney(books[code].tillCents, code)}
            </p>
          </div>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-gold-600">
            AAUB workflow laboratory
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Staff evaluation workspace
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Create practice customers, approve their accounts, record test
            receipts and walk through withdrawal holds, approvals and
            settlement.
          </p>
        </div>
        <Link
          to="/assistant"
          className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold"
        >
          Ask the robot
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <SupportingPhoto
        src="/images/scene-desk.webp"
        alt="A Ghanaian analyst reviewing records in an office"
        caption="Practice the controls. Never substitute test records for actual cash."
      />
      <div
        className={`${panel} mb-5 flex flex-wrap items-center justify-between gap-4`}
      >
        <div>
          <p className="text-sm font-semibold">Workspace view</p>
          <p className="mt-1 text-2xs text-muted-foreground">
            These are practice personas, not authenticated users.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={isStaff ? "primary" : "outline"}
            onClick={() => setActor({ role: "staff", customerId: null })}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Practice staff view
          </Button>
          <select
            aria-label="Switch to practice customer"
            value={isStaff ? "" : actor.customerId || ""}
            onChange={(e) => {
              if (e.target.value) {
                setActor({ role: "customer", customerId: e.target.value });
                setTab("withdrawals");
              }
            }}
            className="h-9 max-w-full rounded-xl border border-input bg-background px-3 text-xs"
          >
            <option value="">Switch to a customer…</option>
            {book.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} · {c.number}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (
                window.confirm(
                  "Clear all fictional evaluation records on this browser? This does not affect any real database.",
                )
              ) {
                reset();
                setTab("customers");
              }
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset test records
          </Button>
        </div>
      </div>
      {isStaff ? (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Practice cash till", fmt(book.tillCents), Landmark],
              ["Fictional customers", String(book.customers.length), Users],
              ["Pending test receipts", String(pendingDeposits), Receipt],
              ["Unsettled withdrawals", String(pendingWithdrawals), Wallet],
            ].map(([name, value, Icon]) => (
              <div key={name} className={panel}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{name}</p>
                  <Icon className="h-4 w-4 text-gold-600" />
                </div>
                <p className="num mt-3 text-2xl font-semibold tracking-tight">
                  {value}
                </p>
                <p className="mt-1 text-[9px] font-semibold uppercase tracking-widest text-amber-600">
                  Evaluation only
                </p>
              </div>
            ))}
          </div>
          <nav
            aria-label="Staff evaluation sections"
            className="mb-5 flex gap-2 overflow-x-auto pb-2"
          >
            {[
              ["customers", "Customers & approval"],
              ["deposits", "Cash deposit practice"],
              ["withdrawals", "Withdrawals & holds"],
              ["audit", "Ledger & audit"],
            ].map(([id, title]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-current={tab === id ? "page" : undefined}
                className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-semibold ${tab === id ? "bg-navy-800 text-white" : "bg-secondary text-muted-foreground"}`}
              >
                {title}
              </button>
            ))}
          </nav>
          {tab === "customers" ? (
            <div className="grid gap-4 lg:grid-cols-[.8fr_1.2fr]">
              <section className={panel}>
                <h2 className="text-lg font-semibold">
                  Add a practice customer
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Use a fictional nickname, for example Customer A. No email,
                  phone, password or ID document is requested. This does not
                  create a private login.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (
                      result(
                        "customer.create",
                        { label },
                        "Fictional customer created",
                      )
                    )
                      setLabel("");
                  }}
                  className="mt-5 space-y-4"
                >
                  <Input
                    label="Fictional customer nickname"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Customer A"
                    minLength={2}
                    maxLength={60}
                    required
                  />
                  <Button type="submit">
                    <Users className="h-4 w-4" />
                    Create practice customer
                  </Button>
                </form>
                <div className="mt-6 rounded-xl bg-secondary p-4">
                  <p className="text-xs font-semibold">Suggested first run</p>
                  <ol className="mt-2 space-y-2 text-xs leading-relaxed text-muted-foreground">
                    <li>1. Create Customer A.</li>
                    <li>2. Approve the practice account.</li>
                    <li>
                      3. Open Cash deposit practice and record a test receipt.
                    </li>
                    <li>
                      4. Approve the receipt to credit the practice balance.
                    </li>
                    <li>5. Switch to Customer A and request a withdrawal.</li>
                  </ol>
                </div>
              </section>
              <section className={panel}>
                <h2 className="text-lg font-semibold">
                  Practice customer register
                </h2>
                <div className="mt-4 space-y-3">
                  {book.customers.map((c) => (
                    <article
                      key={c.id}
                      data-testid={`practice-customer-${c.number}`}
                      className="rounded-xl border border-border p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold">{c.label}</p>
                          <p className="num mt-1 text-2xs text-muted-foreground">
                            {c.number}
                          </p>
                        </div>
                        <Badge
                          tone={
                            c.status === "approved"
                              ? "success"
                              : c.status === "pending"
                                ? "warning"
                                : "destructive"
                          }
                          size="sm"
                        >
                          {c.status}
                        </Badge>
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt className="text-[10px] text-muted-foreground">
                            Total · test
                          </dt>
                          <dd className="num mt-1 font-semibold">
                            {fmt(c.balanceCents)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-muted-foreground">
                            Held · test
                          </dt>
                          <dd className="num mt-1 font-semibold">
                            {fmt(c.heldCents)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-muted-foreground">
                            Available · test
                          </dt>
                          <dd className="num mt-1 font-semibold">
                            {fmt(available(c))}
                          </dd>
                        </div>
                      </dl>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {c.status !== "approved" ? (
                          <Button
                            size="sm"
                            onClick={() =>
                              openDecision(
                                "customer.decide",
                                { customerId: c.id, status: "approved" },
                                `Approve ${c.label}`,
                              )
                            }
                          >
                            Approve account
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openDecision(
                                "customer.decide",
                                { customerId: c.id, status: "suspended" },
                                `Suspend ${c.label}`,
                              )
                            }
                          >
                            Suspend account
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setActor({ role: "customer", customerId: c.id });
                            setTab("withdrawals");
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Customer view
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
                {!book.customers.length ? (
                  <p className="py-8 text-sm text-muted-foreground">
                    No fictional customers yet. Add your first practice
                    customer.
                  </p>
                ) : null}
              </section>
            </div>
          ) : null}
          {tab === "deposits" ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <section className={panel}>
                <h2 className="text-lg font-semibold">
                  Record a test cash receipt
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Recording is not approval. The balance changes only after the
                  pending receipt is approved. No real cash is accepted by this
                  website.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (
                      result(
                        "deposit.record",
                        {
                          customerId: depositCustomer,
                          amount: depositAmount,
                          receipt,
                          practiceReceipt: confirmReceipt,
                        },
                        "Test receipt queued for approval",
                      )
                    ) {
                      setDepositAmount("");
                      setConfirmReceipt(false);
                    }
                  }}
                  className="mt-5 space-y-4"
                >
                  <label className="block text-sm font-medium">
                    Approved practice customer
                    <select
                      aria-label="Deposit practice customer"
                      value={depositCustomer}
                      onChange={(e) => setDepositCustomer(e.target.value)}
                      required
                      className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      <option value="">Choose an account</option>
                      {book.customers
                        .filter((c) => c.status === "approved")
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label} · {c.number}
                          </option>
                        ))}
                    </select>
                  </label>
                  <Input
                    label={`Test cash amount (${currency})`}
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    required
                  />
                  <Input
                    label="Evaluation receipt reference"
                    value={receipt}
                    onChange={(e) => setReceipt(e.target.value.toUpperCase())}
                    required
                    maxLength={50}
                  />
                  <label className="flex items-start gap-2 text-xs leading-relaxed">
                    <input
                      type="checkbox"
                      checked={confirmReceipt}
                      onChange={(e) => setConfirmReceipt(e.target.checked)}
                      required
                      className="mt-1"
                    />
                    <span>
                      I am recording a simulated cash receipt. No actual money
                      is being collected.
                    </span>
                  </label>
                  <Button type="submit" disabled={!confirmReceipt}>
                    Record test receipt
                  </Button>
                </form>
              </section>
              <section className={panel}>
                <h2 className="text-lg font-semibold">
                  Receipt approval queue
                </h2>
                <div className="mt-4 space-y-3">
                  {book.deposits.map((d) => (
                    <article
                      key={d.id}
                      data-testid={`practice-deposit-${d.receipt}`}
                      className="rounded-xl border border-border p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="text-sm font-semibold">
                          {names[d.customerId]} · {fmt(d.cents)}
                        </p>
                        <Badge
                          size="sm"
                          tone={
                            d.status === "approved"
                              ? "success"
                              : d.status === "pending"
                                ? "warning"
                                : "destructive"
                          }
                        >
                          {d.status}
                        </Badge>
                      </div>
                      <p className="num mt-2 text-2xs text-muted-foreground">
                        {d.receipt} · {date(d.createdAt)}
                      </p>
                      {d.status === "pending" ? (
                        <div className="mt-4 flex gap-2">
                          <Button
                            size="sm"
                            onClick={() =>
                              result(
                                "deposit.approve",
                                { id: d.id },
                                "Test receipt approved and practice balance credited",
                              )
                            }
                          >
                            Approve deposit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openDecision(
                                "deposit.reject",
                                { id: d.id },
                                "Reject test receipt",
                              )
                            }
                          >
                            Reject receipt
                          </Button>
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
                {!book.deposits.length ? (
                  <p className="py-8 text-sm text-muted-foreground">
                    No test cash receipts recorded.
                  </p>
                ) : null}
              </section>
            </div>
          ) : null}
        </>
      ) : (
        <section className={`${panel} mb-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-gold-600">
                Fictional customer view
              </p>
              <h2 className="mt-2 text-2xl font-semibold">
                {current?.label || "Choose a practice customer"}
              </h2>
              <p className="num mt-2 text-2xs text-muted-foreground">
                {current?.number}
              </p>
            </div>
            <Badge
              tone={current?.status === "approved" ? "success" : "warning"}
            >
              {current?.status || "No account"}
            </Badge>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              ["Total test balance", current?.balanceCents],
              ["Reserved for withdrawal", current?.heldCents],
              ["Available test funds", current ? available(current) : 0],
            ].map(([name, value]) => (
              <div key={name} className="rounded-xl bg-secondary p-4">
                <p className="text-xs text-muted-foreground">{name}</p>
                <p className="num mt-2 text-2xl font-semibold">{fmt(value)}</p>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (
                result(
                  "withdrawal.request",
                  { customerId: current?.id, amount: withdrawAmount },
                  "Practice withdrawal requested; funds are now held",
                )
              )
                setWithdrawAmount("");
            }}
            className="mt-5 grid items-end gap-3 sm:grid-cols-[1fr_auto]"
          >
            <Input
              label={`Practice withdrawal amount (${currency})`}
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              disabled={current?.status !== "approved"}
              required
            />
            <Button type="submit" disabled={current?.status !== "approved"}>
              Request test withdrawal
            </Button>
          </form>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            A request holds the amount immediately. It is not yet approved or
            paid. Switch to Practice staff view to review it.
          </p>
        </section>
      )}
      {!isStaff || tab === "withdrawals" ? (
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Withdrawal requests & holds
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Pending → approved (still held) → simulated settlement.
                Rejection releases the hold. No live withdrawal method is
                connected.
              </p>
            </div>
            <LockKeyhole className="h-5 w-5 text-gold-600" />
          </div>
          <div className="mt-5 space-y-3">
            {rows.map((r) => (
              <article
                key={r.id}
                data-testid={`practice-withdrawal-${r.reference}`}
                className="rounded-xl border border-border p-4"
              >
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {names[r.customerId]} · {fmt(r.cents)}
                    </p>
                    <p className="num mt-2 text-2xs text-muted-foreground">
                      {r.reference} · {date(r.createdAt)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      r.status === "settled"
                        ? "success"
                        : r.status === "rejected"
                          ? "destructive"
                          : r.status === "approved"
                            ? "info"
                            : "warning"
                    }
                  >
                    {r.status === "approved"
                      ? "Approved · not paid"
                      : r.status === "settled"
                        ? "Simulated settlement"
                        : r.status}
                  </Badge>
                </div>
                {r.reason ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {r.reason}
                  </p>
                ) : null}
                {r.settlement ? (
                  <p className="num mt-3 text-xs">
                    {r.method} · {r.settlement} · test only
                  </p>
                ) : null}
                {isStaff && ["pending", "approved"].includes(r.status) ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {r.status === "pending" ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          openDecision(
                            "withdrawal.approve",
                            { id: r.id },
                            "Approve practice withdrawal",
                          )
                        }
                      >
                        Approve withdrawal
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() =>
                          openDecision(
                            "withdrawal.settle",
                            { id: r.id },
                            "Record simulated payout",
                          )
                        }
                      >
                        Record simulated settlement
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        openDecision(
                          "withdrawal.reject",
                          { id: r.id },
                          "Reject and release hold",
                        )
                      }
                    >
                      Reject / release hold
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          {!rows.length ? (
            <p className="py-8 text-sm text-muted-foreground">
              No practice withdrawal requests.
            </p>
          ) : null}
        </section>
      ) : null}
      {isStaff && tab === "audit" ? (
        <div className="space-y-5">
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Practice ledger entries</h2>
              <Button
                size="sm"
                variant="outline"
                disabled={!book.entries.length}
                onClick={() =>
                  downloadCsv(
                    "AAUB-EVALUATION-NOT-REAL-FUNDS.csv",
                    [
                      "SCOPE: STAFF EVALUATION ONLY",
                      "Posting",
                      "Account",
                      "Debit/Credit test cents",
                      "Kind",
                      "Note",
                    ],
                    book.entries.map((e) => [
                      "TEST FUNDS — NO CASH VALUE",
                      e.transaction,
                      e.account,
                      e.deltaCents,
                      e.kind,
                      e.note,
                    ]),
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Export marked test CSV
              </Button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Two equal and opposite entries are recorded per practice
              transaction. Customer balances are liabilities; the practice till
              is the matching asset. Local records can be altered by browser
              tools and are not a compliance ledger.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    {[
                      "Posting",
                      "Account",
                      "Test debit",
                      "Test credit",
                      "Kind",
                    ].map((t) => (
                      <th key={t} className="py-3 pr-3 font-medium">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {book.entries.map((e) => (
                    <tr key={e.id} className="border-b border-border/50">
                      <td className="num py-3 pr-3">{e.transaction}</td>
                      <td className="py-3 pr-3">
                        {names[e.account] || e.account}
                      </td>
                      <td className="num py-3 pr-3">
                        {e.deltaCents > 0 ? fmt(e.deltaCents) : "—"}
                      </td>
                      <td className="num py-3 pr-3">
                        {e.deltaCents < 0 ? fmt(-e.deltaCents) : "—"}
                      </td>
                      <td className="py-3 capitalize">
                        {e.kind.replaceAll("_", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!book.entries.length ? (
              <p className="py-6 text-sm text-muted-foreground">
                No test transactions posted.
              </p>
            ) : null}
          </section>
          <section className={panel}>
            <h2 className="text-lg font-semibold">Evaluation action history</h2>
            <ul className="mt-4 divide-y divide-border">
              {book.audit.map((a) => (
                <li key={a.id} className="py-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="text-xs font-semibold">
                      {a.action} · {a.target}
                    </p>
                    <time className="text-2xs text-muted-foreground">
                      {date(a.at)}
                    </time>
                  </div>
                  <p className="mt-1 text-2xs text-muted-foreground">
                    {a.actor} · {a.note}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4 text-xs text-muted-foreground">
        <p className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-gold-600" />
          Practice only. No bank account, cash receipt or payout is created
          outside this browser.
        </p>
        <Link to="/login#setup" className="font-semibold underline">
          Set up verified private access
        </Link>
      </div>
      <Modal
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        title={dialog?.title || ""}
        size="sm"
      >
        {dialog?.type === "withdrawal.settle" ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              An approval is not a payment. This records a simulated payout
              only. Do not enter real bank or Mobile Money details.
            </p>
            <label className="block text-sm font-medium">
              Practice payout method
              <select
                aria-label="Practice payout method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-input bg-background px-3"
              >
                <option value="">Choose a practice method</option>
                <option>Practice cash counter</option>
                <option>Practice external channel</option>
              </select>
            </label>
            <Input
              label="Evaluation settlement reference"
              value={settlement}
              onChange={(e) => setSettlement(e.target.value.toUpperCase())}
              required
            />
            <label className="flex gap-2 text-xs leading-relaxed">
              <input
                type="checkbox"
                checked={confirmSettlement}
                onChange={(e) => setConfirmSettlement(e.target.checked)}
                className="mt-1"
              />
              <span>
                This is a simulated settlement. No real money is sent or paid.
              </span>
            </label>
            <Button onClick={confirm} disabled={!method || !confirmSettlement}>
              Confirm simulated settlement
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Input
              label="Evaluation decision reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={5}
              maxLength={300}
              placeholder="Explain this practice decision"
            />
            <p className="text-xs text-muted-foreground">
              The decision and reason are recorded in local evaluation history.
            </p>
            <Button disabled={reason.trim().length < 5} onClick={confirm}>
              Confirm practice decision
            </Button>
          </div>
        )}
      </Modal>
    </section>
  );
}
