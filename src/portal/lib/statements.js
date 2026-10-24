import { money } from "./currency.js";

/* Statement and report rendering, done in the browser.

   The server returns structured rows with exact-decimal strings and never a
   rendered file, because a static site has no place to store one and a bank
   should not email PDFs around. Everything here is derived from the RPC
   payload, so what the customer downloads is exactly what the API said. */

const pad = (n) => String(n).padStart(2, "0");

function stamp(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function csvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  // A leading =, +, - or @ would be read as a formula by a spreadsheet.
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function csv(rows) {
  return rows
    .map((row) => row.map((cell) => `"${csvCell(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
}

/* A period statement as CSV: opening balance, every movement with its running
   balance, and the card activity alongside. */
export function statementCsv(statement, accountName = "") {
  const rows = [
    ["AAUB — All Africans Union Bank"],
    ["Account statement"],
    ["Account", statement.account_number || ""],
    ["Account holder", accountName],
    ["Currency", statement.currency],
    ["Period", `${statement.from} to ${statement.to}`],
    ["Opening balance", statement.opening],
    ["Closing balance", statement.closing],
    [],
    ["Date", "Reference", "Type", "Description", "Amount", "Direction", "Balance"],
  ];
  let running = Number(statement.opening);
  // The API returns newest first; a statement reads oldest first.
  const ordered = [...(statement.entries || [])].sort((a, b) =>
    String(a.at).localeCompare(String(b.at)),
  );
  for (const entry of ordered) {
    running += Number(entry.delta);
    rows.push([
      stamp(entry.at),
      entry.reference || "",
      entry.kind || "",
      entry.note || "",
      entry.amount || "",
      entry.direction || "",
      running.toFixed(2),
    ]);
  }
  rows.push([]);
  rows.push(["Card activity"]);
  rows.push(["Date", "Merchant", "Amount", "Status", "Card"]);
  for (const spend of [...(statement.card_activity || [])].sort((a, b) =>
    String(a.at).localeCompare(String(b.at)),
  ))
    rows.push([stamp(spend.at), spend.merchant || "", spend.amount || "", spend.status || "", spend.last4 || ""]);
  return csv(rows);
}

/* The spending report as CSV, so a customer can take their category analysis
   somewhere else. */
export function spendingCsv(report) {
  const rows = [
    ["AAUB — All Africans Union Bank"],
    ["Spending by category"],
    ["Currency", report.currency],
    ["Total", report.total],
    [],
    ["Category", "Total", "Transactions"],
  ];
  for (const c of report.categories || []) rows.push([c.category, c.total, c.count]);
  rows.push([]);
  rows.push(["Month", "Total"]);
  for (const m of report.months || []) rows.push([m.month, m.total]);
  rows.push([]);
  rows.push(["Merchant", "Category", "Total", "Transactions"]);
  for (const m of report.merchants || []) rows.push([m.merchant, m.category, m.total, m.count]);
  return csv(rows);
}

/* Trigger a download without touching the network. */
export function download(filename, text, mime = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF" + text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke on the next tick so Safari has finished reading the blob.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function statementFilename(statement) {
  return `AAUB-statement-${statement.currency}-${statement.from}-to-${statement.to}.csv`;
}

export function spendingFilename(report) {
  const latest = (report.months || []).at(-1);
  return `AAUB-spending-${report.currency}${latest ? `-${latest.month}` : ""}.csv`;
}

/* A running balance for the on-screen statement table. */
export function withRunningBalance(statement) {
  let running = Number(statement.opening || 0);
  const ordered = [...(statement.entries || [])].sort((a, b) =>
    String(a.at).localeCompare(String(b.at)),
  );
  return ordered.map((entry) => {
    running += Number(entry.delta);
    return { ...entry, balance: running.toFixed(2), at: stamp(entry.at) };
  });
}

export { money };
