import { useState } from "react";
import { BarChart3, Bell, FileText } from "lucide-react";
import Notifications from "../components/Notifications.jsx";
import SpendingReport from "../components/SpendingReport.jsx";
import StatementView from "../components/StatementView.jsx";
import { useConnection, useSnapshot } from "../lib/usePortal.js";

const TABS = [
  ["notifications", "Notifications", Bell],
  ["spending", "Spending", BarChart3],
  ["statements", "Statements", FileText],
];

/* Notifications, category spending and period statements in one place.

   These are the three things both Chase and Ecobank lead with in their apps,
   and all three are derived from activity AAUB already records -- nothing here
   invents data. */
export default function Insights() {
  const [tab, setTab] = useState("notifications");
  const [currency, setCurrency] = useState("GHS");
  const connection = useConnection();
  const snapshot = useSnapshot();

  const refresh = async () => {
    await snapshot.refetch?.();
    await connection.refetch?.();
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Insights</h1>
          <p className="text-sm text-muted-foreground">
            What happened on your account, where your money went, and a statement
            for any period.
          </p>
        </div>
        {tab !== "notifications" ? (
          <div className="flex gap-2" role="group" aria-label="Currency">
            {["GHS", "USD"].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                aria-pressed={currency === c}
                className={`rounded-xl px-3 py-1.5 text-sm font-medium ${
                  currency === c
                    ? "bg-navy-800 text-white dark:bg-gold-500 dark:text-navy-950"
                    : "border border-border text-foreground hover:bg-muted"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Insights sections">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
            className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium ${
              tab === id
                ? "bg-navy-800 text-white dark:bg-gold-500 dark:text-navy-950"
                : "border border-border text-foreground hover:bg-muted"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
            {id === "notifications" && snapshot.data?.notifications?.unread ? (
              <span className="ml-1 rounded-full bg-white/25 px-1.5 text-[10px] font-bold dark:bg-navy-950/20">
                {snapshot.data.notifications.unread}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {tab === "notifications" ? (
        <Notifications snapshot={snapshot.data} onRefresh={refresh} />
      ) : null}
      {tab === "spending" ? (
        <SpendingReport
          snapshot={snapshot.data}
          currency={currency}
          onRefresh={refresh}
        />
      ) : null}
      {tab === "statements" ? (
        <StatementView
          currency={currency}
          profileName={snapshot.data?.profile?.full_name || ""}
        />
      ) : null}
    </div>
  );
}
