import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, PieChart as PieIcon } from "lucide-react";
import { Button } from "../../components/ui/Button.jsx";
import { panel } from "./Common.jsx";
import { useHaptics } from "../../hooks/useHaptics.js";
import { money } from "../lib/currency.js";
import { download, spendingCsv, spendingFilename } from "../lib/statements.js";
import { friendlyError } from "../lib/supabase.js";

const PALETTE = [
  "#1e3a8a",
  "#b45309",
  "#047857",
  "#6d28d9",
  "#be1239",
  "#0e7490",
  "#a16207",
  "#4338ca",
];

/* Spending by merchant category. Both Chase and Ecobank break spend down this
   way, and it is the single most-requested view in retail banking -- it is what
   makes a virtual card feel like a real account rather than a payment token. */
export default function SpendingReport({ snapshot, currency, onRefresh }) {
  const haptic = useHaptics();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const report = currency === "USD" ? snapshot?.spending_usd : snapshot?.spending;
  const rows = (report?.categories || []).map((c) => ({
    name: c.category,
    value: Number(c.total),
    count: c.count,
  }));
  const months = (report?.months || []).map((m) => ({
    month: m.month,
    label: m.month.slice(2).replace("-", "/"),
    total: Number(m.total),
    ...Object.fromEntries(Object.entries(m.by_category || {}).map(([k, v]) => [k, Number(v)])),
  }));
  const categories = rows.map((r) => r.name);
  const total = Number(report?.total || 0);

  const load = async (next) => {
    setBusy(true);
    setError("");
    try {
      const { rpc } = await import("../lib/supabase.js");
      await rpc("aub_spending_report", { p_currency: next, p_months: 6 });
      haptic("light");
      await onRefresh?.();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={panel}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Spending by category</h2>
          <p className="text-sm text-muted-foreground">
            Card payments grouped the way merchants actually bill, over the last
            six months. Declines are excluded.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["GHS", "USD"].map((c) => (
            <Button
              key={c}
              variant={currency === c ? "primary" : "outline"}
              size="sm"
              disabled={busy}
              onClick={() => load(c)}
            >
              {c}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !rows.length}
            onClick={() => {
              download(spendingFilename(report), spendingCsv(report));
              haptic("success");
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </Button>
        </div>
      </header>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {!rows.length ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <PieIcon className="h-4 w-4" aria-hidden="true" />
          No card spending in {currency} over the last six months.
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium text-foreground">Where it went</h3>
              <div className="mt-2 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={rows}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="45%"
                      outerRadius="80%"
                      paddingAngle={2}
                    >
                      {rows.map((row, i) => (
                        <Cell key={row.name} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => money(Number(value), currency)}
                      contentStyle={{ fontSize: 12, borderRadius: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground">Month by month</h3>
              <div className="mt-2 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={months} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.4} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={56} />
                    <Tooltip
                      formatter={(value) => money(Number(value), currency)}
                      contentStyle={{ fontSize: 12, borderRadius: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {categories.map((category, i) => (
                      <Bar
                        key={category}
                        dataKey={category}
                        stackId="s"
                        fill={PALETTE[i % PALETTE.length]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">
                Card spending by merchant category, {currency}
              </caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="pb-2 pr-3">Category</th>
                  <th scope="col" className="pb-2 pr-3">Transactions</th>
                  <th scope="col" className="pb-2 pr-3">Share</th>
                  <th scope="col" className="pb-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.name}>
                    <td className="py-2 pr-3 text-foreground">{row.name}</td>
                    <td className="py-2 pr-3 tabular-nums text-muted-foreground">{row.count}</td>
                    <td className="py-2 pr-3 tabular-nums text-muted-foreground">
                      {total ? `${Math.round((row.value / total) * 100)}%` : "—"}
                    </td>
                    <td className="py-2 text-right tabular-nums text-foreground">
                      {money(row.value, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="pt-2">Total</td>
                  <td />
                  <td />
                  <td className="pt-2 text-right tabular-nums">{money(total, currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {report.merchants?.length ? (
            <div className="mt-6">
              <h3 className="text-sm font-medium text-foreground">Top merchants</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {report.merchants.map((m) => (
                  <li
                    key={`${m.merchant}-${m.category}`}
                    className="rounded-full border border-border px-3 py-1 text-xs text-foreground"
                  >
                    {m.merchant}
                    <span className="ml-1.5 text-muted-foreground">
                      {money(Number(m.total), currency)} · {m.count}×
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
