import { money, requireCurrency } from "../lib/currency.js";
/**
 * Staff evaluation ONLY. No authentication or real-money authority is supplied
 * by this module. Records are fictional and never sent to Supabase or a payer.
 */
export function emptyTrainingBook(currency = "GHS") {
  requireCurrency(currency);
  return {
    version: 2,
    currency,
    customers: [],
    deposits: [],
    withdrawals: [],
    entries: [],
    audit: [],
    tillCents: 0,
    sequence: 0,
  };
}
export function parseTestAmount(value) {
  const text = String(value).trim();
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text))
    throw new Error(
      "Enter a positive test amount with no more than two decimal places.",
    );
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 100000000)
    throw new Error(
      "Test amounts must be greater than zero and at most 1,000,000 in the selected currency.",
    );
  return cents;
}
export const testMoney = (cents, currency = "GHS") =>
  money(Number(cents || 0) / 100, currency);
export const available = (customer) =>
  customer.balanceCents - customer.heldCents;
const staff = (actor) => {
  if (actor.role !== "staff")
    throw new Error("Switch to the staff evaluation view for that action.");
};
const account = (book, id) => {
  const c = book.customers.find((u) => u.id === id);
  if (!c) throw new Error("Choose a practice customer.");
  return c;
};
const active = (c) => {
  if (c.status !== "approved")
    throw new Error("The practice account must be approved first.");
};
const reason = (text) => {
  if (String(text || "").trim().length < 5)
    throw new Error("A reason of at least five characters is required.");
  return String(text).trim().slice(0, 300);
};
const stamp = () => new Date().toISOString();
function audit(book, actor, action, target, note) {
  book.sequence++;
  book.audit.unshift({
    id: `EVAL-AUD-${book.sequence}`,
    at: stamp(),
    actor: actor.role === "staff" ? "Practice operator" : actor.customerId,
    action,
    target,
    note: note || "",
    currency: book.currency,
  });
}
function post(book, actor, kind, from, to, cents, note) {
  const tx = `EVAL-TX-${book.sequence + 1}`;
  book.entries.unshift(
    {
      id: `${tx}-D`,
      transaction: tx,
      account: from,
      deltaCents: cents,
      currency: book.currency,
      kind,
      note,
      at: stamp(),
    },
    {
      id: `${tx}-C`,
      transaction: tx,
      account: to,
      deltaCents: -cents,
      currency: book.currency,
      kind,
      note,
      at: stamp(),
    },
  );
  audit(book, actor, `ledger.${kind}`, tx, note);
}
export function assertTrainingBook(book) {
  const currency = book.currency || "GHS";
  requireCurrency(currency);
  for (const key of ["entries", "deposits", "withdrawals"])
    for (const row of book[key])
      if (row.currency && row.currency !== currency)
        throw new Error("Mixed currencies in a practice ledger.");
  let total = 0;
  for (const c of book.customers) {
    if (
      !Number.isSafeInteger(c.balanceCents) ||
      !Number.isSafeInteger(c.heldCents) ||
      c.balanceCents < 0 ||
      c.heldCents < 0 ||
      c.heldCents > c.balanceCents
    )
      throw new Error("Practice balance integrity check failed.");
    total += c.balanceCents;
  }
  if (
    !Number.isSafeInteger(book.tillCents) ||
    book.tillCents < 0 ||
    total !== book.tillCents
  )
    throw new Error("Practice cash till does not match customer totals.");
  const sums = new Map();
  for (const e of book.entries)
    sums.set(e.transaction, (sums.get(e.transaction) || 0) + e.deltaCents);
  for (const sum of sums.values())
    if (sum !== 0) throw new Error("Unbalanced practice posting.");
  const tillPosted = book.entries
    .filter((e) => e.account === "EVAL-CASH-TILL")
    .reduce((n, e) => n + e.deltaCents, 0);
  if (tillPosted !== book.tillCents)
    throw new Error("Practice till differs from the posted ledger.");
  for (const c of book.customers) {
    const posted = book.entries
      .filter((e) => e.account === c.id)
      .reduce((n, e) => n - e.deltaCents, 0);
    if (posted !== c.balanceCents)
      throw new Error(
        "Practice customer total differs from the posted ledger.",
      );
  }
  for (const c of book.customers) {
    const held = book.withdrawals
      .filter(
        (r) =>
          r.customerId === c.id && ["pending", "approved"].includes(r.status),
      )
      .reduce((n, r) => n + r.cents, 0);
    if (held !== c.heldCents)
      throw new Error("Practice withdrawal hold mismatch.");
  }
  return true;
}
export function applyTrainingAction(source, action, actor = { role: "staff" }) {
  const book = structuredClone(source),
    p = action.payload || {};
  book.currency = book.currency || "GHS";
  requireCurrency(book.currency);
  if (p.currency && p.currency !== book.currency)
    throw new Error("Currency mismatch. No automatic conversion is available.");
  switch (action.type) {
    case "customer.create": {
      staff(actor);
      const label = String(p.label || "").trim();
      if (label.length < 2 || label.length > 60 || /@|\d{7,}|GHA-/i.test(label))
        throw new Error(
          "Use a fictional customer nickname only; no email, phone or identity-document number.",
        );
      const id = p.id || crypto.randomUUID();
      const number = `EVAL-${String(book.customers.length + 1).padStart(6, "0")}`;
      book.customers.push({
        id,
        number,
        label,
        status: "pending",
        balanceCents: 0,
        heldCents: 0,
        createdAt: stamp(),
      });
      audit(
        book,
        actor,
        "customer.created",
        number,
        "Fictional evaluation customer",
      );
      break;
    }
    case "customer.decide": {
      staff(actor);
      const c = account(book, p.customerId);
      if (!["approved", "rejected", "suspended"].includes(p.status))
        throw new Error("Invalid practice decision.");
      c.status = p.status;
      audit(book, actor, `customer.${p.status}`, c.number, reason(p.reason));
      break;
    }
    case "deposit.record": {
      staff(actor);
      const c = account(book, p.customerId);
      active(c);
      if (!p.practiceReceipt)
        throw new Error(
          "Confirm that this is a simulated receipt, not real cash.",
        );
      const receipt = String(p.receipt || "")
        .trim()
        .toUpperCase();
      if (!/^EVAL-[A-Z0-9-]{3,45}$/.test(receipt))
        throw new Error(
          "Use an EVAL- receipt reference, such as EVAL-RCPT-001.",
        );
      if (book.deposits.some((d) => d.receipt === receipt))
        throw new Error(
          "That evaluation receipt is already recorded. Duplicate deposits are blocked.",
        );
      const d = {
        id: crypto.randomUUID(),
        customerId: c.id,
        receipt,
        currency: book.currency,
        cents: parseTestAmount(p.amount),
        status: "pending",
        createdAt: stamp(),
      };
      book.deposits.unshift(d);
      audit(
        book,
        actor,
        "deposit.recorded",
        receipt,
        "Test cash receipt awaiting approval",
      );
      break;
    }
    case "deposit.approve": {
      staff(actor);
      const d = book.deposits.find((r) => r.id === p.id);
      if (!d) throw new Error("Practice receipt not found.");
      if (d.status === "approved") return book;
      if (d.status !== "pending")
        throw new Error("This receipt already has a decision.");
      const c = account(book, d.customerId);
      active(c);
      d.status = "approved";
      d.approvedAt = stamp();
      c.balanceCents += d.cents;
      book.tillCents += d.cents;
      post(
        book,
        actor,
        "cash_deposit",
        "EVAL-CASH-TILL",
        c.id,
        d.cents,
        `${d.receipt} — simulated cash received`,
      );
      break;
    }
    case "deposit.reject": {
      staff(actor);
      const d = book.deposits.find((r) => r.id === p.id);
      if (!d || d.status !== "pending")
        throw new Error("Choose a pending receipt.");
      d.status = "rejected";
      audit(book, actor, "deposit.rejected", d.receipt, reason(p.reason));
      break;
    }
    case "withdrawal.request": {
      if (actor.role !== "customer" || actor.customerId !== p.customerId)
        throw new Error(
          "Switch to that fictional customer’s view to request a withdrawal.",
        );
      const c = account(book, p.customerId);
      active(c);
      const cents = parseTestAmount(p.amount);
      if (cents > available(c))
        throw new Error(
          "Not enough available test funds. Existing holds cannot be spent again.",
        );
      const r = {
        id: crypto.randomUUID(),
        reference: `EVAL-WD-${String(book.withdrawals.length + 1).padStart(5, "0")}`,
        customerId: c.id,
        currency: book.currency,
        cents,
        status: "pending",
        createdAt: stamp(),
        method: null,
        settlement: null,
      };
      c.heldCents += cents;
      book.withdrawals.unshift(r);
      audit(
        book,
        actor,
        "withdrawal.requested",
        r.reference,
        "Test funds reserved, not paid",
      );
      break;
    }
    case "withdrawal.approve": {
      staff(actor);
      const r = book.withdrawals.find((x) => x.id === p.id);
      if (!r) throw new Error("Practice withdrawal not found.");
      if (r.status === "approved") return book;
      if (r.status !== "pending")
        throw new Error("Only pending withdrawals can be approved.");
      active(account(book, r.customerId));
      r.status = "approved";
      r.reason = reason(p.reason);
      r.approvedAt = stamp();
      audit(
        book,
        actor,
        "withdrawal.approved",
        r.reference,
        r.reason + " — hold retained; not paid",
      );
      break;
    }
    case "withdrawal.reject": {
      staff(actor);
      const r = book.withdrawals.find((x) => x.id === p.id);
      if (!r || !["pending", "approved"].includes(r.status))
        throw new Error("Only an unsettled withdrawal can be rejected.");
      const c = account(book, r.customerId);
      c.heldCents -= r.cents;
      r.status = "rejected";
      r.reason = reason(p.reason);
      audit(
        book,
        actor,
        "withdrawal.rejected",
        r.reference,
        r.reason + " — hold released",
      );
      break;
    }
    case "withdrawal.settle": {
      staff(actor);
      const r = book.withdrawals.find((x) => x.id === p.id);
      if (!r) throw new Error("Practice withdrawal not found.");
      if (r.status === "settled") return book;
      if (r.status !== "approved")
        throw new Error("Approval is required before a simulated settlement.");
      if (!p.practiceSettlement)
        throw new Error(
          "Confirm this is a simulated settlement; no real money is sent.",
        );
      if (
        !["Practice cash counter", "Practice external channel"].includes(
          p.method,
        )
      )
        throw new Error(
          "Choose a practice payout method. Live methods are not configured.",
        );
      const ref = String(p.reference || "")
        .trim()
        .toUpperCase();
      if (!/^EVAL-[A-Z0-9-]{3,45}$/.test(ref))
        throw new Error("Use an EVAL- settlement reference.");
      if (book.withdrawals.some((x) => x.id !== r.id && x.settlement === ref))
        throw new Error("That practice settlement reference is already used.");
      const c = account(book, r.customerId);
      active(c);
      if (
        c.heldCents < r.cents ||
        c.balanceCents < r.cents ||
        book.tillCents < r.cents
      )
        throw new Error("Practice settlement balance check failed.");
      c.heldCents -= r.cents;
      c.balanceCents -= r.cents;
      book.tillCents -= r.cents;
      r.status = "settled";
      r.method = p.method;
      r.settlement = ref;
      r.settledAt = stamp();
      post(
        book,
        actor,
        "cash_withdrawal",
        c.id,
        "EVAL-CASH-TILL",
        r.cents,
        `${ref} — simulated payout only`,
      );
      break;
    }
    default:
      throw new Error("Unknown staff evaluation action.");
  }
  assertTrainingBook(book);
  return book;
}
