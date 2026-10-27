import { useEffect, useState } from "react";
import {
  CalendarClock,
  CircleSlash,
  Plus,
  Repeat,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "../../components/ui/Button.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Badge } from "../../components/ui/Badge.jsx";
import { panel } from "../components/Common.jsx";
import { useHaptics } from "../../hooks/useHaptics.js";
import { money, CURRENCIES } from "../lib/currency.js";
import { date } from "../lib/config.js";
import { friendlyError, rpc } from "../lib/supabase.js";
import { nextSettlementDay } from "../lib/external.js";

// Fixed at module load: a standing order's earliest first payment is "today",
// and reading the clock during render would make the component impure.
const TODAY = new Date().toISOString().slice(0, 10);

const CADENCES = [
  ["weekly", "Every week"],
  ["monthly", "Every month"],
];

/* Saved recipients and standing orders.

   Both are conveniences layered on top of the ordinary transfer path: the
   server still resolves the account number and still enforces every limit, so
   a stale address-book entry can never move money to the wrong place -- it
   simply fails to resolve. */
/* Advisory: the first real settlement day for a chosen date.
   Standing orders run when the customer next opens their account, so the date
   they pick is a request, not a guarantee. Weekends and Ghanaian public
   holidays are not settlement days, and saying so up front is the difference
   between "why did my rent not go out on Sunday" and a plan. The hint is
   optional — with no holiday source reachable it simply says nothing.      */
function SettlementHint({ date: chosen }) {
  const [state, setState] = useState({ for: null, settles: null });

  useEffect(() => {
    let alive = true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(chosen || "")) return undefined;
    nextSettlementDay(chosen, "GH").then((next) => {
      if (alive) setState({ for: chosen, settles: next === chosen ? null : next });
    });
    return () => {
      alive = false;
    };
  }, [chosen]);

  // Tagged comparison keeps a stale hint from a previous date off the screen
  // without clearing state from inside the effect.
  const settles = state.for === chosen ? state.settles : null;
  if (!settles) return null;
  return (
    <p className="sm:col-span-2 text-2xs leading-relaxed text-muted-foreground">
      <span className="font-semibold text-foreground">{chosen}</span> is a weekend
      or a Ghanaian public holiday, so this order would first settle on{" "}
      <span className="font-semibold text-foreground">{settles}</span>. Pick
      whichever date you prefer — the date you choose is used as given.
    </p>
  );
}

export default function Payments({ snapshot, currency, onRefresh }) {
  const haptic = useHaptics();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [name, setName] = useState("");
  const [account, setAccount] = useState("");
  const [recipientCurrency, setRecipientCurrency] = useState(currency);
  const [note, setNote] = useState("");

  const [orderAccount, setOrderAccount] = useState("");
  const [orderName, setOrderName] = useState("");
  const [orderAmount, setOrderAmount] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [orderCadence, setOrderCadence] = useState("monthly");
  const [orderCurrency, setOrderCurrency] = useState(currency);
  const [orderKind, setOrderKind] = useState("transfer");
  // Computed once, outside render: a date read during render would make the
  // component impure and drift on every re-render.
  const [orderDate, setOrderDate] = useState(TODAY);

  const recipients = snapshot?.recipients || [];
  const orders = snapshot?.standing_orders || [];

  const act = async (fn, args, message) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await rpc(fn, args);
      setNotice(message);
      haptic("success");
      await onRefresh?.();
      return true;
    } catch (e) {
      setError(friendlyError(e));
      haptic("error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveRecipient = async (event) => {
    event.preventDefault();
    const ok = await act(
      "aub_recipient_save",
      {
        p_name: name,
        p_account: account,
        p_currency: recipientCurrency,
        p_note: note,
      },
      "Recipient saved.",
    );
    if (ok) {
      setName("");
      setAccount("");
      setNote("");
    }
  };

  return (
    <div className="space-y-5">
      <section className={panel}>
        <header className="flex items-start gap-3">
          <Users className="mt-0.5 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-semibold">Saved recipients</h2>
            <p className="text-sm text-muted-foreground">
              Keep the accounts you send to most. AAUB still resolves the number
              on every send, so a saved entry can never pay the wrong place.
            </p>
          </div>
        </header>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">
            {notice}
          </p>
        ) : null}

        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={saveRecipient}>
          <Input
            label="Name"
            value={name}
            maxLength={120}
            required
            onChange={(e) => setName(e.target.value)}
            placeholder="Bob Mensah"
          />
          <Input
            label="Account number"
            value={account}
            maxLength={40}
            required
            onChange={(e) => setAccount(e.target.value.toUpperCase())}
            placeholder="AAUB-TST-GHS-0000000001"
            hint="Exactly as it appears in the app."
          />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Currency</span>
            <select
              value={recipientCurrency}
              onChange={(e) => setRecipientCurrency(e.target.value)}
              className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Note"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Landlord"
            containerClassName="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy || name.trim().length < 2 || account.length < 8}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Save recipient
            </Button>
          </div>
        </form>

        {!recipients.length ? (
          <p className="mt-5 text-sm text-muted-foreground">
            No saved recipients yet.
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-border">
            {recipients.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{r.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {r.account_number} · {r.currency}
                  </p>
                  {r.note ? (
                    <p className="text-xs text-muted-foreground">{r.note}</p>
                  ) : null}
                  <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {r.uses ? `Used ${r.uses}×` : "Never used"}
                    {r.last_used_at ? ` · last ${date(r.last_used_at)}` : ""}
                  </p>
                </div>
                {r.resolved?.found ? (
                  <Badge tone={r.resolved.status === "approved" ? "success" : "warning"}>
                    {r.resolved.status === "approved" ? "Ready" : r.resolved.status}
                  </Badge>
                ) : (
                  <Badge tone="warning">Account not found</Badge>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  title="Remove this recipient"
                  onClick={() => act("aub_recipient_remove", { p_recipient: r.id }, "Recipient removed.")}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={panel}>
        <header className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-semibold">Standing orders</h2>
            <p className="text-sm text-muted-foreground">
              Scheduled transfers that settle the next time you open your
              account. You are told when one runs, and when it cannot.
            </p>
          </div>
        </header>

        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await act(
              "aub_standing_order_create",
              {
                p_currency: orderCurrency,
                p_kind: orderKind,
                p_account: orderAccount,
                p_name: orderName,
                p_amount: Number(orderAmount),
                p_note: orderNote,
                p_cadence: orderCadence,
                p_first_run: orderDate,
              },
              "Standing order created.",
            );
            if (ok) {
              setOrderAccount("");
              setOrderName("");
              setOrderAmount("");
              setOrderNote("");
            }
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Type</span>
            <select
              value={orderKind}
              onChange={(e) => setOrderKind(e.target.value)}
              className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="transfer">Send to an account</option>
              <option value="withdrawal">Withdraw to treasury</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Currency</span>
            <select
              value={orderCurrency}
              onChange={(e) => setOrderCurrency(e.target.value)}
              className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          {orderKind === "transfer" ? (
            <>
              <Input
                label="Recipient account number"
                value={orderAccount}
                maxLength={40}
                required
                onChange={(e) => setOrderAccount(e.target.value.toUpperCase())}
                placeholder="AAUB-TST-GHS-0000000001"
              />
              <Input
                label="Recipient name"
                value={orderName}
                maxLength={120}
                onChange={(e) => setOrderName(e.target.value)}
                placeholder="Bob Mensah"
              />
            </>
          ) : null}
          <Input
            label="Amount"
            type="number"
            min="0"
            step="0.01"
            value={orderAmount}
            required
            onChange={(e) => setOrderAmount(e.target.value.replace(/[^\d.]/g, ""))}
            containerClassName="sm:max-w-[10rem]"
          />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Repeat</span>
            <select
              value={orderCadence}
              onChange={(e) => setOrderCadence(e.target.value)}
              className="h-11 rounded-xl border border-border bg-card px-3 text-sm"
            >
              {CADENCES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="First payment"
            type="date"
            value={orderDate}
            min={TODAY}
            required
            onChange={(e) => setOrderDate(e.target.value)}
            containerClassName="sm:max-w-[11rem]"
          />
          <Input
            label="Note"
            value={orderNote}
            maxLength={200}
            onChange={(e) => setOrderNote(e.target.value)}
            placeholder="Monthly rent"
            containerClassName="sm:col-span-2"
          />
          <SettlementHint date={orderDate} />
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy || !orderAmount || Number(orderAmount) <= 0}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create standing order
            </Button>
          </div>
        </form>

        {!orders.length ? (
          <p className="mt-5 text-sm text-muted-foreground">No standing orders yet.</p>
        ) : (
          <ul className="mt-5 divide-y divide-border">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 py-3">
                <Repeat className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {money(Number(o.amount), o.currency)}{" "}
                    <span className="font-normal text-muted-foreground">
                      {o.kind === "withdrawal" ? "to treasury" : `to ${o.recipient_name || o.recipient_account}`}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {CADENCES.find(([v]) => v === o.cadence)?.[1] || o.cadence}
                    {" · next "}
                    {date(o.next_run)}
                    {o.last_run ? ` · last paid ${date(o.last_run)}` : ""}
                    {o.runs ? ` · ${o.runs} run${o.runs === 1 ? "" : "s"}` : ""}
                  </p>
                  {o.failure_reason ? (
                    <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                      {o.failure_reason}
                    </p>
                  ) : null}
                </div>
                {o.status === "active" ? (
                  <Badge tone="success">Active</Badge>
                ) : (
                  <Badge tone="warning">
                    <CircleSlash className="h-3 w-3" aria-hidden="true" />
                    Stopped
                  </Badge>
                )}
                {o.status === "active" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    title="Cancel this standing order"
                    onClick={() =>
                      act("aub_standing_order_cancel", { p_order: o.id }, "Standing order cancelled.")
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
