import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "../../components/ui/Button.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { panel } from "./Common.jsx";
import { useHaptics } from "../../hooks/useHaptics.js";
import { money } from "../lib/currency.js";
import { date } from "../lib/config.js";
import {
  download,
  statementCsv,
  statementFilename,
  withRunningBalance,
} from "../lib/statements.js";
import { friendlyError, rpc } from "../lib/supabase.js";

// Defaults are fixed when the module loads rather than read during render: a
// date read inside a component is impure, and a statement default that drifted
// on re-render would be worse than one that is a day stale.
const TODAY = new Date().toISOString().slice(0, 10);
const MONTH_START = `${TODAY.slice(0, 7)}-01`;

/* A period statement. Opening and closing balances come from the append-only
   ledger rather than a stored figure, so what is printed here can never
   disagree with the balance the account actually holds. */
export default function StatementView({ currency, profileName }) {
  const haptic = useHaptics();
  const [from, setFrom] = useState(MONTH_START);
  const [to, setTo] = useState(TODAY);
  const [statement, setStatement] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const generate = async (event) => {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await rpc("aub_statement", {
        p_currency: currency,
        p_from: from,
        p_to: to,
      });
      setStatement(data);
      haptic("light");
    } catch (e) {
      setError(friendlyError(e));
      haptic("error");
    } finally {
      setBusy(false);
    }
  };

  const rows = statement ? withRunningBalance(statement) : [];

  return (
    <section className={panel}>
      <header>
        <h2 className="text-lg font-semibold">Statement</h2>
        <p className="text-sm text-muted-foreground">
          Any period up to two years. Balances are derived from the ledger, so a
          statement can never disagree with your account.
        </p>
      </header>

      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={generate}>
        <Input
          label="From"
          type="date"
          value={from}
          max={to}
          onChange={(e) => setFrom(e.target.value)}
          containerClassName="w-40"
        />
        <Input
          label="To"
          type="date"
          value={to}
          min={from}
          max={TODAY}
          onChange={(e) => setTo(e.target.value)}
          containerClassName="w-40"
        />
        <Button type="submit" disabled={busy || !from || !to}>
          {busy ? "Preparing…" : "Generate statement"}
        </Button>
        {statement?.has_account && rows.length ? (
          <Button
            variant="outline"
            onClick={() => {
              download(statementFilename(statement), statementCsv(statement, profileName));
              haptic("success");
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download CSV
          </Button>
        ) : null}
      </form>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {statement ? (
        <div className="mt-5">
          <dl className="grid gap-3 sm:grid-cols-4">
            {[
              ["Account", statement.account_number || "—"],
              ["Period", `${statement.from} → ${statement.to}`],
              ["Opening", money(Number(statement.opening), statement.currency)],
              ["Closing", money(Number(statement.closing), statement.currency)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border p-3">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {!rows.length ? (
            <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
              <FileText className="h-4 w-4" aria-hidden="true" />
              No movements in this period.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[42rem] text-sm">
                <caption className="sr-only">
                  Account statement, {statement.from} to {statement.to}
                </caption>
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="pb-2 pr-3">Date</th>
                    <th scope="col" className="pb-2 pr-3">Description</th>
                    <th scope="col" className="pb-2 pr-3">Reference</th>
                    <th scope="col" className="pb-2 pr-3 text-right">Amount</th>
                    <th scope="col" className="pb-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => (
                    <tr key={row.reference || row.at}>
                      <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                        {row.at}
                      </td>
                      <td className="py-2 pr-3 text-foreground">
                        {row.note || row.kind}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-muted-foreground">
                        {row.reference}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right tabular-nums ${
                          row.direction === "credit"
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-foreground"
                        }`}
                      >
                        {row.direction === "credit" ? "+" : "−"}
                        {money(Number(row.amount), statement.currency)}
                      </td>
                      <td className="py-2 text-right tabular-nums text-muted-foreground">
                        {money(Number(row.balance), statement.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {statement.card_activity?.length ? (
            <div className="mt-6">
              <h3 className="text-sm font-medium text-foreground">Card activity</h3>
              <ul className="mt-2 divide-y divide-border">
                {statement.card_activity.map((spend, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="text-muted-foreground">
                      {date(spend.at)} · ····{spend.last4}
                    </span>
                    <span className="text-foreground">{spend.merchant}</span>
                    <span
                      className={`tabular-nums ${
                        spend.status === "declined"
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      }`}
                    >
                      {money(Number(spend.amount), statement.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
