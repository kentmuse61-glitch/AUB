import { useState } from "react";
import { Bell, BellOff, Check, CheckCheck, Inbox, Settings2 } from "lucide-react";
import { Button } from "../../components/ui/Button.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { panel } from "./Common.jsx";
import { useHaptics } from "../../hooks/useHaptics.js";
import { friendlyError } from "../lib/supabase.js";

const CATEGORY_LABEL = {
  transaction: "Money",
  card: "Card",
  security: "Security",
  account: "Account",
};

function timeAgo(value) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return "just now";
  const units = [
    ["minute", 60],
    ["hour", 3600],
    ["day", 86400],
    ["week", 604800],
    ["month", 2592000],
  ];
  for (const [name, size] of units) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return `${n} ${name}${n === 1 ? "" : "s"} ago`;
  }
  return "just now";
}

/* Alert preferences. Defaults are deliberately generous: a customer who has
   never opened this panel is told about everything, because the cost of a
   missed fraud alert is far higher than the cost of a notification. */
function AlertPreferences({ prefs, onSave, busy }) {
  const [draft, setDraft] = useState(() => ({
    transactions: prefs?.transactions ?? true,
    threshold: prefs?.threshold ?? "0.00",
    declines: prefs?.declines ?? true,
    low_balance: prefs?.low_balance ?? true,
    low_balance_at: prefs?.low_balance_at ?? "0.00",
    security: prefs?.security ?? true,
    standing: prefs?.standing ?? true,
  }));

  const toggle = (key) => (event) =>
    setDraft((d) => ({ ...d, [key]: event.target.checked }));

  return (
    <form
      className="mt-4 grid gap-4 sm:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        await onSave(draft);
      }}
    >
      <Toggle
        label="Account activity"
        hint="Every credit and debit on your GHS and USD accounts."
        checked={draft.transactions}
        onChange={toggle("transactions")}
      />
      <Input
        label="Only alert me above"
        type="number"
        min="0"
        step="0.01"
        value={draft.threshold}
        onChange={(e) => setDraft((d) => ({ ...d, threshold: e.target.value }))}
        hint="Leave at 0 to be told about everything."
        containerClassName="sm:col-span-2 sm:max-w-xs"
      />
      <Toggle
        label="Card declines"
        hint="A decline is the strongest early sign a card has been stolen."
        checked={draft.declines}
        onChange={toggle("declines")}
      />
      <Toggle
        label="Security changes"
        hint="Passkeys added or removed, PIN changes and blocked PIN attempts."
        checked={draft.security}
        onChange={toggle("security")}
      />
      <Toggle
        label="Low balance"
        hint="Alert once when a balance falls to or below the amount below."
        checked={draft.low_balance}
        onChange={toggle("low_balance")}
      />
      <Input
        label="Low balance at or below"
        type="number"
        min="0"
        step="0.01"
        value={draft.low_balance_at}
        onChange={(e) => setDraft((d) => ({ ...d, low_balance_at: e.target.value }))}
        containerClassName="sm:col-span-2 sm:max-w-xs"
      />
      <Toggle
        label="Standing orders"
        hint="When a scheduled payment runs, and when it cannot."
        checked={draft.standing}
        onChange={toggle("standing")}
      />
      <div className="sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save alert settings"}
        </Button>
      </div>
    </form>
  );
}

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="mt-0.5 h-4 w-4 shrink-0 accent-navy-800"
      />
      <span>
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

export default function Notifications({ snapshot, onRefresh }) {
  const haptic = useHaptics();
  const [busy, setBusy] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [error, setError] = useState("");

  const data = snapshot?.notifications || { unread: 0, items: [] };
  const items = data.items || [];
  const prefs = snapshot?.alert_prefs;

  // Grouped inline rather than memoised: `items` is a fresh array on every
  // snapshot poll, so a dependency array would recompute anyway.
  const grouped = () => {
    const groups = new Map();
    for (const item of items) {
      const key = CATEGORY_LABEL[item.category] || item.category;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return [...groups.entries()];
  };

  const mark = async (ids) => {
    setBusy(true);
    setError("");
    try {
      const { rpc } = await import("../lib/supabase.js");
      await rpc("aub_notifications_read", { p_ids: ids });
      haptic("light");
      await onRefresh?.();
    } catch (e) {
      setError(friendlyError(e));
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async (draft) => {
    setBusy(true);
    setError("");
    try {
      const { rpc } = await import("../lib/supabase.js");
      await rpc("aub_alert_prefs_set", {
        p_transactions: draft.transactions,
        p_threshold: Number(draft.threshold || 0),
        p_declines: draft.declines,
        p_low_balance: draft.low_balance,
        p_low_balance_at: Number(draft.low_balance_at || 0),
        p_security: draft.security,
        p_standing: draft.standing,
      });
      haptic("success");
      await onRefresh?.();
    } catch (e) {
      setError(friendlyError(e));
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className={panel}>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Notifications</h2>
            <p className="text-sm text-muted-foreground">
              {data.unread
                ? `${data.unread} unread. Every alert below comes from something that already happened on your account.`
                : "Nothing unread. Every alert comes from something that already happened on your account."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.unread ? (
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    const { rpc } = await import("../lib/supabase.js");
                    await rpc("aub_notifications_read_all", {});
                    haptic("success");
                    await onRefresh?.();
                  } catch (e) {
                    setError(friendlyError(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                Mark all read
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => setShowPrefs((v) => !v)}>
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              Alert settings
            </Button>
          </div>
        </header>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {!items.length ? (
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Inbox className="h-4 w-4" aria-hidden="true" />
            No notifications yet. Card payments, transfers and security changes
            will appear here as they happen.
          </p>
        ) : null}

        <div className="mt-4 space-y-5">
          {grouped().map(([label, rows]) => (
            <div key={label}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {label}
              </h3>
              <ul className="mt-2 divide-y divide-border">
                {rows.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-start gap-3 py-3 ${item.read_at ? "" : "font-medium"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        item.read_at ? "bg-transparent" : "bg-navy-800 dark:bg-gold-500"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-foreground">{item.title}</p>
                      {item.body ? (
                        <p className="text-xs text-muted-foreground">{item.body}</p>
                      ) : null}
                      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                        {timeAgo(item.at)}
                      </p>
                    </div>
                    {item.read_at ? null : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        title="Mark as read"
                        onClick={() => mark([item.id])}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {showPrefs ? (
        <section className={panel}>
          <header>
            <h2 className="text-lg font-semibold">Alert settings</h2>
            <p className="text-sm text-muted-foreground">
              Choose what AAUB tells you about. These apply to every device you
              sign in from.
            </p>
          </header>
          <AlertPreferences prefs={prefs} onSave={savePrefs} busy={busy} />
        </section>
      ) : null}
    </div>
  );
}

export function NotificationBell({ unread, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl hover:bg-muted"
      aria-label={unread ? `${unread} unread notifications` : "Notifications"}
    >
      {unread ? (
        <Bell className="h-5 w-5 text-foreground" aria-hidden="true" />
      ) : (
        <BellOff className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      )}
      {unread ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-navy-800 px-1 text-[10px] font-bold text-white dark:bg-gold-500 dark:text-navy-950">
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </button>
  );
}
